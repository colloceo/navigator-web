import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CircleCheck, Map as MapIcon, Package } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useDriverWork } from '../contexts/DriverWorkContext';
import type { Order } from '../types';
import { money, orderNumber, orderStops, placeTitle } from '../utils/format';
import { formatDistance } from '../utils/route';
import { Sheet } from './ui/Sheet';

function amount(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * The moment a job is finished: what it paid (when the driver's earnings moved), today's totals,
 * and where to go next. Earnings come only from the driver record (`today_earnings`); the order
 * itself carries no pay, so "This job" is the rise in today's earnings and is left out if there is none.
 */
export function JobDoneSheet({ order, earnedBefore, onClose }: { order: Order | null; earnedBefore: unknown; onClose: () => void }) {
  const navigate = useNavigate();
  const { driver } = useAuth();
  const { groups, orders } = useDriverWork();

  // Look again so today's totals and what comes next include this job.
  useEffect(() => {
    if (order) void orders.reload(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id]);

  if (!order) return null;

  const before = amount(earnedBefore);
  const now = amount(driver?.today_earnings);
  const thisJob = before != null && now != null && now > before ? now - before : null;
  const doneIds = new Set([order.id, ...(groups?.completedToday ?? []).map((o) => o.id)]);
  const stops = orderStops(order);
  const last = stops[stops.length - 1];
  const respond = groups?.respond ?? [];
  const next = (groups?.current && groups.current.id !== order.id ? groups.current : null) ?? groups?.upcoming.find((o) => o.id !== order.id) ?? null;

  const go = (to: string) => {
    onClose();
    navigate(to, { replace: true });
  };

  return (
    <Sheet open title="Job done" onClose={() => go('/dashboard')}>
      <div className="text-center">
        <CircleCheck className="mx-auto h-12 w-12 text-ok" aria-hidden="true" />
        <p className="mt-3 text-xl font-bold text-ink">Delivered</p>
        <p className="mt-1 text-sm text-ink2">
          {orderNumber(order)}
          {last ? ` to ${placeTitle(last)}` : ''}
          {order.distance ? `, ${formatDistance(order.distance)}` : ''}
        </p>
        {thisJob != null && (
          <p className="mt-3 text-sm text-ink2">
            This job <span className="text-lg font-bold text-ink">{money(thisJob, driver?.currency)}</span>
          </p>
        )}
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-lg bg-card px-2 py-3">
          <dt className="text-[11px] font-medium text-muted">Jobs done today</dt>
          <dd className="mt-0.5 text-base font-bold text-ink">{doneIds.size}</dd>
        </div>
        <div className="rounded-lg bg-card px-2 py-3">
          <dt className="text-[11px] font-medium text-muted">Earned today</dt>
          <dd className="mt-0.5 text-base font-bold text-ink">{now != null ? money(now, driver?.currency) : '–'}</dd>
        </div>
      </dl>

      <div className="mt-5 space-y-2">
        {respond.length > 0 ? (
          <button type="button" className="btn-primary w-full py-3" onClick={() => go('/orders')}>
            <Package className="h-4 w-4" />
            {respond.length === 1 ? 'See the new offer' : `See ${respond.length} new offers`}
          </button>
        ) : next ? (
          <button type="button" className="btn-primary w-full py-3" onClick={() => go(`/orders/${next.id}`)}>
            Next job: {orderNumber(next)} <ArrowRight className="h-4 w-4" />
          </button>
        ) : null}
        <button type="button" className={`${respond.length > 0 || next ? 'btn-quiet' : 'btn-primary'} w-full py-3`} onClick={() => go('/dashboard')}>
          <MapIcon className="h-4 w-4" /> Back to the map
        </button>
      </div>
    </Sheet>
  );
}
