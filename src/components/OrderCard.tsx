import { Link } from 'react-router-dom';
import { ChevronRight, Clock } from 'lucide-react';
import type { Order } from '../types';
import { dayLabel, orderNumber, orderStops, placeLine, placeTitle } from '../utils/format';
import { statusLabel, statusTone } from '../utils/orderStatus';
import { Badge } from './ui/Badge';

export function StopsRail({ order, compact = false }: { order: Order; compact?: boolean }) {
  const stops = orderStops(order);
  if (!stops.length) return <p className="text-sm text-muted">No stops on this order.</p>;
  const shown = compact && stops.length > 3 ? [stops[0], stops[stops.length - 1]] : stops;
  const hidden = stops.length - shown.length;
  return (
    <ol className="relative space-y-3">
      {shown.map((stop, i) => {
        const first = i === 0;
        const last = i === shown.length - 1;
        return (
          <li key={stop.id ?? i} className="relative flex gap-3">
            {!last && <span className="absolute left-[7px] top-5 h-[calc(100%-4px)] w-px bg-line" aria-hidden="true" />}
            <span
              className={`relative mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-[3px] ${first ? 'border-accent bg-sheet' : last ? 'border-ok bg-ok' : 'border-ink2 bg-sheet'}`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{placeTitle(stop)}</p>
              {placeLine(stop) && <p className="truncate text-xs text-ink2">{placeLine(stop)}</p>}
              {compact && first && hidden > 0 && <p className="mt-1 text-xs text-muted">+{hidden} more stops</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function OrderCard({ order, footer }: { order: Order; footer?: React.ReactNode }) {
  return (
    <div className="panel overflow-hidden">
      <Link to={`/orders/${order.id}`} className="block p-4 hover:bg-card/60">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-mono text-[13px] font-semibold text-ink">{orderNumber(order)}</p>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
              <Clock className="h-3 w-3" />
              {dayLabel(order.scheduled_at || order.created_at)}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge tone={statusTone(order.status)}>{statusLabel(order.status)}</Badge>
            <ChevronRight className="h-4 w-4 text-muted" />
          </div>
        </div>
        <StopsRail order={order} compact />
      </Link>
      {footer && <div className="border-t border-line px-4 py-3">{footer}</div>}
    </div>
  );
}
