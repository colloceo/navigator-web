// Fleetbase public API (v1), reached through this site's own /api path. The dev
// proxy and nginx forward it to the Fleetbase host; for the sign-in requests they
// also add the server key, so the browser never holds it.
const BASE = '/api/v1';

export class ApiError extends Error {
  readonly status?: number;
  readonly offline: boolean;
  constructor(message: string, status?: number, offline = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.offline = offline;
  }
}

export function isAuthError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

type Query = Record<string, string | number | boolean | null | undefined>;

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  token?: string | null;
  signal?: AbortSignal;
  /** API root other than Fleetbase's /v1, e.g. an extension's own (`/api/tinydrop/v1`). */
  base?: string;
};

function buildUrl(path: string, query?: Query, base: string = BASE): string {
  const url = `${base}/${path.replace(/^\/+/, '')}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

function messageFrom(payload: any, status: number): string {
  if (Array.isArray(payload?.errors) && payload.errors.length) return String(payload.errors[0]);
  if (payload?.errors && typeof payload.errors === 'object') {
    const first = Object.values(payload.errors)[0];
    if (Array.isArray(first) && first.length) return String(first[0]);
  }
  if (typeof payload?.error === 'string') return payload.error;
  if (typeof payload?.message === 'string') return payload.message;
  if (status === 401) return 'Your session has ended. Please sign in again.';
  if (status >= 500) return 'The server had a problem. Try again in a moment.';
  return `Request failed (${status}).`;
}

let onUnauthorized: (() => void) | null = null;

/** Called when an authenticated request comes back 401, so the app can sign the driver out. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

export async function request<T = any>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, token, signal, base } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query, base), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    throw new ApiError("Can't reach the server. Check your connection.", undefined, true);
  }

  const text = await response.text();
  let payload: any = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && token) onUnauthorized?.();
    throw new ApiError(messageFrom(payload, response.status), response.status);
  }

  if (payload && (payload.errors || payload.error) && !payload.id) {
    throw new ApiError(messageFrom(payload, response.status), response.status);
  }

  return payload as T;
}

/** List endpoints answer either with a bare array or with `{ data: [...] }`. */
export function asList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  const data = (payload as { data?: unknown })?.data;
  return Array.isArray(data) ? (data as T[]) : [];
}
