import { useCallback, useEffect, useRef, useState } from 'react';
import { useChannel } from '../../contexts/RealtimeContext';
import { storage } from '../../utils/storage';
import { useTd, type TdAlert, type TdTrip } from './api';

/** Today's trips for this driver; refreshed every 30 s, on focus, and on any trip event. Kept on the phone for dead zones. */
export function useTodayTrips() {
  const td = useTd();
  const [trips, setTrips] = useState<TdTrip[] | null>(() => storage.getMap<TdTrip[]>('td_trips'));
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await td<{ trips: TdTrip[] }>('trips');
      setTrips(res?.trips ?? []);
      storage.setMap('td_trips', res?.trips ?? []);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [td]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => document.visibilityState === 'visible' && void load(), 30000);
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  return { trips, error, reload: load, setTrips };
}

/**
 * One trip, kept live: socket events on the trip channel plus a 10 s poll while it runs.
 * The last copy is kept on the phone, so the trip still opens with no signal.
 */
export function useTrip(id: string | undefined) {
  const td = useTd();
  const [trip, setTripState] = useState<TdTrip | null>(() => (id ? storage.getMap<TdTrip>(`td_trip:${id}`) : null));
  const [error, setError] = useState<string | null>(null);

  const setTrip = useCallback((next: TdTrip) => {
    setTripState(next);
    storage.setMap(`td_trip:${next.public_id}`, next);
  }, []);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const res = await td<{ trip: TdTrip }>(`trips/${id}`);
      setTrip(res.trip);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [id, td, setTrip]);

  useEffect(() => {
    void load();
  }, [load]);

  const live = trip?.status === 'in_progress';
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === 'visible' && void load(), live ? 10000 : 30000);
    return () => clearInterval(timer);
  }, [load, live]);

  useChannel(trip ? `tinydrop.trip.${trip.public_id}` : null, () => void load(), 400);

  return { trip, error, reload: load, setTrip };
}

/** The driver's alert inbox: polled, and refreshed immediately when a push lands while the app is open. */
export function useAlerts() {
  const td = useTd();
  const [alerts, setAlerts] = useState<TdAlert[]>([]);
  const [unread, setUnread] = useState(0);
  const [fresh, setFresh] = useState<TdAlert | null>(null);
  const seen = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await td<{ alerts: TdAlert[]; unread: number }>('alerts');
      const list = res?.alerts ?? [];
      if (seen.current) {
        // Anything new since the last look shows as a banner, urgent ones first.
        const added = list.filter((a) => !a.read_at && !seen.current!.has(a.id));
        const pick = added.find((a) => a.urgent) ?? added[0];
        if (pick) setFresh(pick);
      }
      seen.current = new Set(list.map((a) => a.id));
      setAlerts(list);
      setUnread(res?.unread ?? 0);
    } catch {
      /* the inbox can wait for the next poll */
    }
  }, [td]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => document.visibilityState === 'visible' && void load(), 20000);
    const onMessage = (e: MessageEvent) => e.data?.type === 'tinydrop-alert' && void load();
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => {
      clearInterval(timer);
      navigator.serviceWorker?.removeEventListener('message', onMessage);
    };
  }, [load]);

  const markRead = useCallback(
    async (ids?: string[]) => {
      await td('alerts/read', { method: 'POST', body: ids ? { ids } : { all: true } }).catch(() => undefined);
      void load();
    },
    [td, load]
  );

  return { alerts, unread, fresh, dismissFresh: () => setFresh(null), markRead, reload: load };
}
