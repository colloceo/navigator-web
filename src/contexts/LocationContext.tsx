import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useApi, useAuth } from './AuthContext';

export type Permission = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported';

export type Position = { lat: number; lng: number; heading: number | null; speed: number | null; accuracy: number; at: number };

type LocationValue = {
  permission: Permission;
  position: Position | null;
  /** Asks the browser for location (shows its prompt). */
  request: () => Promise<Permission>;
  /** Screens where the driver is navigating ask for faster updates, as the app does. */
  setFast: (fast: boolean) => void;
};

const LocationContext = createContext<LocationValue | undefined>(undefined);

const SLOW_MS = 30000;
const FAST_MS = 5000;

export function LocationProvider({ children }: { children: ReactNode }) {
  const { driver, isSignedIn } = useAuth();
  const api = useApi();
  const [permission, setPermission] = useState<Permission>(() => ('geolocation' in navigator ? 'unknown' : 'unsupported'));
  const [position, setPosition] = useState<Position | null>(null);
  const fastCount = useRef(0);
  const lastSent = useRef(0);
  const online = !!driver?.online;
  const driverId = driver?.id;

  useEffect(() => {
    if (!('geolocation' in navigator)) return;
    let status: PermissionStatus | null = null;
    const update = () => status && setPermission(status.state as Permission);
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((s) => {
        status = s;
        update();
        s.addEventListener('change', update);
      })
      .catch(() => setPermission('prompt'));
    if (!navigator.permissions) setPermission('prompt');
    return () => status?.removeEventListener('change', update);
  }, []);

  const request = useCallback(
    () =>
      new Promise<Permission>((resolve) => {
        if (!('geolocation' in navigator)) return resolve('unsupported');
        navigator.geolocation.getCurrentPosition(
          () => {
            setPermission('granted');
            resolve('granted');
          },
          (err) => {
            const next: Permission = err.code === err.PERMISSION_DENIED ? 'denied' : 'granted';
            setPermission(next);
            resolve(next);
          },
          { enableHighAccuracy: true, timeout: 15000 }
        );
      }),
    []
  );

  useEffect(() => {
    if (!isSignedIn || permission !== 'granted') return;
    const watch = navigator.geolocation.watchPosition(
      (pos) => {
        const next: Position = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          heading: pos.coords.heading,
          speed: pos.coords.speed,
          accuracy: pos.coords.accuracy,
          at: pos.timestamp,
        };
        setPosition(next);
        // Only while online, like the app; and while this page is open, which a browser can't get around.
        if (!online || !driverId) return;
        const gap = fastCount.current > 0 ? FAST_MS : SLOW_MS;
        if (Date.now() - lastSent.current < gap) return;
        lastSent.current = Date.now();
        api(`drivers/${driverId}/track`, {
          method: 'POST',
          body: {
            latitude: next.lat,
            longitude: next.lng,
            heading: next.heading ?? undefined,
            speed: next.speed ?? undefined,
            altitude: pos.coords.altitude ?? undefined,
          },
        }).catch(() => undefined);
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 }
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [isSignedIn, permission, online, driverId, api]);

  const setFast = useCallback((fast: boolean) => {
    fastCount.current = Math.max(0, fastCount.current + (fast ? 1 : -1));
  }, []);

  return <LocationContext.Provider value={{ permission, position, request, setFast }}>{children}</LocationContext.Provider>;
}

export function useDriverLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error('useDriverLocation must be used within LocationProvider');
  return ctx;
}

/** Marks the current screen as a navigation screen: faster location updates while it is open. */
export function useFastLocation(active = true) {
  const { setFast } = useDriverLocation();
  useEffect(() => {
    if (!active) return;
    setFast(true);
    return () => setFast(false);
  }, [active, setFast]);
}
