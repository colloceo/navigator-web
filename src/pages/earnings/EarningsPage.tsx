import { useCallback, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, ChevronRight, Star, Wallet } from 'lucide-react';
import { format } from 'date-fns';
import { PageHeader } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useResource } from '../../hooks/useResource';
import { useMp, type Earning, type EarningsSummary, type RiderReviewsData, type RiderSettlement, type WalletData } from '../../experiences/marketplace/api';
import { money, parseDate } from '../../utils/format';

const CYCLE: Record<EarningsSummary['settlement_cycle'], string> = { daily: 'every day', weekly: 'every week', monthly: 'every month' };
const SETTLEMENT_STATUS: Record<RiderSettlement['status'], string> = { draft: 'Being checked', approved: 'Approved, paying soon', paid: 'Paid' };
const WITHDRAWAL_STATUS: Record<string, string> = {
  requested: 'Waiting approval',
  approved: 'Approved',
  processing: 'Sending via Paystack',
  paid: 'Paid',
  rejected: 'Rejected',
  failed: 'Failed',
};

function when(value: string | null, pattern = 'EEE d MMM, HH:mm'): string {
  const date = parseDate(value ?? undefined);
  return date ? format(date, pattern) : '';
}

function km(metres: number): string {
  return `${(metres / 1000).toFixed(1)} km`;
}

export function EarningsPage() {
  const mp = useMp();
  const [view, setView] = useState<'wallet' | 'deliveries' | 'payouts' | 'reviews'>('wallet');
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  const [accountOpen, setAccountOpen] = useState(false);
  const [banks, setBanks] = useState<{ code: string; name: string }[]>([]);
  const [accMethod, setAccMethod] = useState<'mpesa' | 'bank'>('mpesa');
  const [phone, setPhone] = useState('');
  const [accName, setAccName] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accBusy, setAccBusy] = useState(false);
  const [accError, setAccError] = useState<string | null>(null);

  const loadSummary = useCallback((signal: AbortSignal) => mp<EarningsSummary>('summary', { signal }), [mp]);
  const summary = useResource(loadSummary, [loadSummary], { pollMs: 60000 });
  const loadWallet = useCallback((signal: AbortSignal) => mp<WalletData>('wallet', { query: { limit: 30 }, signal }), [mp]);
  const walletRes = useResource(loadWallet, [loadWallet], { enabled: view === 'wallet' });
  const loadEarnings = useCallback((signal: AbortSignal) => mp<{ earnings: Earning[] }>('earnings', { query: { limit: 50 }, signal }), [mp]);
  const earnings = useResource(loadEarnings, [loadEarnings], { enabled: view === 'deliveries' });
  const loadSettlements = useCallback((signal: AbortSignal) => mp<{ settlements: RiderSettlement[] }>('settlements', { signal }), [mp]);
  const settlements = useResource(loadSettlements, [loadSettlements], { enabled: view === 'payouts' });
  const loadReviews = useCallback((signal: AbortSignal) => mp<RiderReviewsData>('reviews', { signal }), [mp]);
  const reviewsRes = useResource(loadReviews, [loadReviews], { enabled: view === 'reviews' });

  const s = summary.data;
  const w = walletRes.data?.wallet ?? s?.wallet ?? null;
  const currency = w?.currency ?? s?.currency;
  const scheme = s?.pay_scheme;
  const payoutMethod = walletRes.data?.payout_method ?? s?.payout_method ?? 'manual';
  const payoutAccount = walletRes.data?.payout_account ?? s?.payout_account ?? null;
  const minWithdrawal = walletRes.data?.payout_settings?.min_withdrawal ?? s?.payout_settings?.min_withdrawal ?? 0;
  const withdrawalsEnabled = (walletRes.data?.payout_settings?.withdrawals_enabled ?? s?.payout_settings?.withdrawals_enabled) !== false;
  const hasPayoutAccount = (payoutMethod === 'mpesa' && !!payoutAccount?.phone) || (payoutMethod === 'bank' && !!payoutAccount?.account_number);

  const openAccountEditor = () => {
    setAccMethod(payoutMethod === 'bank' ? 'bank' : 'mpesa');
    setPhone(payoutAccount?.phone ?? '');
    setAccName(payoutAccount?.name ?? payoutAccount?.account_name ?? '');
    setBankCode(payoutAccount?.bank_code ?? '');
    setBankName(payoutAccount?.bank_name ?? '');
    setAccountNumber(payoutAccount?.account_number ?? '');
    setAccError(null);
    setAccountOpen(true);
    if (banks.length === 0) {
      mp<{ banks: { code: string; name: string }[] }>('banks')
        .then((res) => setBanks(res.banks ?? []))
        .catch(() => {});
    }
  };

  const submitAccount = async (e: FormEvent) => {
    e.preventDefault();
    setAccBusy(true);
    setAccError(null);
    try {
      const body =
        accMethod === 'mpesa'
          ? { method: 'mpesa', phone, name: accName }
          : { method: 'bank', bank_code: bankCode, bank_name: bankName, account_number: accountNumber, account_name: accName };
      await mp('payout-account', { method: 'PUT', body });
      setAccountOpen(false);
      summary.reload();
      walletRes.reload();
    } catch (err) {
      setAccError((err as Error).message);
    } finally {
      setAccBusy(false);
    }
  };

  const submitWithdraw = async (e: FormEvent) => {
    e.preventDefault();
    const minor = Math.round(Number(withdrawAmount) * 100);
    if (!minor || minor <= 0) {
      setWithdrawError('Enter an amount to withdraw.');
      return;
    }
    setWithdrawBusy(true);
    setWithdrawError(null);
    try {
      await mp('withdrawals', { method: 'POST', body: { amount: minor } });
      setWithdrawAmount('');
      setWithdrawOpen(false);
      summary.reload();
      walletRes.reload();
    } catch (err) {
      setWithdrawError((err as Error).message);
    } finally {
      setWithdrawBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Earnings" subtitle={s ? `Paid ${CYCLE[s.settlement_cycle]}` : undefined} />
      <div className="space-y-4 px-4 pb-6 lg:px-8">
        {summary.error && <ErrorNote message={summary.error} onRetry={() => summary.reload()} />}
        {summary.loading && !s ? (
          <LoadingSpinner label="Loading your earnings…" />
        ) : s ? (
          <>
            {w && (
              <section className="panel p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium uppercase text-muted">Wallet balance</p>
                    <p className={`mt-0.5 text-2xl font-bold ${w.balance < 0 ? 'text-bad' : 'text-ink'}`}>{money(w.balance, currency)}</p>
                    {w.balance < 0 ? (
                      <p className="mt-0.5 text-xs text-bad">Cash on delivery you owe to the marketplace.</p>
                    ) : (
                      <p className="mt-0.5 text-xs text-muted">
                        Available {money(w.available, currency)}
                        {w.held > 0 ? ` · ${money(w.held, currency)} on hold` : ''}
                      </p>
                    )}
                  </div>
                  <Wallet className={`h-6 w-6 ${w.balance < 0 ? 'text-bad' : 'text-accent'}`} />
                </div>

                <div className="flex flex-wrap gap-2">
                  {withdrawalsEnabled && !w.is_frozen && (
                    <button
                      type="button"
                      disabled={w.available < Math.max(1, minWithdrawal) || !hasPayoutAccount}
                      onClick={() => {
                        setWithdrawError(null);
                        setWithdrawAmount(w.available > 0 ? (w.available / 100).toFixed(2) : '');
                        setWithdrawOpen((v) => !v);
                      }}
                      className="rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      Withdraw
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openAccountEditor}
                    className="rounded-lg border border-line px-3.5 py-2 text-xs font-semibold text-ink hover:bg-card"
                  >
                    {hasPayoutAccount ? 'Payout account' : 'Add M-Pesa / bank'}
                  </button>
                </div>

                {!hasPayoutAccount && <p className="text-xs text-muted">Add your M-Pesa or bank details to withdraw earnings.</p>}

                {withdrawOpen && (
                  <form className="space-y-2 border-t border-line pt-3" onSubmit={submitWithdraw}>
                    <p className="text-xs text-muted">
                      Minimum {money(minWithdrawal, currency)} · Available {money(w.available, currency)}
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min={minWithdrawal / 100}
                        max={w.available / 100}
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        placeholder="Amount"
                        className="w-full rounded-lg border border-line bg-sheet px-3 py-2 text-sm text-ink"
                      />
                      <button type="submit" disabled={withdrawBusy} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white">
                        {withdrawBusy ? '…' : 'Request'}
                      </button>
                    </div>
                    {withdrawError && <ErrorNote message={withdrawError} />}
                  </form>
                )}

                {accountOpen && (
                  <form className="space-y-2 border-t border-line pt-3" onSubmit={submitAccount}>
                    <div className="grid grid-cols-2 gap-2">
                      {(['mpesa', 'bank'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setAccMethod(m)}
                          className={`rounded-lg border py-1.5 text-xs font-semibold ${accMethod === m ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted'}`}
                        >
                          {m === 'mpesa' ? 'M-Pesa' : 'Bank transfer'}
                        </button>
                      ))}
                    </div>
                    {accMethod === 'mpesa' ? (
                      <div className="space-y-2">
                        <input type="tel" required placeholder="M-Pesa phone (e.g. 0712345678)" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-lg border border-line bg-sheet px-3 py-2 text-sm text-ink" />
                        <input type="text" placeholder="Account name" value={accName} onChange={(e) => setAccName(e.target.value)} className="w-full rounded-lg border border-line bg-sheet px-3 py-2 text-sm text-ink" />
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {banks.length > 0 ? (
                          <select
                            required
                            value={bankCode}
                            onChange={(e) => {
                              const code = e.target.value;
                              setBankCode(code);
                              const found = banks.find((b) => b.code === code);
                              if (found) setBankName(found.name);
                            }}
                            className="w-full rounded-lg border border-line bg-sheet px-3 py-2 text-sm text-ink"
                          >
                            <option value="">Select bank…</option>
                            {banks.map((b) => (
                              <option key={b.code} value={b.code}>
                                {b.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <>
                            <input type="text" required placeholder="Bank code" value={bankCode} onChange={(e) => setBankCode(e.target.value)} className="w-full rounded-lg border border-line bg-sheet px-3 py-2 text-sm text-ink" />
                            <input type="text" placeholder="Bank name" value={bankName} onChange={(e) => setBankName(e.target.value)} className="w-full rounded-lg border border-line bg-sheet px-3 py-2 text-sm text-ink" />
                          </>
                        )}
                        <input type="text" required placeholder="Account number" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} className="w-full rounded-lg border border-line bg-sheet px-3 py-2 text-sm text-ink" />
                        <input type="text" placeholder="Account name" value={accName} onChange={(e) => setAccName(e.target.value)} className="w-full rounded-lg border border-line bg-sheet px-3 py-2 text-sm text-ink" />
                      </div>
                    )}
                    {accError && <ErrorNote message={accError} />}
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setAccountOpen(false)} className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-muted">
                        Cancel
                      </button>
                      <button type="submit" disabled={accBusy} className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-white">
                        {accBusy ? 'Saving…' : 'Save'}
                      </button>
                    </div>
                  </form>
                )}
              </section>
            )}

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

            <button
              type="button"
              onClick={() => setView('reviews')}
              className="panel flex w-full items-center gap-3 p-4 text-left hover:bg-card/60"
            >
              <Star className={`h-5 w-5 ${s.rating?.count ? 'fill-amber-400 text-amber-500' : 'text-muted'}`} />
              <div className="flex-1">
                <p className="text-sm font-semibold text-ink">Customer rating</p>
                <p className="text-xs text-muted">
                  {s.rating?.count ? `Based on ${s.rating.count} delivery review${s.rating.count === 1 ? '' : 's'}` : 'No delivery ratings yet'}
                </p>
              </div>
              <span className="text-sm font-bold text-ink">
                {s.rating?.average ? `${s.rating.average.toFixed(1)} ★` : '—'}
              </span>
              <ChevronRight className="h-4 w-4 text-muted" />
            </button>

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
                  {(scheme.wait_per_minute ?? 0) > 0 && (
                    <li>
                      {money(scheme.wait_per_minute!, scheme.currency)}/min waiting pay after {scheme.wait_grace_minutes ?? 0} min
                    </li>
                  )}
                  {scheme.bonuses?.map((b, idx) => (
                    <li key={idx}>
                      Bonus: {money(b.amount, scheme.currency)} after {b.deliveries} deliveries/{b.period}
                    </li>
                  ))}
                  {(scheme.guarantee?.per_hour ?? 0) > 0 && <li>Hourly guarantee: {money(scheme.guarantee!.per_hour, scheme.currency)}/hr</li>}
                  {scheme.minimum_fee > 0 && <li>At least {money(scheme.minimum_fee, scheme.currency)} per delivery</li>}
                  <li>You keep {scheme.tip_share_percent}% of delivery tips</li>
                </ul>
              </section>
            )}
          </>
        ) : null}

        <div className="flex rounded-lg bg-card p-1 text-xs font-semibold sm:text-sm">
          {(['wallet', 'deliveries', 'payouts', 'reviews'] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} className={`flex-1 rounded-md py-2 ${view === v ? 'bg-sheet text-ink shadow-sm' : 'text-muted'}`}>
              {v === 'wallet' ? 'Wallet' : v === 'deliveries' ? 'Deliveries' : v === 'payouts' ? 'Statements' : 'Reviews'}
            </button>
          ))}
        </div>

        {view === 'wallet' ? (
          <div className="space-y-4">
            {walletRes.data && walletRes.data.withdrawals.length > 0 && (
              <section className="panel overflow-hidden">
                <h3 className="border-b border-line px-4 py-2.5 text-xs font-semibold uppercase text-muted">Withdrawal requests</h3>
                <ul className="divide-y divide-line">
                  {walletRes.data.withdrawals.map((item) => (
                    <li key={item.id} className="px-4 py-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-sm font-semibold capitalize text-ink">{item.method} withdrawal</p>
                        <p className="text-sm font-bold text-ink">{money(item.amount, item.currency)}</p>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {WITHDRAWAL_STATUS[item.status] ?? item.status}
                        {item.created_at ? ` · ${when(item.created_at)}` : ''}
                        {item.reference ? ` · ref ${item.reference}` : ''}
                      </p>
                      {item.error && <p className="mt-0.5 text-xs text-bad">{item.error}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <List
              loading={walletRes.loading && !walletRes.data}
              error={walletRes.error}
              onRetry={() => walletRes.reload()}
              empty={!walletRes.data?.transactions.length}
              emptyTitle="No wallet activity yet"
              emptyText="Delivery earnings, cash on delivery and withdrawals show here."
            >
              {walletRes.data?.transactions.map((tx) => (
                <li key={tx.id} className="px-4 py-3.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm font-semibold text-ink">{tx.description || tx.type}</p>
                    <p className={`text-sm font-bold shrink-0 ${tx.direction === 'debit' ? 'text-bad' : 'text-ok'}`}>
                      {tx.direction === 'debit' ? '−' : '+'}
                      {money(tx.amount, tx.currency)}
                    </p>
                  </div>
                  <p className="mt-0.5 text-xs text-muted capitalize">
                    {tx.type}
                    {tx.created_at ? ` · ${when(tx.created_at)}` : ''}
                    {tx.balance_after !== null ? ` · Bal ${money(tx.balance_after, tx.currency)}` : ''}
                  </p>
                  {tx.breakdown && tx.breakdown.length > 0 && (
                    <dl className="mt-2 pt-2 border-t border-line/70 space-y-1 text-xs">
                      {tx.breakdown.map((item, idx) => (
                        <div key={`${item.code}-${idx}`} className="flex items-center justify-between gap-2">
                          <dt className="text-muted">
                            {item.label}
                            {item.amount !== null && item.detail ? ` · ${item.detail}` : ''}
                          </dt>
                          <dd
                            className={`font-medium shrink-0 ${
                              item.amount === null
                                ? 'text-muted'
                                : item.direction === 'debit'
                                  ? 'text-bad'
                                  : item.direction === 'credit'
                                    ? 'text-ok'
                                    : 'text-muted'
                            }`}
                          >
                            {item.amount !== null
                              ? `${item.direction === 'debit' ? '−' : item.direction === 'credit' ? '+' : ''}${money(item.amount, tx.currency)}`
                              : item.detail || ''}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </li>
              ))}
            </List>
          </div>
        ) : view === 'deliveries' ? (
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
                  <p className="text-sm font-semibold text-ink">
                    {e.kind === 'bonus' ? e.label || 'Delivery bonus' : e.kind === 'guarantee' ? e.label || 'Hourly guarantee top-up' : e.order ?? 'Delivery'}
                  </p>
                  <p className={`text-sm font-bold ${e.status === 'void' ? 'text-muted line-through' : 'text-ink'}`}>{money(e.total, e.currency)}</p>
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  {when(e.earned_at)}
                  {(!e.kind || e.kind === 'delivery') && ` · ${km(e.distance_m)}`}
                  {e.pickups > 1 ? ` · ${e.pickups} pickups` : ''}
                  {e.status === 'void' ? ' · cancelled' : e.status === 'settled' ? ' · paid' : e.status === 'in_settlement' ? ' · in a payout' : ''}
                </p>
                {(!e.kind || e.kind === 'delivery') && (
                  <p className="mt-1 text-[11px] text-ink2">
                    {[
                      `${money(e.base, e.currency)} delivery`,
                      e.distance > 0 && `${money(e.distance, e.currency)} distance`,
                      e.extra_pickups > 0 && `${money(e.extra_pickups, e.currency)} pickups`,
                      e.peak > 0 && `${money(e.peak, e.currency)} peak`,
                      (e.wait ?? 0) > 0 && `${money(e.wait!, e.currency)} wait (${e.wait_minutes ?? 0}m)`,
                      e.top_up > 0 && `${money(e.top_up, e.currency)} top-up`,
                      e.tip > 0 && `${money(e.tip, e.currency)} tip`,
                    ]
                      .filter(Boolean)
                      .join(' + ')}
                  </p>
                )}
              </li>
            ))}
          </List>
        ) : view === 'payouts' ? (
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
        ) : (
          <div className="space-y-4">
            {reviewsRes.error && <ErrorNote message={reviewsRes.error} onRetry={() => reviewsRes.reload()} />}
            {reviewsRes.loading && !reviewsRes.data ? (
              <LoadingSpinner label="Loading your reviews…" />
            ) : reviewsRes.data ? (
              <>
                <section className="panel p-4 space-y-3">
                  <div className="flex items-center gap-4">
                    <div className="text-center min-w-[76px]">
                      <p className="text-3xl font-extrabold text-ink">
                        {reviewsRes.data.average ? reviewsRes.data.average.toFixed(1) : '—'}
                      </p>
                      <div className="mt-0.5 flex justify-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            className={`h-3.5 w-3.5 ${n <= Math.round(reviewsRes.data?.average ?? 0) ? 'fill-amber-400 text-amber-500' : 'text-line'}`}
                          />
                        ))}
                      </div>
                      <p className="mt-1 text-[11px] text-muted">{reviewsRes.data.count} ratings</p>
                    </div>
                    <div className="flex-1 space-y-1">
                      {[5, 4, 3, 2, 1].map((star) => {
                        const cnt = Number(reviewsRes.data?.counts?.[String(star)] ?? 0);
                        const pct = reviewsRes.data?.count ? Math.round((cnt / reviewsRes.data.count) * 100) : 0;
                        return (
                          <div key={star} className="flex items-center gap-2 text-[11px]">
                            <span className="w-6 text-right font-semibold text-ink2">{star}★</span>
                            <div className="flex-1 h-1.5 rounded-full bg-card overflow-hidden">
                              <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="w-6 text-muted">{cnt}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {reviewsRes.data.top_tags.length > 0 && (
                    <div className="border-t border-line pt-3 space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase text-muted">Top compliments</p>
                      <div className="flex flex-wrap gap-1.5">
                        {reviewsRes.data.top_tags.map((t) => (
                          <span key={t.tag} className="rounded-full bg-card px-2.5 py-1 text-xs font-medium text-ink">
                            {t.tag} <span className="text-muted">({t.count})</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                <List
                  loading={false}
                  error={null}
                  onRetry={() => reviewsRes.reload()}
                  empty={reviewsRes.data.reviews.length === 0}
                  emptyTitle="No reviews yet"
                  emptyText="Ratings and compliments from customers after delivered orders will appear here."
                >
                  {reviewsRes.data.reviews.map((rev) => (
                    <li key={rev.id} className="px-4 py-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`h-3.5 w-3.5 ${n <= rev.rating ? 'fill-amber-400 text-amber-500' : 'text-line'}`}
                            />
                          ))}
                          <span className="ml-1 text-xs font-semibold text-ink">{rev.customer_name}</span>
                        </div>
                        <span className="text-[11px] text-muted">{when(rev.created_at, 'd MMM')}</span>
                      </div>
                      {rev.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {rev.tags.map((tag) => (
                            <span key={tag} className="rounded-full bg-card px-2 py-0.5 text-[11px] text-ink2">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                      {rev.content && <p className="text-sm text-ink2">{rev.content}</p>}
                    </li>
                  ))}
                </List>
              </>
            ) : null}
          </div>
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
