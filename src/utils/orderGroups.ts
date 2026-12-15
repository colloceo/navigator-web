import type { Order } from '../types';
import type { Tone } from './orderStatus';
import { titleize } from './format';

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
  const label = titleize(status);
  if (status === 'completed') return { label, tone: 'ok' };
  if (['canceled', 'order_canceled', 'failed', 'expired'].includes(status)) return { label, tone: 'bad' };
  if (['created', 'pending'].includes(status)) return { label, tone: 'warn' };
  return { label, tone: 'accent' };
}

export function uniqueOrders(orders: Order[]): Order[] {
  const seen = new Set<string>();
  return orders.filter((o) => o && (seen.has(o.id) ? false : (seen.add(o.id), true)));
}
