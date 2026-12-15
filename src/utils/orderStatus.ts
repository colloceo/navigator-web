import type { Order } from '../types';
import { titleize } from './format';

export const FINISHED = ['completed', 'canceled', 'cancelled', 'order_canceled', 'failed', 'expired'];

export function isFinished(order: Order): boolean {
  return FINISHED.includes(order.status);
}

export function isOffer(order: Order, driverId?: string): boolean {
  if (!order.adhoc) return false;
  const assigned = typeof order.driver_assigned === 'string' ? order.driver_assigned : order.driver_assigned?.id;
  return !assigned || assigned !== driverId;
}

export type Tone = 'accent' | 'ok' | 'warn' | 'bad' | 'muted';

export function statusTone(status?: string | null): Tone {
  switch (status) {
    case 'completed':
      return 'ok';
    case 'canceled':
    case 'cancelled':
    case 'order_canceled':
    case 'failed':
      return 'bad';
    case 'created':
    case 'dispatched':
    case 'pending':
      return 'warn';
    case 'expired':
      return 'muted';
    default:
      return 'accent';
  }
}

export function statusLabel(status?: string | null): string {
  if (!status) return 'Unknown';
  if (status === 'created') return 'Not dispatched';
  return titleize(status);
}
