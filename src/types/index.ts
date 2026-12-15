export type Place = {
  id?: string;
  name?: string | null;
  street1?: string | null;
  street2?: string | null;
  city?: string | null;
  address?: string | null;
  phone?: string | null;
  location?: { type?: string; coordinates?: [number, number] } | null;
  latitude?: number | null;
  longitude?: number | null;
  tracking_number?: { tracking_number?: string; status_code?: string } | string | null;
  status_code?: string | null;
};

export type Person = { id?: string; name?: string | null; phone?: string | null; email?: string | null; photo_url?: string | null };

export type Entity = { id?: string; name?: string | null; description?: string | null; sku?: string | null; photo_url?: string | null };

export type Payload = {
  id?: string;
  pickup?: Place | null;
  dropoff?: Place | null;
  return?: Place | null;
  waypoints?: Place[];
  entities?: Entity[];
  current_waypoint?: string | null;
  cod_amount?: number | string | null;
  cod_currency?: string | null;
  cod_payment_method?: string | null;
};

export type Activity = {
  code: string;
  status?: string;
  details?: string;
  complete?: boolean;
  require_pod?: boolean;
  pod_method?: string | null;
  _resolved_status?: string | null;
  _resolved_details?: string | null;
};

export type Order = {
  id: string;
  public_id?: string;
  internal_id?: string | null;
  tracking_number?: { tracking_number?: string } | null;
  status: string;
  type?: string | null;
  adhoc?: boolean;
  adhoc_offer?: { status: string; expires_at: string | null } | null;
  dispatched?: boolean;
  started?: boolean;
  scheduled_at?: string | null;
  created_at?: string;
  updated_at?: string;
  notes?: string | null;
  payload?: Payload | null;
  customer?: Person | null;
  facilitator?: Person | null;
  driver_assigned?: { id?: string; name?: string } | string | null;
  tracker_data?: unknown;
  meta?: Record<string, unknown> | null;
};

export type Vehicle = {
  id: string;
  name?: string | null;
  plate_number?: string | null;
  make?: string | null;
  model?: string | null;
  year?: string | number | null;
  photo_url?: string | null;
};

export type Driver = {
  id: string;
  user?: string;
  name?: string;
  email?: string | null;
  phone?: string | null;
  photo_url?: string | null;
  avatar_url?: string | null;
  online?: boolean;
  status?: string | null;
  token?: string;
  vehicle?: Vehicle | string | null;
  current_job?: string | null;
  company?: string;
  location?: { type?: string; coordinates?: [number, number] } | null;
};

export type Organization = { id: string; name: string; logo_url?: string | null };

export type ChatParticipant = { id: string; user?: string; name?: string; avatar_url?: string | null; is_online?: boolean };

export type ChatMessage = {
  id: string;
  sender?: string | ChatParticipant;
  content: string;
  created_at: string;
  attachments?: unknown[];
};

export type ChatChannel = {
  id: string;
  name?: string | null;
  title?: string | null;
  participants?: ChatParticipant[];
  messages?: ChatMessage[];
  last_message?: ChatMessage | null;
  unread_count?: number;
  updated_at?: string;
  created_at?: string;
};

export type Issue = {
  id: string;
  type?: string;
  category?: string;
  priority?: string;
  status?: string;
  report?: string;
  created_at?: string;
};

export type FuelReport = {
  id: string;
  status?: string;
  odometer?: string | number;
  volume?: string | number;
  metric_unit?: string;
  amount?: string | number;
  currency?: string;
  report?: string;
  created_at?: string;
};
