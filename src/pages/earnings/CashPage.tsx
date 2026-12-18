import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, Banknote, ChevronLeft } from 'lucide-react';
import { format } from 'date-fns';
import { PageHeader } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useResource } from '../../hooks/useResource';
import { useMp, type CashEntry } from '../../experiences/marketplace/api';
import { money, parseDate } from '../../utils/format';

/** Cash taken at the door and cash handed back to the office. */
export function CashPage() {
  const mp = useMp();
  const load = useCallback((signal: AbortSignal) => mp<{ currency: string; cash_on_hand: number; entries: CashEntry[] }>('cash', { signal }), [mp]);
  const { data, error, loading, reload } = useResource(load, [load], { pollMs: 60000 });

  return (
    <div>
      <PageHeader
        title="Cash on hand"
        action={
          <Link to="/earnings" className="btn-quiet">
            <ChevronLeft className="h-4 w-4" /> Earnings
          </Link>
        }
      />
      <div className="space-y-4 px-4 pb-6 lg:px-8">
        {error && <ErrorNote message={error} onRetry={() => reload()} />}
        {loading && !data ? (
          <LoadingSpinner label="Loading cash…" />
        ) : data ? (
          <>
            <section className="panel p-4 text-center">
              <p className="text-xs text-muted">You are holding</p>
              <p className={`mt-1 text-3xl font-bold ${data.cash_on_hand > 0 ? 'text-amber-500' : 'text-ink'}`}>{money(data.cash_on_hand, data.currency)}</p>
              <p className="mt-2 text-xs text-ink2">
                {data.cash_on_hand > 0
                  ? 'Hand this to the office (or pay it in as they ask). Anything you still hold is taken off your next payout.'
                  : 'Nothing to hand in.'}
              </p>
            </section>

            {data.entries.length === 0 ? (
              <EmptyState icon={<Banknote className="h-6 w-6" />} title="No cash yet" description="Cash-on-delivery orders you complete show here." />
            ) : (
              <ul className="panel divide-y divide-line overflow-hidden">
                {data.entries.map((c) => {
                  const date = parseDate(c.occurred_at ?? undefined);
                  const collected = c.type === 'collected';
                  return (
                    <li key={c.id} className="flex items-center gap-3 px-4 py-3.5">
                      {collected ? <ArrowDownLeft className="h-5 w-5 text-amber-500" /> : <ArrowUpRight className="h-5 w-5 text-ok" />}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink">{collected ? `Collected${c.order ? ` · ${c.order}` : ''}` : 'Handed in'}</p>
                        <p className="truncate text-xs text-muted">
                          {date ? format(date, 'EEE d MMM, HH:mm') : ''}
                          {c.status === 'settled' ? ' · settled' : ''}
                          {c.mismatch ? ' · differs from amount due' : ''}
                          {c.notes ? ` · ${c.notes}` : ''}
                        </p>
                      </div>
                      <span className={`text-sm font-bold ${collected ? 'text-ink' : 'text-ok'}`}>
                        {collected ? '+' : '−'}
                        {money(c.amount, c.currency)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
