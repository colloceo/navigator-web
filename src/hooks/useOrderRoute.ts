import { useEffect, useMemo, useRef, useState } from 'react';
import { useApi } from '../contexts/AuthContext';
import { useDriverLocation } from '../contexts/LocationContext';
import type { Order } from '../types';
import { currentStopIndex, orderStops, placeLatLng } from '../utils/format';
import { fetchRoute, haversine, type LatLng, type Route } from '../utils/route';

type Tracker = { progress_percentage?: number; current_destination_eta?: number; total_distance?: number };

const REROUTE_AFTER_M = 150;
const MIN_REFETCH_MS = 20000;

/**
 * Route, distance, ETA and progress for an order. Like the app, the road route comes
 * from OSRM from where the driver is now through the stops still ahead; the server's
 * tracker is the fallback when there is no route or no position.
 */
export function useOrderRoute(order: Order | null | undefined) {
  const api = useApi();
  const { position } = useDriverLocation();
  const [route, setRoute] = useState<Route | null>(null);
  const [tracker, setTracker] = useState<Tracker | null>(null);
  const lastFetch = useRef<{ at: number; from: LatLng | null; key: string; failed: boolean }>({ at: 0, from: null, key: '', failed: false });
  const inFlight = useRef<AbortController | null>(null);

  const stops = useMemo(() => (order ? (orderStops(order).map(placeLatLng).filter(Boolean) as LatLng[]) : []), [order]);
  const currentStop = order ? Math.min(currentStopIndex(order), Math.max(stops.length - 1, 0)) : 0;
  const ahead = useMemo(() => stops.slice(currentStop), [stops, currentStop]);
  const driver = position ? { lat: position.lat, lng: position.lng } : null;
  const orderId = order?.id;
  const status = order?.status;

  // Tracker, polled every 20 s and on every status change, as in the app.
  useEffect(() => {
    if (!orderId) return;
    let alive = true;
    const load = () =>
      api<Tracker>(`orders/${orderId}/tracker`)
        .then((t) => alive && setTracker(t ?? null))
        .catch(() => undefined);
    void load();
    const id = setInterval(load, 20000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [api, orderId, status]);

  // Runs on every GPS fix: only a newer request (or unmount) may cancel the one in flight.
  useEffect(() => {
    if (!ahead.length) {
      inFlight.current?.abort();
      setRoute(null);
      return;
    }
    const key = ahead.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';');
    const prev = lastFetch.current;
    const since = Date.now() - prev.at;
    const moved = driver && prev.from ? haversine(driver, prev.from) : Infinity;
    const due =
      prev.key !== key ||
      (moved > REROUTE_AFTER_M && since > MIN_REFETCH_MS) ||
      (!prev.from && !!driver) ||
      (prev.failed && since > MIN_REFETCH_MS);
    if (!due) return;
    const stopsChanged = prev.key !== key;
    lastFetch.current = { at: Date.now(), from: driver, key, failed: false };
    inFlight.current?.abort();
    const ctrl = new AbortController();
    inFlight.current = ctrl;
    void fetchRoute(driver ? [driver, ...ahead] : ahead, ctrl.signal).then((r) => {
      if (ctrl.signal.aborted) return;
      if (r) setRoute(r);
      else {
        lastFetch.current.failed = true;
        if (stopsChanged) setRoute(null);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ahead, driver?.lat, driver?.lng]);

  useEffect(() => () => inFlight.current?.abort(), []);

  const remaining = route ? route.distance : null;
  const total = useMemo(() => {
    let d = 0;
    for (let i = 1; i < stops.length; i++) d += haversine(stops[i - 1], stops[i]);
    return d;
  }, [stops]);

  const progress =
    remaining != null && total > 0 ? Math.max(0, Math.min(100, Math.round((1 - remaining / total) * 100))) : Math.round(tracker?.progress_percentage ?? 0);
  const etaSeconds =
    route?.legs?.[0]?.duration ?? (Number.isFinite(tracker?.current_destination_eta) && tracker!.current_destination_eta !== -1 ? tracker!.current_destination_eta! : null);

  return {
    stops,
    currentStop,
    driver,
    // Road route from the driver through the stops still ahead. Stops already passed keep their
    // markers but get no line: joining them on drew a straight segment across the map.
    path: route ? route.path : null,
    distanceRemaining: remaining,
    /** Metres by road to the next stop. */
    nextStopDistance: route?.legs?.[0]?.distance ?? null,
    /** Seconds to the next stop. */
    etaSeconds,
    progress,
  };
}
