import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Banknote, ChevronRight, Loader2, MessageSquareText, Navigation, Package, Phone, Play, RefreshCw, StickyNote } from 'lucide-react';
import { OrderMap } from '../../components/maps/OrderMap';
import { StopsRail } from '../../components/OrderCard';
import { ProofCapture } from '../../components/ProofCapture';
import { Avatar } from '../../components/ui/Avatar';
import { Badge } from '../../components/ui/Badge';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Sheet } from '../../components/ui/Sheet';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { useResource } from '../../hooks/useResource';
import { asList } from '../../services/api';
import type { Activity, Order, Place } from '../../types';
import { dayLabel, mapsDirectionsUrl, money, orderNumber, orderStops, placeLatLng, placeLine, placeTitle } from '../../utils/format';
import { isFinished, isOffer, statusLabel, statusTone } from '../../utils/orderStatus';

// Statuses dispatch or the store sets; a driver mid-job should not be offered them (same list as the phone app).
const STORE_ONLY = ['canceled', 'order_canceled', 'preparing', 'accepted', 'created', 'dispatched', 'pickup_ready'];

type Step =
  | { kind: 'closed' }
  | { kind: 'choose'; activities: Activity[] }
  | { kind: 'proof'; activity: Activity }
  | { kind: 'confirm-undispatched'; action: 'start' | 'advance' };

function currentStop(order: Order): Place | null {
  const stops = orderStops(order);
  const currentId = order.payload?.current_waypoint;
  const byId = currentId ? stops.find((s) => s.id === currentId) : null;
  if (byId) return byId;
  const started = !!order.started || !['created', 'dispatched'].includes(order.status);
  return (started ? order.payload?.dropoff : order.payload?.pickup) ?? stops[0] ?? null;
}

export function OrderDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const api = useApi();
  const { driver, reloadDriver } = useAuth();

  const load = useCallback((signal: AbortSignal) => api<Order>(`orders/${id}`, { signal }), [api, id]);
  const { data: order, error, loading, reload, setData } = useResource(load, [load], { pollMs: 30000 });

  const [step, setStep] = useState<Step>({ kind: 'closed' });
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const stops = useMemo(() => (order ? orderStops(order).map(placeLatLng).filter(Boolean) as { lat: number; lng: number }[] : []), [order]);
  const driverPos = useMemo(() => {
    const c = driver?.location?.coordinates;
    return Array.isArray(c) && (c[0] || c[1]) ? { lat: Number(c[1]), lng: Number(c[0]) } : null;
  }, [driver?.location]);

  const run = async <T,>(label: string, fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(label);
    setActionError(null);
    try {
      return await fn();
    } catch (err) {
      setActionError((err as Error).message);
      return undefined;
    } finally {
      setBusy(null);
    }
  };

  const applyOrder = (next?: Order | null) => {
    if (next?.id) setData(next);
    else void reload(true);
  };

  const nextActivities = async (o: Order): Promise<Activity[]> => {
    const destination = currentStop(o);
    const raw = await api(`orders/${o.id}/next-activity`, { query: { waypoint: destination?.id } });
    const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && 'code' in raw ? [raw] : asList<Activity>(raw);
    return list.filter((a: Activity) => a && typeof a.code === 'string');
  };

  const sendActivity = async (activity: Activity, proofId?: string) => {
    const updated = await run(activity.code, () =>
      api<Order>(`orders/${id}/update-activity`, { method: 'POST', body: { activity, ...(proofId ? { proof: proofId } : {}) } })
    );
    if (updated === undefined) return;
    applyOrder(updated);
    setStep({ kind: 'closed' });
    setNotice(`Status updated: ${activity._resolved_status ?? activity.status ?? activity.code}`);
    reloadDriver().catch(() => undefined);
  };

  const chooseActivity = (activity: Activity) => {
    if (activity.require_pod) setStep({ kind: 'proof', activity });
    else void sendActivity(activity);
  };

  const startOrder = async (skipDispatch = false) => {
    setBusy('start');
    setActionError(null);
    try {
      const started = await api<Order>(`orders/${id}/start`, { method: 'POST', body: skipDispatch ? { skipDispatch: true } : {} });
      applyOrder(started);
      setStep({ kind: 'closed' });
      // As in the app: if the first step needs no input, take it straight away.
      const next = await nextActivities(started?.id ? started : (order as Order)).catch(() => []);
      const only = next.length === 1 ? next[0] : null;
      if (only && only.code !== 'dispatched' && !only.require_pod) {
        applyOrder(await api<Order>(`orders/${id}/update-activity`, { method: 'POST', body: { activity: only } }));
      }
      setNotice('Order started.');
    } catch (err) {
      const message = (err as Error).message ?? '';
      if (message.startsWith('Order has not been dispatched')) setStep({ kind: 'confirm-undispatched', action: 'start' });
      else setActionError(message);
    } finally {
      setBusy(null);
    }
  };

  const openStatusUpdate = async () => {
    if (!order) return;
    const list = await run('next', () => nextActivities(order));
    if (!list) return;
    if (list.some((a) => a.code === 'dispatched')) {
      setStep({ kind: 'confirm-undispatched', action: 'advance' });
      return;
    }
    const steps = order.status !== 'created' ? list.filter((a) => !STORE_ONLY.includes(a.code)) : list;
    if (!steps.length) {
      setNotice("No status updates right now. Contact dispatch if something's wrong.");
      return;
    }
    setStep({ kind: 'choose', activities: steps });
  };

  const advanceUndispatched = async () => {
    const updated = await run('advance', () => api<Order>(`orders/${id}/update-activity`, { method: 'POST', body: { skipDispatch: true } }));
    if (updated !== undefined) {
      applyOrder(updated);
      setStep({ kind: 'closed' });
    }
  };

  const accept = async () => {
    const started = await run('accept', () => api<Order>(`orders/${id}/start`, { method: 'POST', body: { assign: driver?.id } }));
    if (started !== undefined) {
      applyOrder(started);
      setNotice('Order accepted.');
    }
  };

  const decline = async () => {
    const ok = await run('decline', () => api(`orders/${id}/decline`, { method: 'POST', body: {} }));
    if (ok !== undefined) navigate('/orders', { replace: true });
  };

  if (loading && !order) return <LoadingSpinner label="Loading order…" className="min-h-[60dvh]" />;
  if (!order) {
    return (
      <div className="space-y-4 p-4">
        <BackLink />
        <ErrorNote message={error ?? 'Order not found.'} onRetry={() => reload()} />
      </div>
    );
  }

  const offer = isOffer(order, driver?.id);
  const finished = isFinished(order);
  const notStarted = !order.started && ['created', 'dispatched'].includes(order.status);
  const destination = currentStop(order);
  const directions = mapsDirectionsUrl(destination);
  const customer = order.customer;
  const entities = order.payload?.entities ?? [];
  const cod = order.payload?.cod_amount ? money(order.payload.cod_amount, order.payload.cod_currency) : '';

  return (
    <div className="flex min-h-[100dvh] flex-col lg:min-h-0">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-sheet/95 px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] backdrop-blur lg:static lg:mt-6 lg:rounded-t-xl lg:border lg:px-3">
        <BackLink />
        <div className="min-w-0 flex-1">
          <p className="truncate font-mono text-sm font-semibold text-ink">{orderNumber(order)}</p>
          <p className="text-xs text-muted">{dayLabel(order.scheduled_at || order.created_at)}</p>
        </div>
        <Badge tone={statusTone(order.status)}>{statusLabel(order.status)}</Badge>
        <button type="button" onClick={() => reload()} aria-label="Refresh" className="rounded-lg p-2 text-ink2 hover:text-ink">
          <RefreshCw className={`h-[18px] w-[18px] ${loading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      <OrderMap stops={stops} driver={driverPos} heightClass="h-[34dvh] min-h-[220px] lg:h-80" />

      <div className="flex-1 space-y-3 p-4 pb-32 lg:px-0">
        {notice && (
          <div role="status" className="flex items-center justify-between gap-3 rounded-lg border border-ok/30 bg-ok/10 px-3.5 py-2.5 text-sm text-ok">
            {notice}
            <button type="button" className="text-xs font-semibold" onClick={() => setNotice(null)}>
              OK
            </button>
          </div>
        )}
        {actionError && <ErrorNote message={actionError} />}

        {!finished && destination && (
          <section className="panel p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{notStarted || offer ? 'Pick up at' : 'Heading to'}</p>
            <p className="mt-1 text-lg font-bold leading-snug text-ink">{placeTitle(destination)}</p>
            {placeLine(destination) && <p className="text-sm text-ink2">{placeLine(destination)}</p>}
            <div className="mt-3 flex gap-2">
              {directions && (
                <a href={directions} target="_blank" rel="noreferrer" className="btn-quiet flex-1">
                  <Navigation className="h-4 w-4" /> Directions
                </a>
              )}
              {destination.phone && (
                <a href={`tel:${destination.phone}`} className="btn-quiet flex-1">
                  <Phone className="h-4 w-4" /> Call
                </a>
              )}
            </div>
          </section>
        )}

        <section className="panel p-4">
          <h2 className="mb-3 text-sm font-bold text-ink">Route</h2>
          <StopsRail order={order} />
        </section>

        {customer?.name && (
          <section className="panel flex items-center gap-3 p-4">
            <Avatar name={customer.name} src={customer.photo_url} />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">Customer</p>
              <p className="truncate text-sm font-semibold text-ink">{customer.name}</p>
            </div>
            {customer.phone && (
              <a href={`tel:${customer.phone}`} aria-label={`Call ${customer.name}`} className="rounded-lg border border-line p-2.5 text-ink2 hover:text-ink">
                <Phone className="h-4 w-4" />
              </a>
            )}
            <Link to="/chat" aria-label="Open chat" className="rounded-lg border border-line p-2.5 text-ink2 hover:text-ink">
              <MessageSquareText className="h-4 w-4" />
            </Link>
          </section>
        )}

        {(cod || entities.length > 0 || order.notes) && (
          <section className="panel divide-y divide-line">
            {cod && (
              <div className="flex items-center gap-3 p-4">
                <Banknote className="h-5 w-5 text-warn" />
                <div className="flex-1">
                  <p className="text-xs text-muted">Collect on delivery</p>
                  <p className="text-sm font-bold text-ink">{cod}</p>
                </div>
              </div>
            )}
            {entities.length > 0 && (
              <div className="p-4">
                <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
                  <Package className="h-3.5 w-3.5" /> {entities.length} item{entities.length === 1 ? '' : 's'}
                </p>
                <ul className="space-y-1.5">
                  {entities.map((e, i) => (
                    <li key={e.id ?? i} className="text-sm text-ink">
                      {e.name || 'Item'}
                      {e.description && <span className="text-ink2"> · {e.description}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {order.notes && (
              <div className="flex gap-3 p-4">
                <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                <p className="whitespace-pre-line text-sm text-ink">{order.notes}</p>
              </div>
            )}
          </section>
        )}
      </div>

      {!finished && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-sheet/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur lg:sticky lg:rounded-b-xl lg:border">
          {offer ? (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn-quiet py-3" disabled={!!busy} onClick={decline}>
                {busy === 'decline' && <Loader2 className="h-4 w-4 animate-spin" />} Decline
              </button>
              <button type="button" className="btn-primary py-3" disabled={!!busy} onClick={accept}>
                {busy === 'accept' && <Loader2 className="h-4 w-4 animate-spin" />} Accept job
              </button>
            </div>
          ) : notStarted ? (
            <button type="button" className="btn-primary w-full py-3.5 text-[15px]" disabled={!!busy} onClick={() => startOrder()}>
              {busy === 'start' ? <Loader2 className="h-5 w-5 animate-spin" /> : <Play className="h-5 w-5" />} Start order
            </button>
          ) : (
            <button type="button" className="btn-primary w-full py-3.5 text-[15px]" disabled={!!busy} onClick={openStatusUpdate}>
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null} Update status
            </button>
          )}
        </div>
      )}

      <Sheet open={step.kind === 'choose'} title="Update status" onClose={() => setStep({ kind: 'closed' })}>
        {step.kind === 'choose' && (
          <ul className="space-y-2">
            {step.activities.map((a) => (
              <li key={a.code}>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => chooseActivity(a)}
                  className="flex w-full items-center gap-3 rounded-xl border border-line bg-raised p-4 text-left hover:border-accent"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{a._resolved_status ?? a.status ?? a.code}</p>
                    {(a._resolved_details ?? a.details) && <p className="mt-0.5 text-sm text-ink2">{a._resolved_details ?? a.details}</p>}
                    {a.require_pod && <p className="mt-1 text-xs font-semibold text-accent">Needs proof of delivery</p>}
                  </div>
                  {busy === a.code ? <Loader2 className="h-5 w-5 animate-spin text-accent" /> : <ChevronRight className="h-5 w-5 text-muted" />}
                </button>
              </li>
            ))}
          </ul>
        )}
        {actionError && step.kind === 'choose' && (
          <div className="mt-3">
            <ErrorNote message={actionError} />
          </div>
        )}
      </Sheet>

      <Sheet open={step.kind === 'proof'} title="Proof of delivery" onClose={() => setStep({ kind: 'closed' })}>
        {step.kind === 'proof' && (
          <>
            <ProofCapture orderId={order.id} activity={step.activity} onCaptured={(proofId) => sendActivity(step.activity, proofId)} />
            {busy === step.activity.code && <LoadingSpinner label="Updating status…" className="py-4" />}
            {actionError && (
              <div className="mt-3">
                <ErrorNote message={actionError} />
              </div>
            )}
          </>
        )}
      </Sheet>

      <Sheet open={step.kind === 'confirm-undispatched'} title="Not dispatched yet" onClose={() => setStep({ kind: 'closed' })}>
        <p className="text-sm text-ink2">Dispatch hasn't sent this order out yet. Only continue if dispatch told you to.</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" className="btn-quiet" onClick={() => setStep({ kind: 'closed' })}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!!busy}
            onClick={() => (step.kind === 'confirm-undispatched' && step.action === 'start' ? startOrder(true) : advanceUndispatched())}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Continue
          </button>
        </div>
      </Sheet>
    </div>
  );
}

function BackLink() {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/orders'))}
      aria-label="Back"
      className="rounded-lg p-2 text-ink2 hover:text-ink"
    >
      <ArrowLeft className="h-5 w-5" />
    </button>
  );
}
