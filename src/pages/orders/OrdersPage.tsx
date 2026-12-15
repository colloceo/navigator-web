import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { Check, Inbox, Loader2, RefreshCw, X } from 'lucide-react';
import { PageHeader } from '../../components/layout/AppShell';
import { OrderCard } from '../../components/OrderCard';
import { OnlineToggle } from '../../components/OnlineToggle';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { useResource } from '../../hooks/useResource';
import { asList } from '../../services/api';
import type { Order } from '../../types';
import { isFinished } from '../../utils/orderStatus';

type Tab = 'today' | 'active' | 'offers' | 'recent';

const TABS: { key: Tab; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'active', label: 'Active' },
  { key: 'offers', label: 'Offers' },
  { key: 'recent', label: 'Recent' },
];

const EMPTY: Record<Tab, { title: string; text: string }> = {
  today: { title: 'Nothing scheduled today', text: 'Orders dispatch assigns to you for today will show up here.' },
  active: { title: 'No active orders', text: "When you're on a job it stays here until it's done." },
  offers: { title: 'No offers nearby', text: 'Go online to get offers for jobs close to you.' },
  recent: { title: 'No orders yet', text: 'Your last 30 orders will be listed here.' },
};

function uniqueById(orders: Order[]): Order[] {
  const seen = new Set<string>();
  return orders.filter((o) => (seen.has(o.id) ? false : (seen.add(o.id), true)));
}

export function OrdersPage() {
  const { driver } = useAuth();
  const api = useApi();
  const [tab, setTab] = useState<Tab>('today');
  const driverId = driver?.id ?? '';

  const load = useCallback(
    async (signal: AbortSignal): Promise<Order[]> => {
      const get = (query: Record<string, string | number | boolean>) =>
        api<Order[]>('orders', { query: { sort: '-created_at', ...query }, signal }).then((r) => asList<Order>(r));
      switch (tab) {
        case 'today':
          // The API matches `on` against the order's date, so it must be a plain yyyy-MM-dd.
          return get({ driver_assigned: driverId, on: format(new Date(), 'yyyy-MM-dd'), limit: -1 });
        case 'active': {
          const [active, created] = await Promise.all([
            get({ driver_assigned: driverId, active: true, limit: -1 }),
            get({ driver_assigned: driverId, status: 'created', limit: -1 }),
          ]);
          return uniqueById([...active, ...created]).filter((o) => !isFinished(o));
        }
        case 'offers':
          return get({ nearby: driverId, adhoc: 1, unassigned: 1, dispatched: 1, limit: -1 });
        default:
          return get({ driver_assigned: driverId, limit: 30 });
      }
    },
    [api, tab, driverId]
  );

  const { data, error, loading, reload, setData } = useResource(load, [load], { pollMs: tab === 'offers' ? 20000 : 45000, enabled: !!driverId });
  const orders = data ?? [];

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

      <div className="sticky top-0 z-10 bg-bg/95 px-4 pb-3 pt-3 backdrop-blur lg:px-8">
        <div role="tablist" className="grid grid-cols-4 gap-1 rounded-xl bg-card p-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`rounded-lg py-2 text-[13px] font-semibold transition-colors ${tab === t.key ? 'bg-raised text-ink shadow-sm' : 'text-muted hover:text-ink2'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 px-4 lg:px-8">
        {error && <ErrorNote message={error} onRetry={() => reload()} />}
        {loading && !data ? (
          <LoadingSpinner label="Loading orders…" />
        ) : orders.length === 0 && !error ? (
          <EmptyState icon={<Inbox className="h-6 w-6" />} title={EMPTY[tab].title} description={EMPTY[tab].text} />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {orders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                footer={tab === 'offers' ? <OfferActions order={order} onDone={(id) => setData((list) => (list ?? []).filter((o) => o.id !== id))} /> : undefined}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function OfferActions({ order, onDone }: { order: Order; onDone: (id: string) => void }) {
  const { driver } = useAuth();
  const api = useApi();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const act = async (kind: 'accept' | 'decline') => {
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'accept') {
        // Accepting is starting the order with `assign`; a driver who loses the race is told by the server.
        await api(`orders/${order.id}/start`, { method: 'POST', body: { assign: driver?.id } });
        navigate(`/orders/${order.id}`);
        return;
      }
      await api(`orders/${order.id}/decline`, { method: 'POST', body: {} });
      onDone(order.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn-quiet" disabled={!!busy} onClick={() => act('decline')}>
          {busy === 'decline' ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />} Decline
        </button>
        <button type="button" className="btn-primary" disabled={!!busy} onClick={() => act('accept')}>
          {busy === 'accept' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Accept
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-bad">{error}</p>}
    </div>
  );
}
