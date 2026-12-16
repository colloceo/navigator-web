import { useCallback, useEffect, useState } from 'react';
import { useApi } from '../contexts/AuthContext';

export type PushState = 'checking' | 'unavailable' | 'off' | 'on' | 'denied';

function keyToBytes(base64Url: string): Uint8Array {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const raw = atob((base64Url + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** Browser Web Push for standard Silica Drive delivery notifications. */
export function useDriverPush() {
  const api = useApi();
  const [state, setState] = useState<PushState>('checking');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [publicKey, setPublicKey] = useState<string | null>(null);

  const supported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  const sync = useCallback(
    (sub: PushSubscription) => api('drivers/push/subscriptions', { method: 'POST', body: sub.toJSON() }),
    [api]
  );

  useEffect(() => {
    if (!supported) return setState('unavailable');
    if (Notification.permission === 'denied') return setState('denied');

    let cancelled = false;
    (async () => {
      try {
        const cfg = await api<{ enabled?: boolean; public_key?: string | null }>('drivers/push/config');
        if (cancelled) return;
        if (!cfg?.enabled || !cfg.public_key) return setState('unavailable');
        setPublicKey(cfg.public_key);

        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (cancelled) return;
        if (sub && Notification.permission === 'granted') {
          void sync(sub).catch(() => undefined);
          setState('on');
        } else {
          setState('off');
        }
      } catch {
        if (!cancelled) setState('unavailable');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [supported, api, sync]);

  const enable = useCallback(async () => {
    if (!supported || !publicKey) return;
    setBusy(true);
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyToBytes(publicKey),
        }));
      await sync(sub);
      setState('on');
    } catch (err) {
      setError((err as Error).message || 'Could not enable notifications.');
    } finally {
      setBusy(false);
    }
  }, [supported, publicKey, sync]);

  const disable = useCallback(async () => {
    if (!supported) return;
    setBusy(true);
    setError(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await api('drivers/push/subscriptions', { method: 'DELETE', body: { endpoint: sub.endpoint } }).catch(() => undefined);
        await sub.unsubscribe();
      }
      setState('off');
    } catch (err) {
      setError((err as Error).message || 'Could not turn off notifications.');
    } finally {
      setBusy(false);
    }
  }, [supported, api]);

  return { state, busy, error, enable, disable };
}
