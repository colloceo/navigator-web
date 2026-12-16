import { useState } from 'react';
import { useApi, useAuth } from '../contexts/AuthContext';
import type { Order } from '../types';
import { QUEUED, send } from '../services/statusQueue';
import { orderVariant } from '../utils/orderGroups';

/**
 * Accept or decline an offer or an assignment, the way the phone app does. With no signal both are
 * saved on the phone and sent once signal returns; `'queued'` comes back instead of the answer.
 */
export function useOfferActions(order: Order | null) {
  const api = useApi();
  const { driver } = useAuth();
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: 'accept' | 'decline'): Promise<Order | true | 'queued' | null> => {
    if (!order) return null;
    setBusy(kind);
    setError(null);
    const pending = orderVariant(order) === 'pending';
    try {
      if (kind === 'accept') {
        // Assignments are accepted; ad-hoc offers are claimed by starting them with `assign`.
        const res = await send<Order>(api, {
          orderId: order.id,
          kind: 'accept',
          path: pending ? `orders/${order.id}/accept-assignment` : `orders/${order.id}/start`,
          body: pending ? {} : { assign: driver?.id },
          label: 'Offer accepted',
        });
        return res === QUEUED ? 'queued' : res;
      }
      const res = await send(api, {
        orderId: order.id,
        kind: 'decline',
        path: `orders/${order.id}/${pending ? 'decline-assignment' : 'decline-ping'}`,
        body: {},
        label: 'Offer declined',
      });
      return res === QUEUED ? 'queued' : true;
    } catch (err) {
      setError((err as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  };

  return { accept: () => run('accept'), decline: () => run('decline'), busy, error };
}
