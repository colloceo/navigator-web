import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import socketClusterClient from 'socketcluster-client';
import { request } from '../services/api';
import { config, toBoolean } from '../utils/config';
import { useAuth } from './AuthContext';

type Listener = (event: { event?: string; data?: any } & Record<string, any>) => void;

type RealtimeValue = {
  connected: boolean;
  /** Subscribe to a channel such as `driver.{id}`; returns an unsubscribe function. */
  subscribe: (channel: string, listener: Listener) => () => void;
};

const RealtimeContext = createContext<RealtimeValue>({ connected: false, subscribe: () => () => undefined });

const REFRESH_MARGIN_MS = 60_000;

/**
 * Live updates over SocketCluster, as the phone app gets them. The driver's token buys a
 * short-lived socket token (POST socket/token); servers without that route still work,
 * unauthenticated, as before. Screens keep polling, so a dropped socket only slows updates.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const socketRef = useRef<any>(null);
  const listeners = useRef(new Map<string, Set<Listener>>());
  const channels = useRef(new Map<string, { close: () => void }>());
  const [connected, setConnected] = useState(false);

  const openChannel = useCallback((name: string) => {
    const socket = socketRef.current;
    if (!socket || channels.current.has(name)) return;
    const channel = socket.subscribe(name);
    let active = true;
    (async () => {
      for await (const data of channel) {
        if (!active) break;
        listeners.current.get(name)?.forEach((fn) => {
          try {
            fn(data ?? {});
          } catch {
            /* a bad listener must not stop the others */
          }
        });
      }
    })();
    channels.current.set(name, {
      close: () => {
        active = false;
        channel.unsubscribe();
      },
    });
  }, []);

  useEffect(() => {
    if (!token) return;
    const socket = socketClusterClient.create({
      hostname: config('SOCKETCLUSTER_HOST', 'ws.silica.ke'),
      port: parseInt(config('SOCKETCLUSTER_PORT', '443'), 10),
      secure: toBoolean(config('SOCKETCLUSTER_SECURE', true)),
      path: config('SOCKETCLUSTER_PATH', '/socketcluster/'),
      autoReconnect: true,
    });
    socketRef.current = socket;
    let alive = true;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;

    const authenticate = async () => {
      try {
        const res = await request<{ token?: string; expiresIn?: number }>('socket/token', { method: 'POST', token, body: {} });
        if (!alive || !res?.token) return;
        await socket.authenticate(res.token);
        const ms = Number(res.expiresIn) * 1000;
        if (ms > REFRESH_MARGIN_MS) refreshTimer = setTimeout(authenticate, ms - REFRESH_MARGIN_MS);
      } catch {
        // No token route on this server, or it failed: carry on unauthenticated.
      }
    };

    (async () => {
      for await (const _ of socket.listener('connect')) {
        if (!alive) break;
        setConnected(true);
        await authenticate();
        listeners.current.forEach((_set, name) => openChannel(name));
      }
    })();
    (async () => {
      for await (const _ of socket.listener('disconnect')) {
        if (!alive) break;
        setConnected(false);
      }
    })();

    return () => {
      alive = false;
      clearTimeout(refreshTimer);
      channels.current.forEach((c) => c.close());
      channels.current.clear();
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [token, openChannel]);

  const subscribe = useCallback(
    (name: string, listener: Listener) => {
      let set = listeners.current.get(name);
      if (!set) {
        set = new Set();
        listeners.current.set(name, set);
      }
      set.add(listener);
      openChannel(name);
      return () => {
        const current = listeners.current.get(name);
        current?.delete(listener);
        if (current && current.size === 0) {
          listeners.current.delete(name);
          channels.current.get(name)?.close();
          channels.current.delete(name);
        }
      };
    },
    [openChannel]
  );

  return <RealtimeContext.Provider value={{ connected, subscribe }}>{children}</RealtimeContext.Provider>;
}

export function useRealtime() {
  return useContext(RealtimeContext);
}

/** Calls `onEvent` for every event on `channel` (debounced), while mounted. */
export function useChannel(channel: string | null | undefined, onEvent: (event: any) => void, debounceMs = 800) {
  const { subscribe } = useRealtime();
  const handler = useRef(onEvent);
  handler.current = onEvent;
  useEffect(() => {
    if (!channel) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last: any;
    const off = subscribe(channel, (event) => {
      last = event;
      clearTimeout(timer);
      timer = setTimeout(() => handler.current(last), debounceMs);
    });
    return () => {
      clearTimeout(timer);
      off();
    };
  }, [channel, subscribe, debounceMs]);
}
