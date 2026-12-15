import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Inbox, Loader2, RefreshCw, X } from 'lucide-react';
import { PageHeader } from '../../components/layout/AppShell';
import { OrderCard } from '../../components/OrderCard';
import { OnlineToggle } from '../../components/OnlineToggle';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { useDriverOrders } from '../../hooks/useDriverOrders';
import { useOfferActions } from '../../hooks/useOrderActions';
import type { Driver, Order } from '../../types';
import { isCurrentWork, isFinishedOrder, needsResponse, uniqueOrders } from '../../utils/orderGroups';

export function OrdersPage() {
  const { driver } = useAuth();
  const { data, error, loading, reload, setData } = useDriverOrders({ includeRecent: true });

  const sections = useMemo(() => {
    if (!data) return null;
    const respond = uniqueOrders([...data.active.filter(needsResponse), ...data.nearby]);
    const open = uniqueOrders([...data.active, ...data.today]).filter((o) => !isFinishedOrder(o) && !needsResponse(o));
    const current = open.find(isCurrentWork) ?? null;
    const upcoming = open.filter((o) => o.id !== current?.id);
    const completedToday = data.today.filter((o) => o.status === 'completed');
    const shown = new Set([current?.id, ...respond.map((o) => o.id), ...upcoming.map((o) => o.id), ...completedToday.map((o) => o.id)]);
    const recent = data.recent.filter((o) => !shown.has(o.id));
    return { current, respond, upcoming, completedToday, recent };
  }, [data]);

  const removeFromLists = (id: string) =>
    setData((prev) => (prev ? { ...prev, active: prev.active.filter((o) => o.id !== id), nearby: prev.nearby.filter((o) => o.id !== id) } : prev));

  const hasWork = !!sections && (!!sections.current || sections.respond.length > 0 || sections.upcoming.length > 0);

  return (
    <div>
      <PageHeader
        title="Orders"
        subtitle={driver?.name ? `Hi ${driver.name.split(' ')[0]}` : undefined}
        action={
          <button type="button" onClick={() => reload()} aria-label="Refresh" className="rounded-lg p-2 text-ink2 hover:bg-card hover:text-ink">
            <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        }
      />
      <div className="px-4 lg:hidden">
        <OnlineToggle compact />
      </div>

      <div className="space-y-6 px-4 pt-4 lg:px-8">
        {error && <ErrorNote message={error} onRetry={() => reload()} />}
        {loading && !data ? (
          <LoadingSpinner label="Loading orders…" />
        ) : !sections ? null : (
          <>
            {sections.current && (
              <Section title="Active now">
                <OrderCard order={sections.current} hero />
              </Section>
            )}
            {sections.respond.length > 0 && (
              <Section title="Needs your response" count={sections.respond.length}>
                {sections.respond.map((order) => (
                  <OrderCard key={order.id} order={order} footer={<RespondButtons order={order} onDone={removeFromLists} />} />
                ))}
              </Section>
            )}
            {sections.upcoming.length > 0 && (
              <Section title="Upcoming" count={sections.upcoming.length}>
                {sections.upcoming.map((order) => (
                  <OrderCard key={order.id} order={order} />
                ))}
              </Section>
            )}
            {!hasWork && <NoWork />}
            {sections.completedToday.length > 0 && (
              <Collapsible title="Completed today" count={sections.completedToday.length}>
                {sections.completedToday.map((order) => (
                  <OrderCard key={order.id} order={order} />
                ))}
              </Collapsible>
            )}
            {sections.recent.length > 0 && (
              <Collapsible title="Recent" count={sections.recent.length}>
                {sections.recent.map((order) => (
                  <OrderCard key={order.id} order={order} />
                ))}
              </Collapsible>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted">
        {title}
        {count ? <span className="rounded-full bg-card px-1.5 py-0.5 text-[10px] text-ink2">{count}</span> : null}
      </h2>
      <div className="grid gap-3 lg:grid-cols-2">{children}</div>
    </section>
  );
}

function Collapsible({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mb-2.5 flex w-full items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted">
        {title}
        <span className="rounded-full bg-card px-1.5 py-0.5 text-[10px] text-ink2">{count}</span>
        <ChevronDown className={`ml-auto h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="grid gap-3 lg:grid-cols-2">{children}</div>}
    </section>
  );
}

function NoWork() {
  const { driver, updateDriver } = useAuth();
  const api = useApi();
  const [busy, setBusy] = useState(false);
  const goOnline = async () => {
    if (!driver) return;
    setBusy(true);
    try {
      const next = await api<Driver>(`drivers/${driver.id}/toggle-online`, { method: 'POST', body: { online: true } });
      updateDriver(next?.id ? next : { ...driver, online: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <EmptyState
      icon={<Inbox className="h-6 w-6" />}
      title="No work right now"
      description={driver?.online ? 'New assignments and nearby offers will show up here.' : "You're offline. Go online to get offers for jobs close to you."}
      action={
        !driver?.online ? (
          <button type="button" className="btn-primary" disabled={busy} onClick={goOnline}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Go online
          </button>
        ) : undefined
      }
    />
  );
}

function RespondButtons({ order, onDone }: { order: Order; onDone: (id: string) => void }) {
  const navigate = useNavigate();
  const { accept, decline, busy, error } = useOfferActions(order);
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn-quiet" disabled={!!busy} onClick={async () => (await decline()) && onDone(order.id)}>
          {busy === 'decline' ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />} Decline
        </button>
        <button type="button" className="btn-primary" disabled={!!busy} onClick={async () => (await accept()) && navigate(`/orders/${order.id}`)}>
          {busy === 'accept' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Accept
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-bad">{error}</p>}
    </div>
  );
}
