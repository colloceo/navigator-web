import { useCallback, useEffect, useState } from 'react';
import { useExperience } from '../../contexts/ExperienceContext';
import { useTd } from './api';

export type PushState = 'unsupported' | 'unavailable' | 'denied' | 'off' | 'on' | 'working';

function keyToBytes(base64: string) {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** iPhones only allow push for an app added to the Home Screen (iOS 16.4+). */
export function needsInstallForPush() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  return ios && !standalone;
}

/**
 * Browser push for this driver. Turning it on asks the browser's permission, subscribes with the
 * server's VAPID key and registers the subscription with TinyDrop. Re-registered on every open,
 * so a phone that changes hands alerts whoever signed in last.
 */
export function usePush() {
  const td = useTd();
  const { tinydrop } = useExperience();
  const key = tinydrop?.push?.public_key ?? null;
  const [state, setState] = useState<PushState>('working');
  const [error, setError] = useState<string | null>(null);

  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  const register = useCallback(
    async (sub: PushSubscription) => {
      await td('push/subscriptions', { method: 'POST', body: sub.toJSON() });
    },
    [td]
  );

  useEffect(() => {
    if (!supported) return setState('unsupported');
    if (!tinydrop?.push?.enabled || !key) return setState('unavailable');
    if (Notification.permission === 'denied') return setState('denied');
    let alive = true;
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then(async (sub) => {
        if (!alive) return;
        if (sub && Notification.permission === 'granted') {
          await register(sub).catch(() => undefined);
          setState('on');
        } else {
          setState('off');
        }
      })
      .catch(() => alive && setState('off'));
    return () => {
      alive = false;
    };
  }, [supported, tinydrop?.push?.enabled, key, register]);

  const enable = useCallback(async () => {
    if (!supported || !key) return;
    setError(null);
    setState('working');
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(key) }));
      await register(sub);
      setState('on');
    } catch (err) {
      setError((err as Error).message || 'Could not turn on notifications.');
      setState('off');
    }
  }, [supported, key, register]);

  const disable = useCallback(async () => {
    setState('working');
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await td('push/subscriptions', { method: 'DELETE', body: { endpoint: sub.endpoint } }).catch(() => undefined);
        await sub.unsubscribe();
      }
    } finally {
      setState('off');
    }
  }, [td]);

  return { state, error, enable, disable };
}
