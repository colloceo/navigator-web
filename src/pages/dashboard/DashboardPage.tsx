import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Gauge, Inbox, Navigation } from 'lucide-react';
import { OrderMap } from '../../components/maps/OrderMap';
import { OnlineToggle } from '../../components/OnlineToggle';
import { Avatar } from '../../components/ui/Avatar';
import { Badge } from '../../components/ui/Badge';
import { useAuth } from '../../contexts/AuthContext';
import { useDriverLocation, useFastLocation } from '../../contexts/LocationContext';
import { useDriverOrders } from '../../hooks/useDriverOrders';
import { useOrderRoute } from '../../hooks/useOrderRoute';
import { mapsDirectionsUrl, orderNumber, orderStops, placeLine, placeTitle } from '../../utils/format';
import { isCurrentWork, orderPill } from '../../utils/orderGroups';
import { formatDistance, formatDuration } from '../../utils/route';

export function DashboardPage() {
  const { driver } = useAuth();
  const { position } = useDriverLocation();
  const { data } = useDriverOrders({ pollMs: 30000 });

  const current = useMemo(() => data?.active.find(isCurrentWork) ?? null, [data]);
  const waiting = useMemo(() => (data?.active ?? []).filter((o) => o.status === 'created').length, [data]);
  const route = useOrderRoute(current);
  useFastLocation(!!current && !!driver?.online);

  const stops = current ? orderStops(current) : [];
  const destination = stops[route.currentStop] ?? null;
  const directions = mapsDirectionsUrl(destination);
  const speedKmh = position?.speed != null && position.speed >= 0 ? Math.round(position.speed * 3.6) : null;

  return (
    <div className="relative flex h-[calc(100dvh-4.5rem-env(safe-area-inset-bottom))] flex-col lg:h-[100dvh] lg:flex-row lg:gap-6 lg:p-8">
      {/* header floats over the map on phones */}
      <header className="absolute inset-x-0 top-0 z-10 flex items-center gap-3 p-3 pt-[calc(0.75rem+env(safe-area-inset-top))] lg:hidden">
        <Link to="/account" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-line bg-sheet/95 px-3 py-2 shadow-md backdrop-blur">
          <Avatar name={driver?.name} src={driver?.photo_url ?? driver?.avatar_url} online={driver?.online} size="sm" />
          <span className="truncate text-sm font-semibold text-ink">{driver?.name ?? 'Driver'}</span>
        </Link>
        <div className="w-36 shrink-0 rounded-xl shadow-md">
          <OnlineToggle compact />
        </div>
      </header>

      <div className="relative min-h-0 flex-1 overflow-hidden lg:rounded lg:border lg:border-line">
        <OrderMap
          stops={route.stops}
          currentStop={route.currentStop}
          driver={route.driver}
          path={route.path}
          fitKey={`${current?.id ?? 'none'}:${route.currentStop}`}
          heightClass="h-full"
          emptyNote={current ? "No map location for this order's stops yet." : undefined}
        />
        {driver?.online && speedKmh != null && (
          <div className="absolute bottom-4 left-4 z-10 flex items-center gap-1.5 rounded-xl border border-line bg-sheet px-3 py-2 text-sm font-bold text-ink shadow-md lg:bottom-auto lg:top-4">
            <Gauge className="h-4 w-4 text-accent" /> {speedKmh} <span className="text-xs font-medium text-muted">km/h</span>
          </div>
        )}
      </div>

      <aside className="z-10 -mt-4 rounded-t-2xl border-t border-line bg-sheet p-4 shadow-[0_-8px_24px_rgba(0,0,0,0.25)] lg:mt-0 lg:w-96 lg:shrink-0 lg:self-start lg:rounded-2xl lg:border lg:p-5 lg:shadow-none">
        <div className="mb-4 hidden items-center gap-3 lg:flex">
          <h1 className="flex-1 text-2xl font-bold tracking-tight text-ink">Dashboard</h1>
        </div>
        {current && destination ? (
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                Stop {route.currentStop + 1} of {stops.length}
              </p>
              <Badge tone={orderPill(current).tone}>{orderPill(current).label}</Badge>
            </div>
            <p className="mt-1.5 text-lg font-bold leading-snug text-ink">{placeTitle(destination)}</p>
            {placeLine(destination) && <p className="text-sm text-ink2">{placeLine(destination)}</p>}

            <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
              <Stat label="ETA" value={formatDuration(route.etaSeconds)} />
              <Stat label="Left" value={formatDistance(route.distanceRemaining)} />
              <Stat label="Done" value={`${route.progress}%`} />
            </dl>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-card" aria-hidden="true">
              <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${route.progress}%` }} />
            </div>
            <p className="mt-3 font-mono text-xs text-muted">{orderNumber(current)}</p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {directions ? (
                <a href={directions} target="_blank" rel="noreferrer" className="btn-primary">
                  <Navigation className="h-4 w-4" /> Navigate
                </a>
              ) : (
                <span />
              )}
              <Link to={`/orders/${current.id}`} className="btn-quiet">
                Details <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3">
            <Inbox className="mt-0.5 h-6 w-6 shrink-0 text-accent" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">No active job</p>
              <p className="mt-0.5 text-sm text-ink2">
                {waiting > 0
                  ? `${waiting} assigned order${waiting === 1 ? ' is' : 's are'} waiting to be dispatched.`
                  : driver?.online
                    ? "You're online. New jobs will show up here."
                    : 'Go online to start getting jobs.'}
              </p>
              <Link to="/orders" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
                View orders <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        )}
        <div className="mt-4 hidden lg:block">
          <OnlineToggle />
        </div>
      </aside>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-card px-2 py-2.5">
      <dt className="text-[11px] font-medium text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm font-bold text-ink">{value}</dd>
    </div>
  );
}
