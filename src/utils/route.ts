import { config } from './config';

export type LatLng = { lat: number; lng: number };
export type Route = { path: LatLng[]; distance: number; duration: number; legs: { distance: number; duration: number }[] };

// The phone app routes with OSRM too (public server by default); override with VITE_OSRM_URL.
const OSRM = () => String(config('OSRM_URL', 'https://router.project-osrm.org')).replace(/\/+$/, '');

export async function fetchRoute(points: LatLng[], signal?: AbortSignal): Promise<Route | null> {
  if (points.length < 2) return null;
  const coords = points.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  try {
    const res = await fetch(`${OSRM()}/route/v1/driving/${coords}?overview=full&geometries=geojson`, { signal });
    if (!res.ok) return null;
    const json = await res.json();
    const route = json?.routes?.[0];
    if (!route) return null;
    return {
      path: (route.geometry?.coordinates ?? []).map(([lng, lat]: [number, number]) => ({ lat, lng })),
      distance: route.distance ?? 0,
      duration: route.duration ?? 0,
      legs: (route.legs ?? []).map((l: any) => ({ distance: l.distance ?? 0, duration: l.duration ?? 0 })),
    };
  } catch {
    return null;
  }
}

/** Straight-line distance in metres. */
export function haversine(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function formatDistance(m?: number | null): string {
  if (m == null || !Number.isFinite(m)) return 'Not known yet';
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

export function formatDuration(s?: number | null): string {
  if (s == null || !Number.isFinite(s) || s < 0) return 'Not known yet';
  const min = Math.max(1, Math.round(s / 60));
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}
