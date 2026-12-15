import { useEffect, useRef } from 'react';
import { useApi, useAuth } from '../contexts/AuthContext';

const MIN_INTERVAL_MS = 30000;

/**
 * While the driver is online and this page is open, send their position to
 * drivers/{id}/track so dispatch and the customer see them move. Browsers stop
 * this when the page is closed or in the background: the phone app is still
 * what tracks a driver all day.
 */
export function usePresence(enabled: boolean) {
  const { driver } = useAuth();
  const api = useApi();
  const lastSent = useRef(0);
  const online = !!driver?.online;
  const driverId = driver?.id;

  useEffect(() => {
    if (!enabled || !online || !driverId || !('geolocation' in navigator)) return;
    const watch = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastSent.current < MIN_INTERVAL_MS) return;
        lastSent.current = now;
        const { latitude, longitude, heading, speed, altitude } = pos.coords;
        api(`drivers/${driverId}/track`, {
          method: 'POST',
          body: { latitude, longitude, heading: heading ?? undefined, speed: speed ?? undefined, altitude: altitude ?? undefined },
        }).catch(() => undefined);
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 30000 }
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [enabled, online, driverId, api]);
}
