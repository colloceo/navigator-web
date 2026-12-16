import { useEffect, useState, useSyncExternalStore } from 'react';
import { ApiError } from './api';
import { storage } from '../utils/storage';

/**
 * Status changes and accepts made with no signal. Each is saved on the phone, shown as saved, and
 * sent in the order it was made once there is signal again. An item is removed as soon as the
 * server answers, so it is never sent twice; one the server refuses is kept as a failure to show.
 */

export type QueuedItem = {
  id: string;
  orderId: string;
  kind: 'activity' | 'accept' | 'decline' | 'start';
  /** API path, e.g. `orders/{id}/update-activity`. */
  path: string;
  body: unknown;
  /** What the driver did, in plain words, e.g. "Arrived at pickup". */
  label: string;
  savedAt: string;
};

export type FailedItem = QueuedItem & { error: string; failedAt: string };

type State = { items: QueuedItem[]; failed: FailedItem[] };

/** What `send` resolves with when the request could not leave the phone. */
export const QUEUED = Symbol('queued');
export const SAVED_NOTE = "Saved, sending when there's signal";

type Api = <T = any>(path: string, options?: { method?: 'POST'; body?: unknown }) => Promise<T>;

let owner = 'none';
let state: State = { items: [], failed: [] };
const listeners = new Set<() => void>();
const key = () => `status_queue:${owner}`;

function load() {
  const saved = storage.getMap<State>(key());
  state = { items: Array.isArray(saved?.items) ? saved!.items : [], failed: Array.isArray(saved?.failed) ? saved!.failed : [] };
}

function save(next: State) {
  state = next;
  storage.setMap(key(), next.items.length || next.failed.length ? next : null);
  listeners.forEach((l) => l());
}

/** The queue belongs to one driver: switching driver switches queue. */
export function setQueueOwner(driverId: string | null | undefined) {
  const next = driverId || 'none';
  if (next === owner) return;
  owner = next;
  load();
  // Called while rendering: tell the other readers after this render, not during it.
  queueMicrotask(() => listeners.forEach((l) => l()));
}

export function isOffline(err: unknown): boolean {
  return err instanceof ApiError && err.offline;
}

function enqueue(item: Omit<QueuedItem, 'id' | 'savedAt'>) {
  const full: QueuedItem = { ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, savedAt: new Date().toISOString() };
  save({ ...state, items: [...state.items, full] });
}

/**
 * Sends now. If the phone has no signal the request is saved and `QUEUED` comes back instead of
 * the answer; any other error is thrown as usual.
 */
export async function send<T>(api: Api, item: Omit<QueuedItem, 'id' | 'savedAt'>): Promise<T | typeof QUEUED> {
  // Keep the order: while older changes for this order wait, a newer one waits behind them.
  if (state.items.some((i) => i.orderId === item.orderId)) {
    enqueue(item);
    return QUEUED;
  }
  try {
    return await api<T>(item.path, { method: 'POST', body: item.body });
  } catch (err) {
    if (!isOffline(err)) throw err;
    enqueue(item);
    return QUEUED;
  }
}

let flushing = false;

/** Sends what is waiting, oldest first. Stops at the first one that still has no signal. */
export async function flush(api: Api): Promise<number> {
  if (flushing || !state.items.length) return 0;
  flushing = true;
  let sent = 0;
  try {
    while (state.items.length) {
      const item = state.items[0];
      try {
        await api(item.path, { method: 'POST', body: item.body });
        sent++;
        save({ ...state, items: state.items.filter((i) => i.id !== item.id) });
      } catch (err) {
        if (isOffline(err)) break;
        const failed: FailedItem = { ...item, error: (err as Error)?.message || 'The server refused it.', failedAt: new Date().toISOString() };
        save({ items: state.items.filter((i) => i.id !== item.id), failed: [...state.failed, failed] });
      }
    }
  } finally {
    flushing = false;
  }
  return sent;
}

export function dismissFailed(id: string) {
  save({ ...state, failed: state.failed.filter((f) => f.id !== id) });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Everything waiting or refused, for all orders or one. Re-renders when it changes. */
export function useStatusQueue(orderId?: string) {
  const snapshot = useSyncExternalStore(subscribe, () => state);
  const items = orderId ? snapshot.items.filter((i) => i.orderId === orderId) : snapshot.items;
  const failed = orderId ? snapshot.failed.filter((f) => f.orderId === orderId) : snapshot.failed;
  return { items, failed };
}

/** Tries again when the phone says it is back online, and every 20 seconds while anything waits. */
export function useQueueSync(api: Api, driverId: string | null | undefined, onSent: () => void) {
  setQueueOwner(driverId);
  const { items } = useStatusQueue();
  const [tick, setTick] = useState(0);
  const waiting = items.length > 0;

  useEffect(() => {
    if (!waiting) return;
    const retry = () => setTick((t) => t + 1);
    window.addEventListener('online', retry);
    const id = setInterval(retry, 20000);
    return () => {
      window.removeEventListener('online', retry);
      clearInterval(id);
    };
  }, [waiting]);

  useEffect(() => {
    if (!waiting) return;
    void flush(api).then((sent) => sent > 0 && onSent());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, waiting, api]);
}
