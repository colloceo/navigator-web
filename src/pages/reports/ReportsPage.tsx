import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ChevronRight, Fuel, Plus } from 'lucide-react';
import { PageHeader } from '../../components/layout/AppShell';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { WarnNote } from '../../components/ui/WarnNote';
import { useToast } from '../../components/ui/Toast';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Sheet } from '../../components/ui/Sheet';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { useResource } from '../../hooks/useResource';
import { asList } from '../../services/api';
import type { FuelReport, Issue } from '../../types';
import { money, relative } from '../../utils/format';
import { issueCategoryLabel, issueTypeLabel, priorityLabel, priorityTone, reportStatusLabel } from '../../utils/reportLabels';
import { FuelForm, IssueForm } from './ReportForms';

type Tab = 'issues' | 'fuel';

export function ReportsPage() {
  const api = useApi();
  const { driver } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'fuel' ? 'fuel' : 'issues';
  const setTab = (t: Tab) => setParams(t === 'fuel' ? { tab: 'fuel' } : {}, { replace: true });
  const [warning, setWarning] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [formDirty, setFormDirty] = useState(false);
  const toast = useToast();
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
        <div role="group" aria-label="Show" className="grid grid-cols-2 gap-1 rounded-xl bg-card p-1">
          {(['issues', 'fuel'] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
              className={`min-h-[44px] rounded-lg py-2 text-sm font-semibold lg:min-h-0 ${tab === t ? 'bg-raised text-ink shadow-sm' : 'text-ink2 hover:text-ink'}`}
            >
              {t === 'issues' ? 'Issues' : 'Fuel reports'}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 lg:px-8">
        {error && <ErrorNote message={error} onRetry={() => reload()} />}
        {warning && (
          <div className="mb-3">
            <WarnNote message={warning} onDismiss={() => setWarning(null)} />
          </div>
        )}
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
                <li key={row.id}>
                  <Link to={`/reports/issue/${row.id}`} className="block p-4 hover:bg-card/60">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{issueCategoryLabel(row.category) || issueTypeLabel(row.type) || 'Issue'}</p>
                      <p className="text-xs text-ink2">{[issueTypeLabel(row.type), relative(row.created_at)].filter(Boolean).join(' · ')}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {row.priority && <Badge tone={priorityTone(row.priority)}>{priorityLabel(row.priority)}</Badge>}
                      {row.status && <span className="text-xs text-ink2">{reportStatusLabel(row.status)}</span>}
                    </div>
                  </div>
                  {row.report && <p className="mt-2 line-clamp-3 text-sm text-ink2">{row.report}</p>}
                  </Link>
                </li>
              ) : (
                <li key={row.id}>
                  <Link to={`/reports/fuel/${row.id}`} className="flex items-center gap-3 p-4 hover:bg-card/60">
                  <Fuel className="h-6 w-6 shrink-0 text-accent" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink">
                      {row.volume} {row.metric_unit === 'gal' ? 'gal' : 'L'}
                      {row.amount ? ` · ${money(row.amount, row.currency)}` : ''}
                    </p>
                    <p className="text-xs text-ink2">
                      {[row.odometer != null && row.odometer !== '' ? `Odometer ${row.odometer} km` : null, relative(row.created_at)].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  {row.status && <span className="text-xs text-ink2">{reportStatusLabel(row.status)}</span>}
                  <ChevronRight className="h-4 w-4 text-muted" />
                  </Link>
                </li>
              )
            )}
          </ul>
        )}
      </div>

      <Sheet
        open={creating}
        title={tab === 'issues' ? 'Report an issue' : 'Add a fuel report'}
        onClose={() => {
          setCreating(false);
          setFormDirty(false);
        }}
        confirmClose={formDirty ? 'Discard this report?' : undefined}
      >
        {tab === 'issues' ? (
          <IssueForm
            onDirtyChange={setFormDirty}
            onSaved={(_id, warn) => {
              setCreating(false);
              toast.show('Report sent. Dispatch can see it now.');
              setWarning(warn ?? null);
              void reload();
            }}
          />
        ) : (
          <FuelForm
            onDirtyChange={setFormDirty}
            onSaved={(_id, warn) => {
              setCreating(false);
              toast.show('Fuel report saved.');
              setWarning(warn ?? null);
              void reload();
            }}
          />
        )}
      </Sheet>
    </div>
  );
}
