import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, ChevronRight, Wallet } from 'lucide-react';
import { format } from 'date-fns';
import { PageHeader } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useResource } from '../../hooks/useResource';
import { useMp, type Earning, type EarningsSummary, type RiderSettlement } from '../../experiences/marketplace/api';
import { money, parseDate } from '../../utils/format';

const CYCLE: Record<EarningsSummary['settlement_cycle'], string> = { daily: 'every day', weekly: 'every week', monthly: 'every month' };
const SETTLEMENT_STATUS: Record<RiderSettlement['status'], string> = { draft: 'Being checked', approved: 'Approved, paying soon', paid: 'Paid' };

function when(value: string | null, pattern = 'EEE d MMM, HH:mm'): string {
  const date = parseDate(value ?? undefined);
  return date ? format(date, pattern) : '';
}

function km(metres: number): string {
  return `${(metres / 1000).toFixed(1)} km`;
}

export function EarningsPage() {
  const mp = useMp();
  const [view, setView] = useState<'deliveries' | 'payouts'>('deliveries');

  const loadSummary = useCallback((signal: AbortSignal) => mp<EarningsSummary>('summary', { signal }), [mp]);
  const summary = useResource(loadSummary, [loadSummary], { pollMs: 60000 });
  const loadEarnings = useCallback((signal: AbortSignal) => mp<{ earnings: Earning[] }>('earnings', { query: { limit: 50 }, signal }), [mp]);
  const earnings = useResource(loadEarnings, [loadEarnings], { enabled: view === 'deliveries' });
  const loadSettlements = useCallback((signal: AbortSignal) => mp<{ settlements: RiderSettlement[] }>('settlements', { signal }), [mp]);
  const settlements = useResource(loadSettlements, [loadSettlements], { enabled: view === 'payouts' });

  const s = summary.data;
  const currency = s?.currency;
  const scheme = s?.pay_scheme;

  return (
    <div>
      <PageHeader title="Earnings" subtitle={s ? `Paid ${CYCLE[s.settlement_cycle]}` : undefined} />
      <div className="space-y-4 px-4 pb-6 lg:px-8">
        {summary.error && <ErrorNote message={summary.error} onRetry={() => summary.reload()} />}
        {summary.loading && !s ? (
          <LoadingSpinner label="Loading your earnings…" />
        ) : s ? (
          <>
            <section className="panel p-4">
              <dl className="grid grid-cols-3 gap-2 text-center">
                <Stat label="Today" value={money(s.today.total, currency)} hint={`${s.today.deliveries} deliveries`} />
                <Stat label="This week" value={money(s.week.total, currency)} hint={`${s.week.deliveries} deliveries`} />
                <Stat label="Not yet paid" value={money(s.unsettled + s.pending_payout, currency)} />
              </dl>
              {s.last_payout && (
                <p className="mt-3 text-xs text-muted">
                  Last paid {money(s.last_payout.amount, currency)} on {when(s.last_payout.paid_at, 'd MMM')}
                  {s.last_payout.reference ? ` · ref ${s.last_payout.reference}` : ''}
                </p>
              )}
            </section>

            <Link to="/cash" className="panel flex items-center gap-3 p-4 hover:bg-card/60">
              <Banknote className={`h-5 w-5 ${s.cash_on_hand > 0 ? 'text-amber-500' : 'text-muted'}`} />
              <div className="flex-1">
                <p className="text-sm font-semibold text-ink">Cash on hand</p>
                <p className="text-xs text-muted">{s.cash_on_hand > 0 ? 'Cash you collected and still hold for the business' : 'You are not holding any cash'}</p>
              </div>
              <span className="text-sm font-bold text-ink">{money(s.cash_on_hand, currency)}</span>
              <ChevronRight className="h-4 w-4 text-muted" />
            </Link>

            {scheme && (
              <section className="panel p-4 text-sm">
                <h2 className="mb-2 font-semibold text-ink">How you are paid ({scheme.name})</h2>
                <ul className="space-y-1 text-ink2">
                  <li>{money(scheme.base_fee, scheme.currency)} per delivery</li>
                  {scheme.per_km_fee > 0 && (
                    <li>
                      {money(scheme.per_km_fee, scheme.currency)} per km{scheme.included_km > 0 ? ` after the first ${scheme.included_km} km` : ''}
                    </li>
                  )}
                  {scheme.extra_pickup_fee > 0 && <li>{money(scheme.extra_pickup_fee, scheme.currency)} for each extra pickup</li>}
                  {scheme.peak_multiplier > 1 && <li>×{scheme.peak_multiplier} at peak hours</li>}
                  {scheme.minimum_fee > 0 && <li>At least {money(scheme.minimum_fee, scheme.currency)} per delivery</li>}
                  <li>You keep {scheme.tip_share_percent}% of delivery tips</li>
                </ul>
              </section>
            )}
          </>
        ) : null}

        <div className="flex rounded-lg bg-card p-1 text-sm font-semibold">
          {(['deliveries', 'payouts'] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} className={`flex-1 rounded-md py-2 ${view === v ? 'bg-sheet text-ink shadow-sm' : 'text-muted'}`}>
              {v === 'deliveries' ? 'Deliveries' : 'Payouts'}
            </button>
          ))}
        </div>

        {view === 'deliveries' ? (
          <List
            loading={earnings.loading && !earnings.data}
            error={earnings.error}
            onRetry={() => earnings.reload()}
            empty={!earnings.data?.earnings.length}
            emptyTitle="No deliveries yet"
            emptyText="What you earn for each completed delivery shows here."
          >
            {earnings.data?.earnings.map((e) => (
              <li key={e.id} className="px-4 py-3.5">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-semibold text-ink">{e.order ?? 'Delivery'}</p>
                  <p className={`text-sm font-bold ${e.status === 'void' ? 'text-muted line-through' : 'text-ink'}`}>{money(e.total, e.currency)}</p>
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  {when(e.earned_at)} · {km(e.distance_m)}
                  {e.pickups > 1 ? ` · ${e.pickups} pickups` : ''}
                  {e.status === 'void' ? ' · cancelled' : e.status === 'settled' ? ' · paid' : e.status === 'in_settlement' ? ' · in a payout' : ''}
                </p>
                <p className="mt-1 text-[11px] text-ink2">
                  {[
                    `${money(e.base, e.currency)} delivery`,
                    e.distance > 0 && `${money(e.distance, e.currency)} distance`,
                    e.extra_pickups > 0 && `${money(e.extra_pickups, e.currency)} pickups`,
                    e.peak > 0 && `${money(e.peak, e.currency)} peak`,
                    e.top_up > 0 && `${money(e.top_up, e.currency)} top-up`,
                    e.tip > 0 && `${money(e.tip, e.currency)} tip`,
                  ]
                    .filter(Boolean)
                    .join(' + ')}
                </p>
              </li>
            ))}
          </List>
        ) : (
          <List
            loading={settlements.loading && !settlements.data}
            error={settlements.error}
            onRetry={() => settlements.reload()}
            empty={!settlements.data?.settlements.length}
            emptyTitle="No payouts yet"
            emptyText="Your earnings are gathered into a payout on each settlement day."
          >
            {settlements.data?.settlements.map((p) => (
              <li key={p.id} className="px-4 py-3.5">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-semibold text-ink">
                    {when(p.period_start, 'd MMM')} – {when(p.period_end, 'd MMM')}
                  </p>
                  <p className={`text-sm font-bold ${p.net < 0 ? 'text-bad' : 'text-ink'}`}>{money(p.net, p.currency)}</p>
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  {SETTLEMENT_STATUS[p.status]}
                  {p.reference ? ` · ref ${p.reference}` : ''} · {p.deliveries} deliveries
                </p>
                <p className="mt-1 text-[11px] text-ink2">
                  {money(p.earned, p.currency)} earned{p.cash_held !== 0 ? ` − ${money(p.cash_held, p.currency)} cash you held` : ''}
                  {p.net < 0 ? '. You owe this to the business.' : ''}
                </p>
              </li>
            ))}
          </List>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg bg-card px-2 py-2.5">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-bold text-ink">{value}</dd>
      {hint && <dd className="text-[10px] text-muted">{hint}</dd>}
    </div>
  );
}

function List({
  loading,
  error,
  onRetry,
  empty,
  emptyTitle,
  emptyText,
  children,
}: {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  empty: boolean;
  emptyTitle: string;
  emptyText: string;
  children: React.ReactNode;
}) {
  if (error) return <ErrorNote message={error} onRetry={onRetry} />;
  if (loading) return <LoadingSpinner label="Loading…" />;
  if (empty) return <EmptyState icon={<Wallet className="h-6 w-6" />} title={emptyTitle} description={emptyText} />;
  return <ul className="panel divide-y divide-line overflow-hidden">{children}</ul>;
}
