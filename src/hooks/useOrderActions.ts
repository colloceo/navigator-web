import { useState } from 'react';
import { useApi, useAuth } from '../contexts/AuthContext';
import type { Order } from '../types';
import { orderVariant } from '../utils/orderGroups';

/** Accept or decline an offer or an assignment, the way the phone app does. */
export function useOfferActions(order: Order | null) {
  const api = useApi();
  const { driver } = useAuth();
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: 'accept' | 'decline'): Promise<Order | true | null> => {
    if (!order) return null;
    setBusy(kind);
    setError(null);
    const pending = orderVariant(order) === 'pending';
    try {
      if (kind === 'accept') {
        // Assignments are accepted; ad-hoc offers are claimed by starting them with `assign`.
        return pending
          ? await api<Order>(`orders/${order.id}/accept-assignment`, { method: 'POST', body: {} })
          : await api<Order>(`orders/${order.id}/start`, { method: 'POST', body: { assign: driver?.id } });
      }
      await api(`orders/${order.id}/${pending ? 'decline-assignment' : 'decline-ping'}`, { method: 'POST', body: {} });
      return true;
    } catch (err) {
      setError((err as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  };

  return { accept: () => run('accept'), decline: () => run('decline'), busy, error };
}
