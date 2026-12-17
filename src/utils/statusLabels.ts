import type { Activity } from '../types';
import { titleize } from './format';

/**
 * Driver-facing wording for order and activity codes, in one place. The codes come from FleetOps
 * (default flow: created, dispatched, started, enroute, completed, canceled), storefront orders
 * (preparing, pickup_ready, driver_assigned, driver_enroute, order_canceled) and per-stop activities
 * (arrived, picked_up, loaded, out_for_delivery, delivered). Unknown codes fall back to Title Case.
 */
const STATUS: Record<string, string> = {
  created: 'Waiting for dispatch',
  pending: 'Pending',
  accepted: 'Accepted',
  driver_assigned: 'Assigned to you',
  dispatched: 'Ready to start',
  preparing: 'Being prepared',
  pickup_ready: 'Ready for pickup',
  ready: 'Ready',
  packed: 'Packed',
  started: 'Started',
  in_progress: 'In progress',
  enroute: 'On the way',
  en_route: 'On the way',
  driver_enroute: 'On the way',
  arrived: 'Arrived',
  picked_up: 'Picked up',
  loaded: 'Loaded',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  completed: 'Completed',
  returned: 'Returned',
  failed: 'Failed',
  canceled: 'Cancelled',
  cancelled: 'Cancelled',
  order_canceled: 'Cancelled',
  expired: 'Expired',
};

/** What an order or stop in this state is called on screen. */
export function statusLabel(code?: string | null): string {
  if (!code) return 'Unknown';
  return STATUS[code.toLowerCase()] ?? titleize(code);
}

/** Where the driver is heading, so "Arrived" can say "Arrived at pickup". */
export type StopKind = 'pickup' | 'dropoff' | 'stop' | null;

/** The wording on a button that moves the order on. */
const ACTION: Record<string, string> = {
  started: 'Start',
  enroute: 'On my way',
  en_route: 'On my way',
  driver_enroute: 'On my way',
  picked_up: 'Picked up',
  loaded: 'Loaded',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  completed: 'Finish order',
  returned: 'Returned',
  failed: 'Could not complete',
};

const STOP_WORDS: Record<Exclude<StopKind, null>, string> = { pickup: 'pickup', dropoff: 'drop off', stop: 'the stop' };

export function activityLabel(activity: Activity, stopKind: StopKind = null): string {
  const code = activity.code?.toLowerCase() ?? '';
  if (code === 'arrived') return stopKind ? `Arrived at ${STOP_WORDS[stopKind]}` : 'Arrived';
  if (ACTION[code]) return ACTION[code];
  // A code the organisation made up: its wording names a state ("Trip in progress"), so say it is an action.
  return `Mark as: ${activity._resolved_status || activity.status || titleize(code)}`;
}

/** Short past-tense line for the confirmation after a step is done. */
export function activityDone(activity: Activity, stopKind: StopKind = null): string {
  const code = activity.code?.toLowerCase() ?? '';
  if (code === 'arrived') return stopKind ? `Arrived at ${STOP_WORDS[stopKind]}` : 'Arrived';
  if (code === 'completed') return 'Order completed';
  if (code === 'started') return 'Order started';
  if (code === 'enroute' || code === 'en_route' || code === 'driver_enroute') return 'On your way';
  if (STATUS[code]) return STATUS[code];
  return activity._resolved_status || activity.status || titleize(code);
}
