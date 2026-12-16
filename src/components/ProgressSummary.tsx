import { useCallback, useMemo } from 'react';
import { addDays, format, startOfWeek } from 'date-fns';
import { useApi, useAuth } from '../contexts/AuthContext';
import { useResource } from '../hooks/useResource';
import { ErrorNote } from './ui/ErrorNote';
import { asList } from '../services/api';
import type { Order } from '../types';
import { money } from '../utils/format';
import { uniqueOrders } from '../utils/orderGroups';
import { formatDistance } from '../utils/route';

type Totals = { jobs: number; distance: number | null };

function totals(orders: Order[]): Totals {
  const known = orders.map((o) => Number(o.distance)).filter((d) => Number.isFinite(d) && d > 0);
  return { jobs: orders.length, distance: known.length ? known.reduce((a, b) => a + b, 0) : null };
}

/**
 * Jobs done and route distance for today and this week (Monday to today), with today's earnings.
 * Days are counted the way the Orders tab counts "Completed today": orders matched to that date.
 * The server only reports earnings for today, so the week shows jobs and distance only.
 */
export function ProgressSummary() {
  const api = useApi();
  const { driver } = useAuth();
  const driverId = driver?.id ?? '';

  const load = useCallback(
    async (signal: AbortSignal) => {
      const today = new Date();
      const monday = startOfWeek(today, { weekStartsOn: 1 });
      const days: Date[] = [];
      for (let d = monday; d <= today; d = addDays(d, 1)) days.push(d);
      const perDay = await Promise.all(
        days.map((d) =>
          api('orders', { query: { driver_assigned: driverId, on: format(d, 'yyyy-MM-dd'), limit: -1 }, signal })
            .then((r) => asList<Order>(r).filter((o) => o.status === 'completed'))
            // A failed day is an error, not "0 jobs": counting it as empty would understate the week.
        )
      );
      return { today: totals(perDay[perDay.length - 1] ?? []), week: totals(uniqueOrders(perDay.flat())) };
    },
    [api, driverId]
  );
  const { data, loading, error, reload } = useResource(load, [load], { enabled: !!driverId });

  const earned = useMemo(() => {
    const n = Number(driver?.today_earnings);
    return driver?.today_earnings != null && driver.today_earnings !== '' && Number.isFinite(n) ? money(n, driver.currency) : 'Not yet';
  }, [driver?.today_earnings, driver?.currency]);

  // Before the first answer: "Loading"; if it never came: "Couldn't load", never a made-up 0.
  const value = (v: string) => (data ? v : loading ? 'Loading' : "Couldn't load");

  return (
    <section className="section-card p-4">
      <h2 className="mb-3 text-sm font-semibold text-ink">Your progress</h2>
      {error && (
        <div className="mb-3">
          <ErrorNote message={data ? `Couldn't refresh. ${error}` : error} onRetry={() => reload()} />
        </div>
      )}
      <p className="mb-2 text-xs font-medium text-muted">Today</p>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <Tile label="Jobs done" value={value(String(data?.today.jobs ?? 0))} />
        <Tile label="Route distance" value={value(data?.today.distance != null ? formatDistance(data.today.distance) : 'No data')} />
        <Tile label="Earned today" value={earned} />
      </dl>
      <p className="mb-2 mt-4 text-xs font-medium text-muted">This week, from Monday</p>
      <dl className="grid grid-cols-2 gap-2 text-center">
        <Tile label="Jobs done" value={value(String(data?.week.jobs ?? 0))} />
        <Tile label="Route distance" value={value(data?.week.distance != null ? formatDistance(data.week.distance) : 'No data')} />
      </dl>
      <p className="mt-3 text-xs text-muted">Earnings are shown for today only. Route distance is the planned distance of finished jobs.</p>
    </section>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-card px-2 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-bold text-ink">{value}</dd>
    </div>
  );
}
