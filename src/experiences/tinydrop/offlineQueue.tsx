import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CloudOff, CheckCircle2, RefreshCw } from 'lucide-react';
import { ApiError } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { storage } from '../../utils/storage';
import { gateName, useTd, type TdHeadcountState, type TdStop, type TdTrip } from './api';

/**
 * Handovers in dead zones. Arrivals and handovers are sent straight away when there is signal; with no
 * signal (or a request that times out) they are saved on the phone, shown as done, and sent in order when
 * signal returns. Each carries a client_ref so the server applies it once, and the time it really happened.
 * The saved list survives a reload and sign-out (it is per driver) so nothing typed at a gate is lost.
 */

export type QueueKind = 'arrive' | 'confirm' | 'headcount' | 'leave';

export type QueueItem = {
  ref: string;
  kind: QueueKind;
  tripId: string;
  stopId: string;
  stopLabel: string;
  body: Record<string, unknown>;
  occurredAt: string;
  attempts: number;
};

export type QueueNotice = { id: string; tripId: string; tone: 'warn' | 'bad'; text: string };

export type SendResult = { status: 'sent'; trip: TdTrip; flag?: string; warning?: string } | { status: 'queued' };

type QueueValue = {
  items: QueueItem[];
  online: boolean;
  syncing: boolean;
  justSynced: boolean;
  notices: QueueNotice[];
  /** The latest trip the server sent back while draining, so open screens can catch up. */
  syncedTrip: TdTrip | null;
  send: (kind: QueueKind, trip: TdTrip, stop: TdStop, body: Record<string, unknown>) => Promise<SendResult>;
  drain: () => Promise<void>;
  dismissNotice: (id: string) => void;
};

const QueueContext = createContext<QueueValue | undefined>(undefined);

export function useOfflineQueue() {
  const ctx = useContext(QueueContext);
  if (!ctx) throw new Error('useOfflineQueue must be used inside OfflineQueueProvider');
  return ctx;
}

const TIMEOUT_MS = 8000;
const RETRY_MS = 20000;

function newRef() {
  try {
    return crypto.randomUUID();
  } catch {
    return `td-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

/** No answer from the server (no signal, timeout, server trouble): worth trying again later. */
function isTransient(err: unknown) {
  if ((err as Error)?.name === 'AbortError') return true;
  if (err instanceof ApiError) return err.offline || err.status === undefined || err.status === 429 || err.status >= 500;
  return false;
}

export function OfflineQueueProvider({ children }: { children: ReactNode }) {
  const td = useTd();
  const { driver } = useAuth();
  const key = `td_queue:${driver?.id ?? 'anon'}`;

  const [items, setItems] = useState<QueueItem[]>(() => storage.getMap<QueueItem[]>(key) ?? []);
  const itemsRef = useRef(items);
  const [reachable, setReachable] = useState(true);
  const [browserOnline, setBrowserOnline] = useState(() => navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [justSynced, setJustSynced] = useState(false);
  const [notices, setNotices] = useState<QueueNotice[]>([]);
  const [syncedTrip, setSyncedTrip] = useState<TdTrip | null>(null);
  const draining = useRef(false);

  const save = useCallback(
    (next: QueueItem[]) => {
      itemsRef.current = next;
      storage.setMap(key, next.length ? next : null);
      setItems(next);
    },
    [key]
  );

  useEffect(() => {
    const stored = storage.getMap<QueueItem[]>(key) ?? [];
    itemsRef.current = stored;
    setItems(stored);
  }, [key]);

  const post = useCallback(
    async (item: QueueItem, queued: boolean) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
      try {
        return await td<{ trip: TdTrip; flag?: string; warning?: string }>(`stops/${item.stopId}/${item.kind}`, {
          method: 'POST',
          signal: ctrl.signal,
          body: { ...item.body, client_ref: item.ref, ...(queued ? { queued: true, occurred_at: item.occurredAt } : {}) },
        });
      } finally {
        clearTimeout(timer);
      }
    },
    [td]
  );

  const notify = useCallback((n: Omit<QueueNotice, 'id'>) => setNotices((prev) => [...prev, { ...n, id: newRef() }]), []);

  const drain = useCallback(async () => {
    if (draining.current || itemsRef.current.length === 0) return;
    draining.current = true;
    setSyncing(true);
    let sent = 0;
    try {
      while (itemsRef.current.length > 0) {
        const item = itemsRef.current[0];
        try {
          const res = await post(item, true);
          sent++;
          setReachable(true);
          save(itemsRef.current.slice(1));
          if (res?.trip) setSyncedTrip(res.trip);
          if (res?.warning) notify({ tripId: item.tripId, tone: 'bad', text: res.warning });
        } catch (err) {
          if (isTransient(err)) {
            setReachable(false);
            save([{ ...item, attempts: item.attempts + 1 }, ...itemsRef.current.slice(1)]);
            break;
          }
          // The server answered no (trip cancelled, stop changed by the school...): drop it and say so.
          setReachable(true);
          save(itemsRef.current.slice(1));
          const what = { arrive: 'arrival', confirm: 'handover', headcount: 'headcount', leave: 'departure' }[item.kind];
          notify({ tripId: item.tripId, tone: 'bad', text: `${item.stopLabel}: a saved ${what} was not accepted. ${(err as Error).message}` });
        }
      }
    } finally {
      draining.current = false;
      setSyncing(false);
      if (sent > 0 && itemsRef.current.length === 0) {
        setJustSynced(true);
        setTimeout(() => setJustSynced(false), 5000);
      }
    }
  }, [post, save, notify]);

  const send = useCallback<QueueValue['send']>(
    async (kind, trip, stop, body) => {
      const item: QueueItem = {
        ref: newRef(),
        kind,
        tripId: trip.public_id,
        stopId: stop.uuid,
        stopLabel: stop.stop_type === 'school' ? trip.school_name ?? 'School' : stop.stop_type === 'venue' ? stop.label ?? 'Venue' : gateName(stop.label),
        body,
        occurredAt: new Date().toISOString(),
        attempts: 0,
      };
      // Keep order: anything typed after a saved handover waits behind it.
      if (itemsRef.current.length > 0 || !navigator.onLine) {
        save([...itemsRef.current, item]);
        void drain();
        return { status: 'queued' };
      }
      try {
        const res = await post(item, false);
        setReachable(true);
        return { status: 'sent', trip: res.trip, flag: res.flag, warning: res.warning };
      } catch (err) {
        if (!isTransient(err)) throw err;
        setReachable(false);
        save([...itemsRef.current, item]);
        return { status: 'queued' };
      }
    },
    [post, save, drain]
  );

  // Send when signal comes back, when the app comes to the front, and every 20 s while anything waits.
  useEffect(() => {
    const goOnline = () => {
      setBrowserOnline(true);
      void drain();
    };
    const goOffline = () => setBrowserOnline(false);
    const onVisible = () => document.visibilityState === 'visible' && void drain();
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    document.addEventListener('visibilitychange', onVisible);
    void drain();
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [drain]);

  useEffect(() => {
    if (items.length === 0) return;
    const timer = setInterval(() => void drain(), RETRY_MS);
    return () => clearInterval(timer);
  }, [items.length, drain]);

  const value = useMemo<QueueValue>(
    () => ({
      items,
      online: browserOnline && reachable,
      syncing,
      justSynced,
      notices,
      syncedTrip,
      send,
      drain,
      dismissNotice: (id) => setNotices((prev) => prev.filter((n) => n.id !== id)),
    }),
    [items, browserOnline, reachable, syncing, justSynced, notices, syncedTrip, send, drain]
  );

  return <QueueContext.Provider value={value}>{children}</QueueContext.Provider>;
}

const RESOLVED = ['completed', 'skipped'];

/**
 * The trip as the driver left it: the server's copy with saved (unsent) arrivals and handovers applied,
 * so the stop card moves on in a dead zone. Children and stops still to send are marked `queued`.
 */
export function applyQueued(trip: TdTrip, items: QueueItem[]): TdTrip {
  const mine = items.filter((i) => i.tripId === trip.public_id);
  if (mine.length === 0) return trip;

  const stops = trip.stops.map((s) => ({ ...s, students: s.students.map((st) => ({ ...st })) }));
  for (const item of mine) {
    const stop = stops.find((s) => s.uuid === item.stopId);
    if (!stop) continue;
    stop.queued = true;
    if (item.kind === 'arrive') {
      if (['pending', 'approaching'].includes(stop.status)) stop.status = 'arrived';
      continue;
    }
    if (item.kind === 'leave') {
      stop.status = 'completed';
      stop.completed_at = item.occurredAt;
      continue;
    }
    if (item.kind === 'headcount') {
      if (['pending', 'approaching'].includes(stop.status)) stop.status = 'arrived';
      if (stop.headcount) {
        const checks = (item.body.checks as { student_uuid?: string; event: string }[] | undefined) ?? [];
        const children = stop.headcount.children.map((c) => {
          const check = [...checks].reverse().find((x) => x.student_uuid === c.student_uuid);
          return check ? { ...c, state: check.event as TdHeadcountState, queued: true } : c;
        });
        const count = (state: string) => children.filter((c) => c.state === state).length;
        stop.headcount = { ...stop.headcount, children, on: count('on'), off: count('off'), staying: count('staying'), collected: count('collected'), missing: count('missing'), unchecked: children.filter((c) => !c.state || c.state === 'found').length };
        if (stop.role === 'arrive' && stop.headcount.on === 0 && stop.headcount.unchecked === 0 && stop.headcount.missing === 0) {
          stop.status = 'completed';
          stop.completed_at = item.occurredAt;
        }
      }
      continue;
    }
    if (stop.stop_type === 'school' && trip.kind !== 'excursion') {
      stop.status = 'completed';
      stop.completed_at = item.occurredAt;
      continue;
    }
    const method = String(item.body.method ?? '');
    const ids = (item.body.student_uuids as string[] | undefined) ?? [];
    for (const st of stop.students) {
      if (st.status !== 'pending' || (ids.length && !ids.includes(st.student_uuid))) continue;
      st.status = method === 'no_show' ? 'no_show' : trip.direction === 'dropoff' ? 'dropped_off' : 'boarded';
      st.confirmation_method = method;
      st.confirmed_at = item.occurredAt;
      st.queued = true;
    }
    if (stop.status === 'pending' || stop.status === 'approaching') stop.status = 'arrived';
    if (stop.students.every((st) => st.status !== 'pending')) {
      stop.status = 'completed';
      stop.completed_at = item.occurredAt;
    }
  }

  const next = stops.filter((s) => !RESOLVED.includes(s.status)).sort((a, b) => a.sequence - b.sequence)[0];
  for (const s of stops) s.is_current = s.uuid === next?.uuid;
  const home = stops.filter((s) => s.stop_type === 'home' || trip.kind === 'excursion').flatMap((s) => s.students);

  return {
    ...trip,
    stops,
    current_stop_sequence: next?.sequence ?? trip.current_stop_sequence,
    pending_students: home.filter((s) => s.status === 'pending').length,
    confirmed_students: home.filter((s) => ['boarded', 'dropped_off'].includes(s.status)).length,
    no_show_students: home.filter((s) => s.status === 'no_show').length,
  };
}

/** One line under the header: no signal, how many handovers wait, and when they have gone. */
export function SyncStrip() {
  const { items, online, syncing, justSynced, drain } = useOfflineQueue();
  const n = items.length;
  if (online && n === 0 && !justSynced) return null;

  if (justSynced && n === 0) {
    return (
      <div role="status" className="flex min-h-[40px] items-center gap-2 bg-ok px-4 text-[14px] font-bold text-white">
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Saved handovers sent
      </div>
    );
  }

  const waiting = n === 1 ? '1 handover waiting to send' : `${n} handovers waiting to send`;
  return (
    <div role="status" className="flex min-h-[40px] items-center gap-2 bg-black px-4 text-[14px] font-bold text-accent">
      <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        {!online && n === 0 && 'No signal. Handovers will be saved and sent later.'}
        {!online && n > 0 && `No signal. ${waiting}.`}
        {online && n > 0 && (syncing ? `Sending ${n === 1 ? '1 handover' : `${n} handovers`}` : waiting)}
      </span>
      {n > 0 && (
        <button type="button" onClick={() => void drain()} disabled={syncing} aria-label="Try sending now" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
        </button>
      )}
    </div>
  );
}
