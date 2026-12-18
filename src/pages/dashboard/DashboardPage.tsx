import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ArrowRight, ChevronDown, ChevronRight, ChevronUp, Gauge, Inbox, Loader2, Mail, MapPinCheck, Navigation, Phone, X } from 'lucide-react';
import { OrderMap } from '../../components/maps/OrderMap';
import { OfferExpiry } from '../../components/OfferExpiry';
import { OnlineToggle } from '../../components/OnlineToggle';
import { QueuedNote } from '../../components/QueuedNote';
import { Avatar } from '../../components/ui/Avatar';
import { Badge } from '../../components/ui/Badge';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { StopsRail } from '../../components/OrderCard';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { ordersProblem, useDriverWork } from '../../contexts/DriverWorkContext';
import { useDriverLocation, useFastLocation } from '../../contexts/LocationContext';
import { useOnline } from '../../hooks/useOnline';
import { useOrderRoute } from '../../hooks/useOrderRoute';
import { greeting, mapsDirectionsUrl, money, orderNumber, orderStops, placeLatLng, placeLine, placeTitle } from '../../utils/format';
import type { Driver, Order } from '../../types';
import { orderPill, type OrderGroups } from '../../utils/orderGroups';
import { formatDistance, formatDuration, haversine } from '../../utils/route';

/** How close counts as "arrived", in metres. */
const ARRIVE_M = 100;
const ARRIVALS_KEY = 'silica_drive_arrivals_seen';

/** Stops already announced this session, so the prompt shows once per stop and never nags. */
function arrivalSeen(key: string): boolean {
  try {
    return (JSON.parse(sessionStorage.getItem(ARRIVALS_KEY) ?? '[]') as string[]).includes(key);
  } catch {
    return false;
  }
}

function markArrivalSeen(key: string) {
  try {
    const seen = (JSON.parse(sessionStorage.getItem(ARRIVALS_KEY) ?? '[]') as string[]).slice(-50);
    sessionStorage.setItem(ARRIVALS_KEY, JSON.stringify([...seen, key]));
  } catch {
    // Private mode: the prompt may show again after a reload, which is harmless.
  }
}

export function DashboardPage() {
  const { driver } = useAuth();
  const { position } = useDriverLocation();
  const { groups, orders, ordersUpdatedAt } = useDriverWork();
  const online = useOnline();
  // No signal or a failed load must never read as "no work": say so above whatever is shown.
  const problem = ordersProblem(orders.error, orders.data ? ordersUpdatedAt : null, online);
  const problemNote = problem ? (
    <div className="mb-3">
      <ErrorNote message={problem} onRetry={() => void orders.reload()} />
    </div>
  ) : null;

  const current = groups?.current ?? null;
  const toRespond = groups?.respond ?? [];
  const customer = current?.customer ?? null;
  const route = useOrderRoute(current);
  useFastLocation(!!current && !!driver?.online);

  const stops = current ? orderStops(current) : [];
  const destination = stops[route.currentStop] ?? null;
  const directions = mapsDirectionsUrl(destination);
  const speedKmh = position?.speed != null && position.speed >= 0 ? Math.round(position.speed * 3.6) : null;

  // Phones: the panel under the map collapses to one line so the map can take the screen.
  const [collapsed, setCollapsed] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'job' | 'stops' | 'customer' | 'today'>('job');

  // Arrival: within ARRIVE_M of the current stop, open the drawer on the job once per stop.
  const target = placeLatLng(destination);
  const near = !!(current && position && target && haversine(position, target) <= ARRIVE_M);
  const arrivalKey = current && destination ? `${current.id}:${destination.id ?? route.currentStop}` : null;
  const [arrived, setArrived] = useState<string | null>(null);
  useEffect(() => {
    if (!near || !arrivalKey || arrivalSeen(arrivalKey)) return;
    markArrivalSeen(arrivalKey);
    setArrived(arrivalKey);
    setCollapsed(false);
    setDrawerTab('job');
    navigator.vibrate?.(120);
  }, [near, arrivalKey]);
  const [dragOffset, setDragOffset] = useState(0);
  const dragging = useRef(false);
  const touchY = useRef<number | null>(null);
  // The whole drawer can be dragged on phones, not only the handle. A swipe that starts inside a list
  // that scrolls on its own (stops, today) scrolls that list instead.
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => {
      const list = (e.target as HTMLElement).closest<HTMLElement>('[data-drawer-scroll]');
      if (list && list.scrollHeight > list.clientHeight + 1) {
        touchY.current = null;
        return;
      }
      touchY.current = e.touches[0].clientY;
      dragging.current = true;
    },
    onTouchMove: (e: React.TouchEvent) => {
      if (touchY.current == null) return;
      const dy = e.touches[0].clientY - touchY.current;
      // A tap moves a few pixels; only follow the finger once it is clearly a drag.
      if (Math.abs(dy) < 8) return;
      // Allow smooth finger tracking in the valid direction with slight resistance.
      const clamped = collapsed ? Math.min(0, Math.max(-140, dy)) : Math.max(0, Math.min(180, dy));
      setDragOffset(clamped);
    },
    onTouchEnd: (e: React.TouchEvent) => {
      dragging.current = false;
      if (touchY.current == null) return;
      const dy = e.changedTouches[0].clientY - touchY.current;
      touchY.current = null;
      setDragOffset(0);
      if (dy > 36) setCollapsed(true);
      else if (dy < -36) setCollapsed(false);
    },
    onTouchCancel: () => {
      dragging.current = false;
      touchY.current = null;
      setDragOffset(0);
    },
  };
  const isDesktop = useIsDesktop();
  // The floating card (380px + 16px inset) covers the map's right side on desktop.
  const coveredRight = isDesktop ? (collapsed ? 0 : 396) : 0;
  const summary = !online && problem ? 'No signal. Showing your last orders.' : current && destination ? `Stop ${route.currentStop + 1} of ${stops.length} · ${placeTitle(destination)}` : 'No active job';

  return (
    <div className="relative flex h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] flex-col bg-[#E8EAED] dark:bg-[#0B1220] lg:h-[100dvh]">
      {/* header floats over the map on phones */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 p-3 pt-[calc(0.75rem+env(safe-area-inset-top))] lg:hidden">
        <Link
          to="/account"
          className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-full border border-line bg-sheet/95 py-1 pl-1 pr-3 shadow-md backdrop-blur"
        >
          <Avatar name={driver?.name} src={driver?.photo_url ?? driver?.avatar_url} online={driver?.online} size="xs" />
          <span className="truncate text-xs font-semibold text-ink">{greeting(driver?.name)}</span>
        </Link>
        <div className="pointer-events-auto shrink-0 rounded-full bg-sheet/95 shadow-md backdrop-blur">
          <OnlineToggle compact />
        </div>
      </header>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <OrderMap
          stops={route.stops}
          currentStop={route.currentStop}
          driver={route.driver}
          driverIcon={driver?.vehicle_avatar ?? (typeof driver?.vehicle === 'object' ? driver?.vehicle?.avatar_url : null)}
          driverHeading={position?.heading ?? driver?.heading ?? 0}
          path={route.path}
          fitKey={`${current?.id ?? 'none'}:${route.currentStop}`}
          heightClass="h-full"
          coveredRight={coveredRight}
          emptyNote={current ? "No map location for this order's stops yet." : undefined}
          />
        {driver?.online && speedKmh != null && (
          <div className="absolute bottom-4 left-4 z-10 flex items-center gap-1.5 rounded-xl border border-line bg-sheet px-3 py-2 text-sm font-bold text-ink shadow-md lg:bottom-auto lg:top-4">
            <Gauge className="h-4 w-4 text-accent" aria-hidden="true" /> {speedKmh} <span className="text-xs font-medium text-muted">km/h</span>
          </div>
        )}
      </div>

      {/* Phones: a sheet under the map, never over it (Google's logo and terms must stay visible); the
          container's map-coloured background fills its rounded corners. Desktop: a card floating top-right. */}
      <aside
        {...(isDesktop ? {} : swipe)}
        style={dragOffset ? { transform: `translateY(${dragOffset}px)` } : undefined}
        className={`z-10 rounded-t-2xl border-t border-line bg-sheet px-4 pb-4 pt-1 shadow-[0_-8px_24px_rgba(0,0,0,0.25)] lg:absolute lg:right-4 lg:top-4 lg:mt-0 lg:max-h-[calc(100dvh-11rem)] lg:w-[380px] lg:overflow-y-auto lg:rounded-2xl lg:border lg:p-0 lg:shadow-2xl ${
          dragOffset ? '' : 'transition-transform duration-200 ease-out motion-reduce:transition-none'
        }`}
      >
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Show job details' : 'Hide job details'}
          className="flex w-full touch-none flex-col items-center pb-2 pt-1.5 lg:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-muted/50" aria-hidden="true" />
          {collapsed && (
            <span className="mt-2.5 flex w-full items-center gap-2 text-left text-sm font-semibold text-ink">
              <span className="min-w-0 flex-1 truncate">{summary}</span>
              <ChevronUp className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            </span>
          )}
        </button>
        <div className={`hidden items-start justify-between gap-3 px-5 py-4 lg:flex ${collapsed ? '' : 'border-b border-line'}`}>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">{format(new Date(), 'EEEE, d MMMM')}</p>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight text-ink">Dashboard</h1>
            {collapsed && <p className="mt-1 truncate text-sm text-ink2">{summary}</p>}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Show job details' : 'Hide job details'}
            className="icon-btn -mr-2"
          >
            {collapsed ? <ChevronDown className="h-5 w-5" aria-hidden="true" /> : <ChevronUp className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
        <div
          className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none lg:block ${
            collapsed ? 'grid-rows-[0fr] lg:hidden' : 'grid-rows-[1fr]'
          }`}
        >
        <div className="min-h-0 overflow-hidden lg:p-5">
        {problemNote}
        {current && destination ? (
          <div>
            <div className="mb-3 grid grid-cols-4 gap-1 rounded-xl bg-card p-1 lg:hidden" role="group" aria-label="Job drawer sections">
              {(
                [
                  ['job', 'Job'],
                  ['stops', `Stops (${stops.length})`],
                  ['customer', 'Customer'],
                  // New offers wait here while a job is under way.
                  ['today', toRespond.length > 0 ? `Today (${toRespond.length})` : 'Today'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={drawerTab === key}
                  onClick={() => setDrawerTab(key)}
                  className={`min-h-[44px] rounded-lg px-1 text-xs font-semibold transition-colors motion-reduce:transition-none ${
                    drawerTab === key ? 'bg-sheet text-ink shadow-sm' : 'text-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className={drawerTab === 'job' ? 'block' : 'hidden lg:block'}>
              <QueuedNote className="mb-3" />
              {arrived === arrivalKey && arrivalKey && (
                <div role="status" className="mb-3 rounded-xl border border-accent/40 bg-accent/10 p-3">
                  <div className="flex items-start gap-2">
                    <MapPinCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                    <p className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-ink">You've arrived at {placeTitle(destination)}</p>
                    <button type="button" onClick={() => setArrived(null)} aria-label="Dismiss" className="icon-btn -m-2 shrink-0">
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <Link to={`/orders/${current.id}`} className="btn-primary mt-3 w-full">
                    Next step <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-ink2">
                  Stop {route.currentStop + 1} of {stops.length}
                </p>
                <Badge tone={orderPill(current).tone}>{orderPill(current).label}</Badge>
              </div>
              <p className="mt-1.5 text-lg font-bold leading-snug text-ink">{placeTitle(destination)}</p>
              {placeLine(destination) && <p className="text-sm text-ink2">{placeLine(destination)}</p>}

              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                <Stat label="Arrive in" value={formatDuration(route.etaSeconds)} />
                <Stat label="Next stop" value={formatDistance(route.nextStopDistance)} />
                <Stat label="Stops left" value={String(Math.max(0, stops.length - route.currentStop))} />
              </dl>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-card" aria-hidden="true">
                <div className="h-full rounded-full bg-accent transition-all motion-reduce:transition-none" style={{ width: `${Math.round((route.currentStop / Math.max(stops.length, 1)) * 100)}%` }} />
              </div>
              <p className="mt-2 text-sm text-ink2">
                {route.distanceRemaining != null ? `Whole route: ${formatDistance(route.distanceRemaining)} left` : `Stop ${route.currentStop + 1} of ${stops.length}`}
              </p>
              <p className="mt-1 font-mono text-xs text-muted">{orderNumber(current)}</p>

              <div className="mt-4 grid grid-cols-2 gap-2">
                {directions ? (
                  <a href={directions} target="_blank" rel="noreferrer" className="btn-primary">
                    <Navigation className="h-4 w-4" aria-hidden="true" /> Navigate
                  </a>
                ) : (
                  <span />
                )}
                <Link to={`/orders/${current.id}`} className="btn-quiet">
                  Details <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {drawerTab === 'stops' && (
              <div data-drawer-scroll className="max-h-56 overflow-y-auto lg:hidden">
                <StopsRail order={current} current={route.currentStop} callable />
              </div>
            )}

            {drawerTab === 'customer' && (
              <div className="py-2 lg:hidden">
                {customer?.name ? (
                  <div className="flex items-center gap-3">
                    <Avatar name={customer.name} src={customer.photo_url} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{customer.name}</p>
                      {customer.phone && <p className="truncate text-xs text-muted">{customer.phone}</p>}
                    </div>
                    {customer.phone && (
                      <a href={`tel:${customer.phone}`} aria-label="Call customer" className="btn-quiet px-3 py-2">
                        <Phone className="h-4 w-4" aria-hidden="true" />
                      </a>
                    )}
                    {customer.email && (
                      <a href={`mailto:${customer.email}`} aria-label="Email customer" className="btn-quiet px-3 py-2">
                        <Mail className="h-4 w-4" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted">No customer contact on this order.</p>
                )}
              </div>
            )}

            {drawerTab === 'today' && (
              <div data-drawer-scroll className="max-h-[40dvh] overflow-y-auto overflow-x-hidden lg:hidden">
                <TodaySections groups={groups} driver={driver} flush />
              </div>
            )}
          </div>
        ) : (
          <div>
            <NoJob groups={groups} driver={driver} failed={!!orders.error && !orders.data} />
            {/* Phones: what is waiting, right under the note (desktop shows it below the panel). */}
            <div data-drawer-scroll className="mt-1 max-h-[45dvh] overflow-y-auto overflow-x-hidden lg:hidden">
              <TodaySections groups={groups} driver={driver} flush />
            </div>
          </div>
        )}
        </div>
        </div>

        {/* Desktop: fill the panel with what a driver needs next */}
        <div className={collapsed ? 'hidden' : 'hidden lg:block'}>
          {current && (
            <PanelSection title="Route">
              <StopsRail order={current} current={route.currentStop} callable />
            </PanelSection>
          )}

          {current && customer?.name && (
            <PanelSection title="Customer">
              <div className="flex items-center gap-3">
                <Avatar name={customer.name} src={customer.photo_url} size="sm" />
                <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{customer.name}</p>
                {customer.phone && (
                  <a href={`tel:${customer.phone}`} aria-label="Call customer" className="btn-quiet px-3 py-2">
                    <Phone className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
                {customer.email && (
                  <a href={`mailto:${customer.email}`} aria-label="Email customer" className="btn-quiet px-3 py-2">
                    <Mail className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
              </div>
            </PanelSection>
          )}

          <TodaySections groups={groups} driver={driver} />
        </div>
      </aside>
    </div>
  );
}

/** Says why there is no job on screen and who acts next. */
function NoJob({ groups, driver, failed }: { groups: OrderGroups | null; driver: Driver | null; failed: boolean }) {
  const respond = groups?.respond.length ?? 0;
  const awaiting = groups?.awaitingDispatch.length ?? 0;
  const upcoming = groups?.upcoming.length ?? 0;
  // The load failed before anything arrived: the note above says why; don't claim there is no work.
  if (failed) return null;
  const [title, note] = !groups
    ? ['Checking for work', 'Loading your orders.']
    : respond > 0
      ? [
          respond === 1 ? '1 offer needs your answer' : `${respond} offers need your answer`,
          'Open one to see the stops, then accept or decline.',
        ]
      : awaiting > 0
        ? [
            'Waiting for dispatch',
            `${awaiting === 1 ? '1 order you accepted is' : `${awaiting} orders you accepted are`} waiting for dispatch to send ${awaiting === 1 ? 'it' : 'them'} out.`,
          ]
        : upcoming > 0
          ? ['Next job ready', 'Open it from Up next to start.']
          : driver?.online
            ? ['No job right now', "You're online. New offers appear here and on the Orders tab."]
            : ["You're offline", 'Go online to start getting offers for jobs near you.'];
  return (
    <div className="flex items-start gap-3">
      <Inbox className="mt-0.5 h-6 w-6 shrink-0 text-accent" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink">{title}</p>
        <p className="mt-0.5 text-sm text-ink2">{note}</p>
        {groups && !driver?.online && <GoOnlineButton />}
      </div>
    </div>
  );
}

/** The same switch as the header pill, as a full button where the dashboard says "you're offline". */
function GoOnlineButton() {
  const api = useApi();
  const { driver, updateDriver } = useAuth();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const goOnline = async () => {
    if (!driver) return;
    setBusy(true);
    setFailed(null);
    try {
      const next = await api<Driver>(`drivers/${driver.id}/toggle-online`, { method: 'POST', body: { online: true } });
      updateDriver(next?.id ? next : { ...driver, online: true });
    } catch (err) {
      setFailed(`Couldn't go online. ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-3 space-y-2">
      <button type="button" className="btn-primary" disabled={busy} onClick={goOnline}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} Go online
      </button>
      {failed && <ErrorNote message={failed} onRetry={goOnline} />}
    </div>
  );
}

/**
 * Today's numbers, offers waiting for an answer and the work after this one. The desktop panel and
 * the phone drawer show the same sections; `flush` drops the panel's side padding inside the drawer.
 */
function TodaySections({ groups, driver, flush = false }: { groups: OrderGroups | null; driver: Driver | null; flush?: boolean }) {
  if (!groups) return null;
  const { current, respond, upcoming, completedToday } = groups;
  const active = upcoming.length + (current ? 1 : 0);
  const earned = driver?.today_earnings != null && driver.today_earnings !== '' ? money(driver.today_earnings, driver.currency) : 'Not yet';
  return (
    <>
      <PanelSection title="Today" flush={flush}>
        <dl className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Active" value={String(active)} />
          <Stat label="Completed" value={String(completedToday.length)} />
          <Stat label="Earned" value={earned} />
        </dl>
      </PanelSection>

      {respond.length > 0 && (
        <PanelSection title="Needs your response" count={respond.length} flush={flush}>
          <OrderRows orders={respond} />
        </PanelSection>
      )}

      {upcoming.length > 0 && (
        <PanelSection title="Up next" count={upcoming.length} flush={flush}>
          <OrderRows orders={upcoming.slice(0, 5)} />
          <Link to="/orders" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
            All orders <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </PanelSection>
      )}
    </>
  );
}

function PanelSection({ title, count, flush = false, children }: { title: string; count?: number; flush?: boolean; children: ReactNode }) {
  return (
    <section className={`border-t border-line ${flush ? 'py-3' : 'px-5 py-4'}`}>
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink2">
        {title}
        {count != null && <span className="rounded-full bg-card px-2 text-xs leading-5 text-ink2">{count}</span>}
      </h2>
      {children}
    </section>
  );
}

function OrderRows({ orders }: { orders: Order[] }) {
  return (
    <ul className="-mx-2">
      {orders.map((o) => {
        const stops = orderStops(o);
        const last = stops[stops.length - 1];
        const pill = orderPill(o);
        return (
          <li key={o.id}>
            <Link to={`/orders/${o.id}`} className="flex items-center gap-3 rounded px-2 py-2.5 hover:bg-card">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-ink lg:text-sm">{last ? `To ${placeTitle(last)}` : 'No stops yet'}</p>
                <p className="font-mono text-xs text-muted">{orderNumber(o)}</p>
                <OfferExpiry order={o} className="mt-0.5" />
              </div>
              <Badge tone={pill.tone}>{pill.label}</Badge>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-card px-2 py-2.5">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      {/* Read at a glance while driving: the numbers are the biggest text in the drawer. */}
      {/* Long values (money) step down one size so they stay on one line in a third of a phone. */}
      <dd className={`mt-0.5 whitespace-nowrap font-bold leading-tight tabular-nums text-ink ${value.length > 8 ? 'text-[15px] lg:text-sm' : 'text-[17px] lg:text-base'}`}>{value}</dd>
    </div>
  );
}
