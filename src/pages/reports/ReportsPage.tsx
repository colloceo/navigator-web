import { useCallback, useState, type FormEvent } from 'react';
import { AlertTriangle, Fuel, Loader2, Plus } from 'lucide-react';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Sheet } from '../../components/ui/Sheet';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { currentPoint } from '../../hooks/useLocation';
import { useResource } from '../../hooks/useResource';
import { asList } from '../../services/api';
import type { FuelReport, Issue } from '../../types';
import { money, relative, titleize, underscore } from '../../utils/format';
import { ISSUE_CATEGORIES, ISSUE_PRIORITIES } from '../../utils/issues';
import type { Tone } from '../../utils/orderStatus';

type Tab = 'issues' | 'fuel';

function priorityTone(priority?: string): Tone {
  if (priority === 'critical' || priority === 'high') return 'bad';
  if (priority === 'medium') return 'warn';
  return 'muted';
}

export function ReportsPage() {
  const api = useApi();
  const { driver } = useAuth();
  const [tab, setTab] = useState<Tab>('issues');
  const [creating, setCreating] = useState(false);
  const driverId = driver?.id ?? '';

  const load = useCallback(
    (signal: AbortSignal) =>
      api(tab === 'issues' ? 'issues' : 'fuel-reports', { query: { driver: driverId, sort: '-created_at', limit: 50 }, signal }).then((r) =>
        asList<Issue & FuelReport>(r)
      ),
    [api, tab, driverId]
  );
  const { data, error, loading, reload } = useResource(load, [load], { enabled: !!driverId });
  const rows = data ?? [];

  return (
    <div>
      <PageHeader
        title="Reports"
        action={
          <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> {tab === 'issues' ? 'Report issue' : 'Add fuel'}
          </button>
        }
      />
      <div className="px-4 pb-3 lg:px-8">
        <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-card p-1">
          {(['issues', 'fuel'] as Tab[]).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`rounded-lg py-2 text-[13px] font-semibold ${tab === t ? 'bg-raised text-ink shadow-sm' : 'text-muted hover:text-ink2'}`}
            >
              {t === 'issues' ? 'Issues' : 'Fuel reports'}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 lg:px-8">
        {error && <ErrorNote message={error} onRetry={() => reload()} />}
        {loading && !data ? (
          <LoadingSpinner />
        ) : rows.length === 0 && !error ? (
          tab === 'issues' ? (
            <EmptyState icon={<AlertTriangle className="h-6 w-6" />} title="No issues reported" description="Report a breakdown, damaged goods or a blocked route so dispatch knows." />
          ) : (
            <EmptyState icon={<Fuel className="h-6 w-6" />} title="No fuel reports" description="Log each fill-up with the odometer reading and what you paid." />
          )
        ) : (
          <ul className="panel divide-y divide-line">
            {rows.map((row) =>
              tab === 'issues' ? (
                <li key={row.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{row.category || titleize(row.type) || 'Issue'}</p>
                      <p className="text-xs text-muted">
                        {titleize(row.type)} · {relative(row.created_at)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {row.priority && <Badge tone={priorityTone(row.priority)}>{titleize(row.priority)}</Badge>}
                      {row.status && <span className="text-[11px] text-muted">{titleize(row.status)}</span>}
                    </div>
                  </div>
                  {row.report && <p className="mt-2 line-clamp-3 text-sm text-ink2">{row.report}</p>}
                </li>
              ) : (
                <li key={row.id} className="flex items-center gap-3 p-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
                    <Fuel className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink">
                      {row.volume} {row.metric_unit === 'gal' ? 'gal' : 'L'}
                      {row.amount ? ` · ${money(row.amount, row.currency)}` : ''}
                    </p>
                    <p className="text-xs text-muted">
                      Odometer {row.odometer ?? '–'} · {relative(row.created_at)}
                    </p>
                  </div>
                  {row.status && <span className="text-[11px] text-muted">{titleize(row.status)}</span>}
                </li>
              )
            )}
          </ul>
        )}
      </div>

      <Sheet open={creating} title={tab === 'issues' ? 'Report an issue' : 'Add a fuel report'} onClose={() => setCreating(false)}>
        {tab === 'issues' ? (
          <IssueForm
            onSaved={() => {
              setCreating(false);
              void reload();
            }}
          />
        ) : (
          <FuelForm
            onSaved={() => {
              setCreating(false);
              void reload();
            }}
          />
        )}
      </Sheet>
    </div>
  );
}

function IssueForm({ onSaved }: { onSaved: () => void }) {
  const api = useApi();
  const { driver } = useAuth();
  const [type, setType] = useState('Vehicle');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState('Low');
  const [report, setReport] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!category || !report.trim()) {
      setError('Pick a category and describe what happened.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const location = await currentPoint();
      await api('issues', {
        method: 'POST',
        body: { driver: driver?.id, type: underscore(type), category, priority: underscore(priority), status: 'pending', report: report.trim(), location },
      });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="label" htmlFor="issue-type">
          Type
        </label>
        <select
          id="issue-type"
          className="field"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setCategory('');
          }}
        >
          {Object.keys(ISSUE_CATEGORIES).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="issue-category">
          Category
        </label>
        <select id="issue-category" className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Choose…</option>
          {ISSUE_CATEGORIES[type].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="issue-priority">
          Priority
        </label>
        <select id="issue-priority" className="field" value={priority} onChange={(e) => setPriority(e.target.value)}>
          {ISSUE_PRIORITIES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="issue-report">
          What happened?
        </label>
        <textarea id="issue-report" className="field min-h-28" value={report} onChange={(e) => setReport(e.target.value)} placeholder="Describe the issue" />
      </div>
      <p className="text-xs text-muted">Your current location is attached if you allow it.</p>
      {error && <ErrorNote message={error} />}
      <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Send report
      </button>
    </form>
  );
}

function FuelForm({ onSaved }: { onSaved: () => void }) {
  const api = useApi();
  const { driver } = useAuth();
  const [odometer, setOdometer] = useState('');
  const [volume, setVolume] = useState('');
  const [unit, setUnit] = useState<'L' | 'gal'>('L');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('KES');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!odometer || !volume || !amount) {
      setError('Odometer, volume and amount are all needed.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const location = await currentPoint();
      await api('fuel-reports', {
        method: 'POST',
        body: {
          driver: driver?.id,
          odometer,
          volume,
          metric_unit: unit,
          // Money is stored in minor units, as the phone app sends it.
          amount: String(Math.round(Number(amount) * 100)),
          currency,
          status: 'draft',
          location,
        },
      });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="label" htmlFor="fuel-odometer">
          Odometer
        </label>
        <input id="fuel-odometer" className="field" inputMode="numeric" value={odometer} onChange={(e) => setOdometer(e.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 48210" />
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div>
          <label className="label" htmlFor="fuel-volume">
            Volume
          </label>
          <input id="fuel-volume" className="field" inputMode="decimal" value={volume} onChange={(e) => setVolume(e.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 40" />
        </div>
        <div>
          <label className="label" htmlFor="fuel-unit">
            Unit
          </label>
          <select id="fuel-unit" className="field" value={unit} onChange={(e) => setUnit(e.target.value as 'L' | 'gal')}>
            <option value="L">Litres</option>
            <option value="gal">Gallons</option>
          </select>
        </div>
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div>
          <label className="label" htmlFor="fuel-amount">
            Amount paid
          </label>
          <input id="fuel-amount" className="field" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 7200" />
        </div>
        <div>
          <label className="label" htmlFor="fuel-currency">
            Currency
          </label>
          <select id="fuel-currency" className="field" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {['KES', 'UGX', 'TZS', 'USD'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>
      {error && <ErrorNote message={error} />}
      <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save fuel report
      </button>
    </form>
  );
}
