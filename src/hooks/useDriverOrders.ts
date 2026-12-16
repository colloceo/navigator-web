import { useCallback } from 'react';
import { format } from 'date-fns';
import { useApi, useAuth } from '../contexts/AuthContext';
import { useChannel } from '../contexts/RealtimeContext';
import { asList, type ApiError } from '../services/api';
import type { Order } from '../types';
import { uniqueOrders } from '../utils/orderGroups';
import { useResource } from './useResource';

export type DriverOrders = { active: Order[]; today: Order[]; nearby: Order[]; recent: Order[] };

/** Every list the Orders tab and the Dashboard need, as the phone app queries them. */
export function useDriverOrders(options: { includeRecent?: boolean; pollMs?: number } = {}) {
  const { includeRecent = false, pollMs = 30000 } = options;
  const api = useApi();
  const { driver } = useAuth();
  const driverId = driver?.id ?? '';

  const load = useCallback(
    async (signal: AbortSignal): Promise<DriverOrders> => {
      // A list the server refuses (some setups reject the nearby query) counts as empty. But no
      // signal, or the driver's own active orders failing, is an error: the screens must not say
      // "no work" when they simply could not ask. The last good lists stay on screen meanwhile.
      const failures: unknown[] = [];
      const get = (query: Record<string, string | number | boolean>, essential = false) =>
        api('orders', { query: { sort: '-created_at', ...query }, signal })
          .then((r) => asList<Order>(r))
          .catch((err) => {
            if ((err as Error)?.name === 'AbortError') throw err;
            if (essential || (err as ApiError)?.offline) failures.push(err);
            return [] as Order[];
          });
      const [active, created, today, nearby, recent] = await Promise.all([
        get({ driver_assigned: driverId, active: true, limit: -1 }, true),
        get({ driver_assigned: driverId, status: 'created', limit: -1 }),
        // `on` is matched against the order's date, so it must be plain yyyy-MM-dd.
        get({ driver_assigned: driverId, on: format(new Date(), 'yyyy-MM-dd'), limit: -1 }),
        get({ nearby: driverId, adhoc: 1, unassigned: 1, dispatched: 1, limit: -1 }),
        includeRecent ? get({ driver_assigned: driverId, limit: 30 }) : Promise.resolve([] as Order[]),
      ]);
      if (failures.length) throw failures[0];
      return {
        active: uniqueOrders([...active, ...created.filter((o) => o.driver_assignment_status !== 'declined')]),
        today,
        nearby,
        recent,
      };
    },
    [api, driverId, includeRecent]
  );

  const resource = useResource(load, [load], { pollMs, enabled: !!driverId });
  // Any `order.*` event on the driver's own channel means "look again", as in the app.
  useChannel(driverId ? `driver.${driverId}` : null, (event) => {
    const name = String(event?.event ?? '');
    if (!name || name.startsWith('order.')) void resource.reload(true);
  });
  return resource;
}
