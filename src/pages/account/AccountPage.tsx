import { useCallback, useState } from 'react';
import { Building2, Check, Loader2, LogOut, Mail, Monitor, Moon, Phone, Sun, Truck } from 'lucide-react';
import { PageHeader } from '../../components/layout/AppShell';
import { OnlineToggle } from '../../components/OnlineToggle';
import { Avatar } from '../../components/ui/Avatar';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Sheet } from '../../components/ui/Sheet';
import { useAppearance, type ThemeMode } from '../../contexts/AppearanceContext';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { useResource } from '../../hooks/useResource';
import { asList } from '../../services/api';
import type { Organization, Vehicle } from '../../types';
import { APP_VERSION_LABEL } from '../../utils/appVersion';

const THEMES: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: 'light', label: 'Light', icon: Sun },
  { mode: 'dark', label: 'Dark', icon: Moon },
  { mode: 'system', label: 'Device', icon: Monitor },
];

export function AccountPage() {
  const { driver, signOut, reloadDriver } = useAuth();
  const api = useApi();
  const { mode, setMode } = useAppearance();
  const [switching, setSwitching] = useState(false);

  // A driver token can read organizations/current and drivers/{id}/organizations, not /organizations.
  const loadOrg = useCallback((signal: AbortSignal) => api<Organization>('organizations/current', { signal }), [api]);
  const { data: org } = useResource(loadOrg, [loadOrg]);

  const vehicle = driver?.vehicle && typeof driver.vehicle === 'object' ? (driver.vehicle as Vehicle) : null;
  const vehicleName = vehicle ? vehicle.name || [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(' ') || 'Vehicle' : null;

  return (
    <div>
      <PageHeader title="Account" />
      <div className="space-y-4 px-4 lg:px-8">
        <section className="panel flex items-center gap-4 p-4">
          <Avatar name={driver?.name} src={driver?.photo_url ?? driver?.avatar_url} online={driver?.online} size="lg" />
          <div className="min-w-0">
            <p className="truncate text-lg font-bold text-ink">{driver?.name ?? 'Driver'}</p>
            {driver?.phone && (
              <p className="flex items-center gap-1.5 truncate text-sm text-ink2">
                <Phone className="h-3.5 w-3.5" /> {driver.phone}
              </p>
            )}
            {driver?.email && (
              <p className="flex items-center gap-1.5 truncate text-sm text-ink2">
                <Mail className="h-3.5 w-3.5" /> {driver.email}
              </p>
            )}
          </div>
        </section>

        <section className="lg:hidden">
          <OnlineToggle />
        </section>

        <section className="panel divide-y divide-line">
          <div className="flex items-center gap-3 p-4">
            <Building2 className="h-5 w-5 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">Organisation</p>
              <p className="truncate text-sm font-semibold text-ink">{org?.name ?? '…'}</p>
            </div>
            <button type="button" className="text-sm font-semibold text-accent" onClick={() => setSwitching(true)}>
              Switch
            </button>
          </div>
          <div className="flex items-center gap-3 p-4">
            <Truck className="h-5 w-5 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">Vehicle</p>
              <p className="truncate text-sm font-semibold text-ink">{vehicleName ?? 'No vehicle assigned'}</p>
              {vehicle?.plate_number && <p className="font-mono text-xs text-ink2">{vehicle.plate_number}</p>}
            </div>
          </div>
        </section>

        <section className="panel p-4">
          <p className="mb-3 text-sm font-semibold text-ink">Appearance</p>
          <div className="grid grid-cols-3 gap-2">
            {THEMES.map(({ mode: m, label, icon: Icon }) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={`flex flex-col items-center gap-1.5 rounded-lg border py-3 text-xs font-semibold ${mode === m ? 'border-accent bg-accent/10 text-accent' : 'border-line text-ink2 hover:text-ink'}`}
              >
                <Icon className="h-5 w-5" />
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-line bg-card/50 p-4 text-sm text-ink2">
          <p className="font-semibold text-ink">Using Silica Drive in a browser</p>
          <p className="mt-1">
            Your location is only shared while this page is open. For background tracking and job alerts, use the Silica Drive phone app.
          </p>
        </section>

        <button type="button" className="btn-danger w-full py-3" onClick={signOut}>
          <LogOut className="h-4 w-4" /> Sign out
        </button>
        <p className="pb-4 text-center text-[11px] text-muted">Silica Drive {APP_VERSION_LABEL}</p>
      </div>

      <Sheet open={switching} title="Switch organisation" onClose={() => setSwitching(false)}>
        {switching && (
          <OrgSwitcher
            currentId={org?.id}
            onSwitched={async () => {
              await reloadDriver().catch(() => undefined);
              window.location.assign('/orders');
            }}
          />
        )}
      </Sheet>
    </div>
  );
}

function OrgSwitcher({ currentId, onSwitched }: { currentId?: string; onSwitched: () => void }) {
  const api = useApi();
  const { driver } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    (signal: AbortSignal) => api(`drivers/${driver?.id}/organizations`, { signal }).then((r) => asList<Organization>(r)),
    [api, driver?.id]
  );
  const { data, loading, error: loadError } = useResource(load, [load]);

  const choose = async (orgId: string) => {
    if (orgId === currentId) return;
    setBusy(orgId);
    setError(null);
    try {
      await api(`drivers/${driver?.id}/switch-organization`, { method: 'POST', body: { next: orgId } });
      onSwitched();
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  };

  if (loading && !data) return <Loader2 className="mx-auto h-6 w-6 animate-spin text-accent" />;
  return (
    <div className="space-y-2">
      {(loadError || error) && <ErrorNote message={(error ?? loadError)!} />}
      {(data ?? []).map((o) => (
        <button
          key={o.id}
          type="button"
          disabled={!!busy}
          onClick={() => choose(o.id)}
          className="flex w-full items-center gap-3 rounded-xl border border-line bg-raised p-4 text-left hover:border-accent"
        >
          <Building2 className="h-5 w-5 text-muted" />
          <span className="flex-1 text-sm font-semibold text-ink">{o.name}</span>
          {busy === o.id ? <Loader2 className="h-4 w-4 animate-spin text-accent" /> : o.id === currentId ? <Check className="h-4 w-4 text-accent" /> : null}
        </button>
      ))}
    </div>
  );
}
