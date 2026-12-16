import type { Order } from '../types';
import type { Tone } from './orderStatus';
import { statusLabel } from './statusLabels';

// Same classification as the phone app (utils/order-groups.ts).

export type OrderVariant = 'adhoc' | 'pending' | 'normal';

function assignedId(order: Order): string | null {
  const a = order.driver_assigned;
  return typeof a === 'string' ? a : a?.id ?? null;
}

export function orderVariant(order: Order): OrderVariant {
  if (order.adhoc === true && !assignedId(order)) return 'adhoc';
  if (order.driver_assignment_status === 'pending') return 'pending';
  return 'normal';
}

export function needsResponse(order: Order): boolean {
  return orderVariant(order) !== 'normal';
}

export function isFinishedOrder(order: Order): boolean {
  return ['completed', 'canceled', 'order_canceled', 'failed', 'expired'].includes(order.status);
}

export function isInProgress(order: Order): boolean {
  return !!order.started || !['created', 'dispatched', 'pending', ...['completed', 'canceled', 'order_canceled', 'failed', 'expired']].includes(order.status);
}

export function isDispatched(order: Order): boolean {
  return !!order.dispatched || order.status === 'dispatched';
}

/** The job in hand: accepted and dispatched or started, not waiting on a response, not finished. */
export function isCurrentWork(order: Order): boolean {
  return (isDispatched(order) || isInProgress(order)) && order.driver_assignment_status !== 'pending' && !isFinishedOrder(order);
}

export function orderPill(order: Order): { label: string; tone: Tone } {
  const variant = orderVariant(order);
  if (variant === 'pending') return { label: 'Needs response', tone: 'warn' };
  if (variant === 'adhoc') return { label: 'New offer', tone: 'warn' };
  const status = order.status ?? '';
  if (status === 'created' && order.driver_assignment_status === 'accepted') return { label: 'Awaiting dispatch', tone: 'warn' };
  const label = statusLabel(status);
  if (status === 'completed') return { label, tone: 'ok' };
  if (['canceled', 'order_canceled', 'failed', 'expired'].includes(status)) return { label, tone: 'bad' };
  if (['created', 'pending'].includes(status)) return { label, tone: 'warn' };
  return { label, tone: 'accent' };
}

export function uniqueOrders(orders: Order[]): Order[] {
  const seen = new Set<string>();
  return orders.filter((o) => o && (seen.has(o.id) ? false : (seen.add(o.id), true)));
}

export type OrderGroups = {
  /** The job in hand, if any. */
  current: Order | null;
  /** Assignments waiting for an answer and nearby offers. */
  respond: Order[];
  /** Accepted work that is not the current job. */
  upcoming: Order[];
  /** Upcoming work the dispatcher has not sent out yet. */
  awaitingDispatch: Order[];
  completedToday: Order[];
  /** Older orders not shown in any group above. */
  recent: Order[];
};

/**
 * The one place that decides which order belongs where. The tab bar count, the dashboard and the
 * Orders tab all read these groups, so their numbers always agree.
 */
export function groupOrders(data: { active: Order[]; today: Order[]; nearby: Order[]; recent: Order[] }): OrderGroups {
  const respond = uniqueOrders([...data.active.filter(needsResponse), ...data.nearby]);
  const open = uniqueOrders([...data.active, ...data.today]).filter((o) => !isFinishedOrder(o) && !needsResponse(o));
  const current = open.find(isCurrentWork) ?? null;
  const upcoming = open.filter((o) => o.id !== current?.id);
  const awaitingDispatch = upcoming.filter((o) => !isDispatched(o) && !isInProgress(o));
  const completedToday = data.today.filter((o) => o.status === 'completed');
  const shown = new Set([current?.id, ...respond.map((o) => o.id), ...upcoming.map((o) => o.id), ...completedToday.map((o) => o.id)]);
  const recent = data.recent.filter((o) => !shown.has(o.id));
  return { current, respond, upcoming, awaitingDispatch, completedToday, recent };
}

/** When an offer stops being open, if the server says so. */
export function offerExpiry(order: Order): Date | null {
  const offer = order.adhoc_offer;
  if (!offer?.expires_at || !needsResponse(order)) return null;
  if (['accepted', 'declined', 'claimed', 'canceled', 'cancelled'].includes(offer.status)) return null;
  const date = new Date(offer.expires_at);
  return Number.isNaN(date.getTime()) ? null : date;
}
