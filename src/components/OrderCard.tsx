import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ChevronRight, ChevronUp, Clock, Phone } from 'lucide-react';
import type { Order } from '../types';
import { dayLabel, orderNumber, orderStops, placeLine, placeTitle } from '../utils/format';
import { orderPill } from '../utils/orderGroups';
import { Badge } from './ui/Badge';

export function StopsRail({ order, compact = false, current = -1, callable = false }: { order: Order; compact?: boolean; current?: number; callable?: boolean }) {
  const [showCompleted, setShowCompleted] = useState(false);
  const stops = orderStops(order);
  if (!stops.length) return <p className="text-sm text-muted">No stops on this order.</p>;
  const canCollapseCompleted = !compact && current > 1;
  const hiddenCompleted = canCollapseCompleted && !showCompleted ? current : 0;
  const shown = compact && stops.length > 3
    ? [stops[0], stops[stops.length - 1]]
    : hiddenCompleted > 0
      ? stops.slice(hiddenCompleted)
      : stops;
  const hidden = stops.length - shown.length;
  return (
    <div className="space-y-2.5">
      {canCollapseCompleted && (
        <button
          type="button"
          onClick={() => setShowCompleted((v) => !v)}
          className="-my-2 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-accent hover:underline lg:min-h-0"
        >
          {showCompleted ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Hide {current} completed stops
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Show {current} completed stops
            </>
          )}
        </button>
      )}
      <ol className="relative space-y-3">
        {shown.map((stop, idx) => {
          const i = hiddenCompleted + idx;
          const first = i === 0;
          const last = i === stops.length - 1;
          const isLastShown = idx === shown.length - 1;
          const done = current >= 0 && i < current;
          return (
            <li key={stop.id ?? i} className="relative flex gap-3">
              {!isLastShown && <span className="absolute left-[7px] top-5 h-[calc(100%-4px)] w-px bg-line" aria-hidden="true" />}
              {done ? (
                <span className="relative mt-0.5 flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full bg-muted text-sheet" aria-hidden="true">
                  <Check className="h-2.5 w-2.5" strokeWidth={4} />
                </span>
              ) : (
                <span
                  className={`relative mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-[3px] ${first ? 'border-accent bg-sheet' : last ? 'border-ok bg-ok' : 'border-ink2 bg-sheet'}`}
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className={`truncate text-sm font-semibold ${done ? 'text-muted line-through' : 'text-ink'}`}>
                  {placeTitle(stop)}
                  {done && <span className="sr-only">, done</span>}
                  {current === i && <span className="ml-2 rounded bg-accent/10 px-1.5 py-0.5 text-xs font-bold text-accent no-underline">Now</span>}
                </p>
                {placeLine(stop) && <p className="truncate text-xs text-ink2">{placeLine(stop)}</p>}
                {compact && idx === 0 && hidden > 0 && <p className="mt-1 text-xs text-muted">+{hidden} more stops</p>}
              </div>
              {callable && stop.phone && (
                <a href={`tel:${stop.phone}`} aria-label={`Call ${placeTitle(stop)}`} className="icon-btn -my-1.5 shrink-0 border border-line">
                  <Phone className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function OrderCard({ order, footer, hero = false }: { order: Order; footer?: React.ReactNode; hero?: boolean }) {
  const pill = orderPill(order);
  return (
    <div className={`panel overflow-hidden ${hero ? 'border-accent/50 ring-1 ring-accent/30' : ''}`}>
      <Link to={`/orders/${order.id}`} className="block p-4 hover:bg-card/60">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            {/* When comes first; the order number is for talking to dispatch, so it sits underneath. */}
            <p className="flex items-center gap-1.5 text-[15px] font-semibold text-ink lg:text-sm">
              <Clock className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              <span className="truncate">{dayLabel(order.scheduled_at || order.created_at)}</span>
            </p>
            <p className="mt-0.5 truncate font-mono text-xs text-muted">{orderNumber(order)}</p>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge tone={pill.tone}>{pill.label}</Badge>
            <ChevronRight className="h-4 w-4 text-muted" />
          </div>
        </div>
        <StopsRail order={order} compact={!hero} />
      </Link>
      {footer && <div className="border-t border-line px-4 py-3">{footer}</div>}
    </div>
  );
}
