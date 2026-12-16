import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Inbox, Loader2, RefreshCw, X } from 'lucide-react';
import { PageHeader } from '../../components/layout/AppShell';
import { OfferExpiry, useOfferExpired } from '../../components/OfferExpiry';
import { OrderCard } from '../../components/OrderCard';
import { QueuedNote } from '../../components/QueuedNote';
import { useStatusQueue } from '../../services/statusQueue';
import { OnlineToggle } from '../../components/OnlineToggle';
import { EmptyState } from '../../components/ui/EmptyState';
import { ConfirmSheet } from '../../components/ui/ConfirmSheet';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useToast } from '../../components/ui/Toast';
import { orderStops, placeTitle } from '../../utils/format';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { ordersProblem, useDriverWork } from '../../contexts/DriverWorkContext';
import { useOnline } from '../../hooks/useOnline';
import { useOfferActions } from '../../hooks/useOrderActions';
import type { Driver, Order } from '../../types';

export function OrdersPage() {
  const { driver } = useAuth();
  const { orders, groups: sections, ordersUpdatedAt } = useDriverWork();
  const { data, error, loading, reload, setData } = orders;
  const online = useOnline();
  const problem = ordersProblem(error, data ? ordersUpdatedAt : null, online);

  const removeFromLists = (id: string) =>
    setData((prev) => (prev ? { ...prev, active: prev.active.filter((o) => o.id !== id), nearby: prev.nearby.filter((o) => o.id !== id) } : prev));

  const hasWork = !!sections && (!!sections.current || sections.respond.length > 0 || sections.upcoming.length > 0);

  return (
    <div>
      <PageHeader
        title="Orders"
        subtitle={driver?.name ? `Hi ${driver.name.split(' ')[0]}` : undefined}
        action={
          <button type="button" onClick={() => reload()} aria-label="Refresh orders" className="icon-btn">
            <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
          </button>
        }
      />
      <div className="px-4 lg:hidden">
        <OnlineToggle compact />
      </div>

      <div className="space-y-6 px-4 pt-4 lg:px-8">
        {problem && <ErrorNote message={problem} onRetry={() => reload()} />}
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
      <h2 className="mb-2.5 flex items-center gap-2 text-sm font-bold text-ink2">
        {title}
        {count ? <span className="rounded-full bg-card px-2 text-xs leading-5 text-ink2">{count}</span> : null}
      </h2>
      <div className="grid gap-3 lg:grid-cols-2">{children}</div>
    </section>
  );
}

function Collapsible({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mb-1 flex min-h-[44px] w-full items-center gap-2 text-sm font-bold text-ink2">
        {title}
        <span className="rounded-full bg-card px-2 text-xs leading-5 text-ink2">{count}</span>
        <ChevronDown className={`ml-auto h-4 w-4 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && <div className="grid gap-3 lg:grid-cols-2">{children}</div>}
    </section>
  );
}

function NoWork() {
  const { driver, updateDriver } = useAuth();
  const api = useApi();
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
    <EmptyState
      icon={<Inbox className="h-6 w-6" />}
      title="No work right now"
      description={driver?.online ? 'New assignments and nearby offers will show up here.' : "You're offline. Go online to get offers for jobs close to you."}
      action={
        !driver?.online ? (
          <div className="space-y-3">
            <button type="button" className="btn-primary" disabled={busy} onClick={goOnline}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} Go online
            </button>
            {failed && <ErrorNote message={failed} onRetry={goOnline} />}
          </div>
        ) : undefined
      }
    />
  );
}

function RespondButtons({ order, onDone }: { order: Order; onDone: (id: string) => void }) {
  const navigate = useNavigate();
  const { accept, decline, busy, error } = useOfferActions(order);
  const expired = useOfferExpired(order);
  const toast = useToast();
  const pickup = orderStops(order)[0];
  const queued = useStatusQueue(order.id);
  const [confirmDecline, setConfirmDecline] = useState(false);
  const waiting = queued.items.length > 0;

  // An expired offer can't be taken: say so plainly and let the driver clear it away.
  if (expired) {
    return (
      <div className="flex items-center justify-between gap-3">
        <OfferExpiry order={order} />
        <button type="button" className="btn-quiet" onClick={() => onDone(order.id)}>
          Remove
        </button>
      </div>
    );
  }

  return (
    <div>
      <OfferExpiry order={order} className="mb-2" />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn-quiet" disabled={!!busy || waiting} onClick={() => setConfirmDecline(true)}>
          {busy === 'decline' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <X className="h-4 w-4" aria-hidden="true" />} Decline
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={!!busy || waiting}
          onClick={async () => {
            const res = await accept();
            if (!res) return;
            // Saved with no signal: stay here; the note below says it will send.
            if (res === 'queued') return;
            toast.show(pickup ? `Accepted. Head to pickup: ${placeTitle(pickup)}` : 'Accepted.');
            navigate(`/orders/${order.id}`);
          }}
        >
          {busy === 'accept' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />} Accept
        </button>
      </div>
      <QueuedNote orderId={order.id} className="mt-2" />
      {error && (
        <div className="mt-2">
          <ErrorNote message={error} />
        </div>
      )}
      <ConfirmSheet
        open={confirmDecline}
        title="Decline this offer?"
        body="It goes to another driver, and you can't take it back."
        confirmLabel="Decline offer"
        tone="danger"
        busy={busy === 'decline'}
        onCancel={() => setConfirmDecline(false)}
        onConfirm={async () => {
          const res = await decline();
          setConfirmDecline(false);
          if (!res) return;
          // Saved with no signal: keep the card so the saved note shows; it leaves once sent.
          if (res === 'queued') return;
          toast.show('Offer declined.');
          onDone(order.id);
        }}
      />
    </div>
  );
}
