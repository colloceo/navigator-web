import { useCallback } from 'react';
import { request, type RequestOptions } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { TINYDROP_BASE } from '../../contexts/ExperienceContext';

export type TdStudent = {
  uuid: string;
  student_uuid: string;
  student_public_id?: string | null;
  full_name?: string | null;
  preferred_name?: string | null;
  photo_url?: string | null;
  birthday_today?: boolean;
  grade?: string | null;
  classroom?: string | null;
  medical_notes?: string | null;
  status: 'pending' | 'boarded' | 'dropped_off' | 'absent' | 'no_show' | string;
  confirmation_method?: string | null;
  confirmed_at?: string | null;
  notes?: string | null;
  primary_guardian?: { name?: string | null; phone?: string | null; relationship?: string | null } | null;
  /** Short hash of the child's working bus card (never the code), to match a scan with no signal. */
  card_hash?: string | null;
  /** Special trips: has medical notes (shown on the roll call). */
  medical?: boolean;
  /** Handed over on this phone with no signal; not sent yet. */
  queued?: boolean;
};

export type TdStop = {
  uuid: string;
  public_id: string;
  sequence: number;
  stop_type: 'home' | 'school' | 'venue';
  /** Special trips: what the stop is for. board | venue | arrive | depart | drop */
  role?: 'board' | 'venue' | 'arrive' | 'depart' | 'drop' | null;
  role_label?: string | null;
  notes?: string | null;
  /** Special-trip venues while the trip is on: the roll call there. */
  headcount?: TdHeadcount | null;
  label?: string | null;
  status: 'pending' | 'approaching' | 'arrived' | 'completed' | 'skipped' | string;
  is_current: boolean;
  is_locked: boolean;
  lat: number | null;
  lng: number | null;
  address?: string | null;
  security_access_code?: string | null;
  estimated_arrival_at?: string | null;
  arrived_at?: string | null;
  completed_at?: string | null;
  students: TdStudent[];
  /** Has an arrival or handover saved on this phone that is not sent yet. */
  queued?: boolean;
};

export type TdHeadcountState = 'off' | 'on' | 'staying' | 'collected' | 'missing' | 'found' | null;

export type TdHeadcount = {
  total: number;
  on: number;
  off: number;
  staying: number;
  collected: number;
  missing: number;
  unchecked: number;
  children: { student_uuid: string; student_id?: string | null; name?: string | null; state: TdHeadcountState; note?: string | null; by?: string | null; at?: string | null; queued?: boolean }[];
};

export type TdMissing = { student_uuid: string; student_id?: string | null; name: string; stop_id: string; stop: string; since: string; by?: string | null };

export type TdTrip = {
  uuid: string;
  /** school (a daily run) or excursion (a special trip leg) */
  kind?: 'school' | 'excursion';
  leg?: 'out' | 'return' | null;
  excursion?: { id: string; title: string; teacher_name?: string | null; teacher_phone?: string | null; venue?: string | null } | null;
  /** Special trips: children who cannot be found right now. */
  missing?: TdMissing[];
  public_id: string;
  route_name?: string | null;
  school_name?: string | null;
  vehicle_plate?: string | null;
  vehicle_name?: string | null;
  direction: 'pickup' | 'dropoff';
  trip_date?: string | null;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | string;
  scheduled_start_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  current_stop_sequence?: number | null;
  route_geometry?: { type: string; coordinates: [number, number][] } | null;
  total_distance_m?: number | null;
  total_duration_s?: number | null;
  stop_count: number;
  total_students: number;
  confirmed_students: number;
  pending_students: number;
  no_show_students: number;
  stops: TdStop[];
  driver_state: {
    checklist: { passed: boolean; failed: string[]; at: string } | null;
    sweep_at: string | null;
    delay: { minutes: number; reason?: string | null; at: string } | null;
    sos: { at: string; open?: boolean } | null;
    flags?: { stop_id: string; label: string; students?: string; at: string }[];
    unread: Record<string, number>;
    school: { name?: string | null; phone?: string | null } | null;
  };
};

export type TdMessage = { id: string; from: 'driver' | 'guardian'; sender_name?: string | null; body: string; created_at: string; read: boolean };

export type TdAlert = { id: string; kind: string; title: string; body: string; tone: string; url?: string | null; trip_id?: string | null; urgent: boolean; created_at: string; read_at: string | null };

/** TinyDrop API (`/api/tinydrop/v1/driver/...`) with the signed-in driver's token. */
export function useTd() {
  const { token } = useAuth();
  return useCallback(
    <T = any,>(path: string, options: Omit<RequestOptions, 'token' | 'base'> = {}) =>
      request<T>(`driver/${path.replace(/^\/+/, '')}`, { ...options, token, base: TINYDROP_BASE }),
    [token]
  );
}

export const isSpecial = (t: Pick<TdTrip, 'kind'>) => t.kind === 'excursion';

export const tripLabel = (t: Pick<TdTrip, 'direction' | 'kind' | 'leg' | 'excursion'>) =>
  isSpecial(t) ? `${t.excursion?.title ?? 'Special trip'}${t.leg === 'return' ? ', way back' : ''}` : t.direction === 'dropoff' ? 'Afternoon drop-off' : 'Morning pickup';

export function timeOf(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/** Gate labels are often stored in capitals with "(siblings)"; show them as a person writes them. */
export function gateName(raw?: string | null, fallback = 'Stop') {
  if (!raw) return fallback;
  const cleaned = raw.replace(/\s*\(siblings\)/i, '').trim();
  return cleaned === cleaned.toUpperCase() ? cleaned.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : cleaned;
}

export function firstName(full?: string | null) {
  return (full ?? '').trim().split(/\s+/)[0] || 'Child';
}

export function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function distanceLabel(m: number) {
  return m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`;
}

/** Who is on the bus right now: boarded on a pickup; boarded and not yet dropped on a drop-off. */
export function rollCall(trip: TdTrip) {
  // At a special-trip venue the count is the venue's: who is on the bus there.
  const venue = trip.stops.find((s) => s.is_current && s.stop_type === 'venue' && s.headcount && !['pending', 'approaching'].includes(s.status));
  if (isSpecial(trip) && venue?.headcount) {
    const hc = venue.headcount;
    const away = hc.staying + hc.collected;
    const on = venue.role === 'depart' ? hc.on : hc.children.filter((c) => c.state === 'on' || c.state === null).length;
    return { onBoard: on, expected: hc.total - away };
  }
  if (isSpecial(trip) && trip.leg === 'return') {
    const riding = trip.stops.flatMap((s) => s.students).filter((s) => !['absent', 'no_show'].includes(s.status));
    return { onBoard: riding.filter((s) => s.status === 'pending').length, expected: riding.length };
  }
  const all = trip.stops.flatMap((s) => (s.stop_type === 'home' || isSpecial(trip) ? s.students : []));
  const riding = all.filter((s) => !['absent'].includes(s.status));
  const onBoard = all.filter((s) => s.status === 'boarded').length;
  return { onBoard, expected: riding.length };
}
