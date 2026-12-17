import { format as formatDate, formatDistanceToNowStrict, isToday, isTomorrow, isYesterday } from 'date-fns';
import type { Order, Place } from '../types';

export function initials(name?: string | null): string {
  if (!name?.trim()) return '?';
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function titleize(value?: string | null): string {
  if (!value) return '';
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function underscore(value?: string | null): string {
  return (value ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function parseDate(value?: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function dayLabel(value?: string | null): string {
  const date = parseDate(value);
  if (!date) return '';
  if (isToday(date)) return `Today, ${formatDate(date, 'HH:mm')}`;
  if (isTomorrow(date)) return `Tomorrow, ${formatDate(date, 'HH:mm')}`;
  if (isYesterday(date)) return `Yesterday, ${formatDate(date, 'HH:mm')}`;
  return formatDate(date, 'EEE d MMM, HH:mm');
}

export function shortDate(value?: string | null): string {
  const date = parseDate(value);
  return date ? formatDate(date, 'd MMM yyyy') : '';
}

export function relative(value?: string | null): string {
  const date = parseDate(value);
  return date ? `${formatDistanceToNowStrict(date)} ago` : '';
}

export function dayDivider(date: Date): string {
  if (isToday(date)) return 'Today';
  if (isYesterday(date)) return 'Yesterday';
  return formatDate(date, 'EEEE, d MMM');
}

export function clock(date: Date): string {
  return formatDate(date, 'HH:mm');
}

/**
 * Names and addresses typed in capitals ("JAMES GICHURU RD") read as "James Gichuru Rd". Text with
 * any lower-case letter is left exactly as typed, and so are short codes like "B" or "A12".
 */
export function readableCase(value?: string | null): string {
  if (!value) return '';
  if (value !== value.toUpperCase() || !/[A-Z]{2}/.test(value)) return value;
  return value.toLowerCase().replace(/(^|[\s(/,-])([a-z])/g, (_, gap: string, ch: string) => gap + ch.toUpperCase());
}

export function placeTitle(place?: Place | null): string {
  if (!place) return 'Unknown place';
  return readableCase(place.name || place.street1 || place.address) || 'Unnamed place';
}

export function placeLine(place?: Place | null): string {
  if (!place) return '';
  const line = [place.street1, place.street2, place.city].filter(Boolean).map((part) => readableCase(part)).join(", ");
  const name = readableCase(place.name);
  const text = line && line !== name ? line : place.address && readableCase(place.address) !== name ? readableCase(place.address) : '';
  return text;
}

export function placeLatLng(place?: Place | null): { lat: number; lng: number } | null {
  if (!place) return null;
  const coords = place.location?.coordinates;
  if (Array.isArray(coords) && coords.length === 2 && (coords[0] !== 0 || coords[1] !== 0)) {
    return { lat: Number(coords[1]), lng: Number(coords[0]) };
  }
  if (typeof place.latitude === 'number' && typeof place.longitude === 'number') return { lat: place.latitude, lng: place.longitude };
  return null;
}

export function orderNumber(order: Order): string {
  return order.tracking_number?.tracking_number || order.internal_id || order.public_id || order.id;
}

/** Pickup, waypoints, dropoff: every place the driver has to go, in order. */
export function orderStops(order: Order): Place[] {
  const payload = order.payload;
  if (!payload) return [];
  const waypoints = Array.isArray(payload.waypoints) ? payload.waypoints : [];
  return [payload.pickup, ...waypoints, payload.dropoff].filter(Boolean) as Place[];
}

export function money(amount?: string | number | null, currency?: string | null): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) return '';
  // Fleetbase stores money in minor units.
  try {
    return new Intl.NumberFormat('en-KE', { style: 'currency', currency: currency || 'KES' }).format(n / 100);
  } catch {
    return `${currency ?? ''} ${(n / 100).toFixed(2)}`.trim();
  }
}

export function mapsDirectionsUrl(place?: Place | null): string | null {
  const pos = placeLatLng(place);
  if (pos) return `https://www.google.com/maps/dir/?api=1&destination=${pos.lat},${pos.lng}`;
  const text = [place?.street1, place?.city].filter(Boolean).join(', ');
  return text ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(text)}` : null;
}

/** Index (into orderStops) of the stop the driver is heading to now, as the app picks it. */
export function currentStopIndex(order: Order): number {
  const stops = orderStops(order);
  if (!stops.length) return 0;
  const currentId = order.payload?.current_waypoint;
  const byId = currentId ? stops.findIndex((s) => s.id === currentId) : -1;
  if (byId >= 0) return byId;
  const started = !!order.started || !['created', 'dispatched', 'pending'].includes(order.status);
  return started ? stops.length - 1 : 0;
}

/** "Good morning, Collins": time-of-day greeting with the first name, as shown on the dashboard. */
export function greeting(name?: string | null, now: Date = new Date()): string {
  const hour = now.getHours();
  const part = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const first = (name ?? '').trim().split(/\s+/)[0];
  return first ? `${part}, ${first}` : part;
}
