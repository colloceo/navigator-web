import { useCallback, useMemo, useRef, useState, type FormEvent } from 'react';
import { Bell, Building2, Camera, Check, ChevronRight, ExternalLink, Loader2, LogOut, Monitor, Moon, Sun, Trash2, Truck } from 'lucide-react';
import { PageHeader } from '../../components/layout/AppShell';
import { Avatar } from '../../components/ui/Avatar';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Sheet } from '../../components/ui/Sheet';
import { StatTile } from '../../components/ui/StatTile';
import { useStatusQueue } from '../../services/statusQueue';
import { useAppearance, type ThemeMode } from '../../contexts/AppearanceContext';
import { ProgressSummary } from '../../components/ProgressSummary';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { useExperience } from '../../contexts/ExperienceContext';
import { useDriverOrders } from '../../hooks/useDriverOrders';
import { useDriverPush } from '../../hooks/useDriverPush';
import { useResource } from '../../hooks/useResource';
import { asList } from '../../services/api';
import { uploadBase64 } from '../../services/files';
import type { Driver, Organization, Vehicle } from '../../types';
import { APP_VERSION_LABEL } from '../../utils/appVersion';
import { config } from '../../utils/config';
import { money } from '../../utils/format';
import { photoToBase64 } from '../../utils/image';
import { isFinishedOrder } from '../../utils/orderGroups';
import { formatDuration } from '../../utils/route';
import { storage } from '../../utils/storage';

const THEMES: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: 'light', label: 'Light', icon: Sun },
  { mode: 'dark', label: 'Dark', icon: Moon },
  { mode: 'system', label: 'Device', icon: Monitor },
];

type Field = 'name' | 'email' | 'phone';
const FIELD_LABEL: Record<Field, string> = { name: 'Name', email: 'Email', phone: 'Phone number' };

export function AccountPage() {
  const { driver, signOut, reloadDriver } = useAuth();
  const api = useApi();
  const { mode, setMode } = useAppearance();
  const push = useDriverPush();
  const [switching, setSwitching] = useState(false);
  const [editing, setEditing] = useState<Field | null>(null);
  const [editDirty, setEditDirty] = useState(false);
  const [photoSheet, setPhotoSheet] = useState(false);
  // This page is shared with the TinyDrop interface; the progress summary is for the standard one.
  const standard = useExperience().experience.id === 'standard';

  // The app reads the driver's own current organisation (a driver token can't list /organizations).
  const loadOrg = useCallback(
    (signal: AbortSignal) =>
      api<Organization>(`drivers/${driver?.id}/current-organization`, { signal }).catch(() => api<Organization>('organizations/current', { signal })),
    [api, driver?.id]
  );
  const { data: org } = useResource(loadOrg, [loadOrg]);
  // Updates saved with no signal belong to this driver: signing out leaves them until the next sign in.
  const { items: unsent } = useStatusQueue();
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const vehicle = driver?.vehicle && typeof driver.vehicle === 'object' ? (driver.vehicle as Vehicle) : null;
  const vehicleName = vehicle ? vehicle.name || [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(' ') || 'Vehicle' : null;

  const clearCache = () => {
    if (!window.confirm('Clear saved data on this device? You stay signed in; saved report photos and settings are removed.')) return;
    const keep = { token: storage.getString('driver_token'), driver: storage.getMap('driver') };
    storage.clearStore();
    if (keep.token) storage.setString('driver_token', keep.token);
    if (keep.driver) storage.setMap('driver', keep.driver);
    window.location.reload();
  };

  return (
    <div>
      <PageHeader title="Account" />
      <div className="grid px-4 pb-6 lg:grid-cols-2 lg:gap-4 lg:px-8">
        <div className="[&>*:last-child]:border-b lg:space-y-4 lg:[&>*:last-child]:border-b">
          <section className="section-card flex items-center gap-4 p-4">
            <button type="button" onClick={() => setPhotoSheet(true)} aria-label="Change profile photo" className="relative shrink-0">
              <Avatar name={driver?.name} src={driver?.photo_url ?? driver?.avatar_url} online={driver?.online} size="lg" />
              <span className="absolute -bottom-1 -right-1 rounded-full border-2 border-sheet bg-accent p-1 text-on-accent">
                <Camera className="h-3 w-3" />
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-bold text-ink">{driver?.name ?? 'Driver'}</p>
              {driver?.phone && <p className="truncate text-sm text-ink2">{driver.phone}</p>}
              {(driver?.company_name || org?.name) && <p className="truncate text-xs text-muted">{driver?.company_name || org?.name}</p>}
            </div>
            <button type="button" className="-mr-2 min-h-[44px] rounded-lg px-2 text-sm font-semibold text-accent hover:bg-card" onClick={() => setEditing('name')}>
              Edit
            </button>
          </section>

          {standard ? <ProgressSummary /> : <TodaySection />}

          <section className="section-card divide-y divide-line">
            <h2 className="px-4 pb-2 pt-4 text-sm font-semibold text-ink">Personal information</h2>
            {(['name', 'email', 'phone'] as Field[]).map((f) => (
              <Row key={f} label={FIELD_LABEL[f]} value={(driver?.[f] as string | null | undefined) || 'Not set'} onClick={() => setEditing(f)} />
            ))}
          </section>
        </div>

        <div className="lg:space-y-4">
          <section className="section-card divide-y divide-line">
            <h2 className="px-4 pb-2 pt-4 text-sm font-semibold text-ink">Preferences</h2>
            <Row icon={<Building2 className="h-5 w-5" />} label="Organisation" value={org?.name ?? '…'} onClick={() => setSwitching(true)} action="Switch" />
            <div className="flex items-center gap-3 px-4 py-3">
              <Truck className="h-5 w-5 text-muted" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted">Vehicle</p>
                <p className="truncate text-sm font-semibold text-ink">{vehicleName ?? 'No vehicle assigned'}</p>
                {vehicle?.plate_number && <p className="font-mono text-xs text-ink2">{vehicle.plate_number}</p>}
              </div>
            </div>
            <div className="p-4">
              <p className="mb-2.5 text-xs text-muted">Appearance</p>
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
            </div>
          </section>

          <section className="section-card divide-y divide-line">
            <h2 className="px-4 pb-2 pt-4 text-sm font-semibold text-ink">Notifications</h2>
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <Bell className="h-4 w-4 shrink-0 text-muted" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">Push alerts for new deliveries</p>
                  <p className="text-xs text-muted">
                    {push.state === 'denied'
                      ? 'Blocked in browser settings.'
                      : push.state === 'unavailable'
                        ? 'Not available on this device.'
                        : push.state === 'on'
                          ? "On. You'll get alerts even when the app is in the background."
                          : 'Off. Turn on to get alerts for new or updated jobs.'}
                  </p>
                  {push.error && (
                    <div className="mt-1.5">
                      <ErrorNote message={push.error} compact />
                    </div>
                  )}
                </div>
              </div>
              {push.state === 'on' || push.state === 'off' ? (
                <button
                  type="button"
                  disabled={push.busy}
                  onClick={() => (push.state === 'on' ? void push.disable() : void push.enable())}
                  className={`min-h-[44px] shrink-0 rounded-lg px-3.5 text-sm font-semibold transition lg:min-h-[36px] lg:text-xs ${
                    push.state === 'on'
                      ? 'border border-line bg-card text-ink'
                      : 'bg-accent text-on-accent'
                  }`}
                >
                  {push.busy ? 'Saving…' : push.state === 'on' ? 'Turn off' : 'Turn on'}
                </button>
              ) : null}
            </div>
          </section>

          <section className="section-card divide-y divide-line">
            <h2 className="px-4 pb-2 pt-4 text-sm font-semibold text-ink">Support</h2>
            <LinkRow href={config('TERMS_URL', 'https://silica.ke/terms')} label="Terms of service" />
            <LinkRow href={config('PRIVACY_URL', 'https://silica.ke/privacy')} label="Privacy policy" />
            <button type="button" onClick={clearCache} className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm text-ink hover:bg-card/60">
              <Trash2 className="h-4 w-4 text-muted" />
              <span className="flex-1">Clear cache</span>
            </button>
          </section>

          <section className="py-4 text-xs leading-5 text-muted lg:rounded-xl lg:border lg:border-line lg:bg-card/50 lg:p-4 lg:text-sm lg:text-ink2">
            <p className="font-semibold text-ink2 lg:text-ink">Using Silica Drive in a browser</p>
            <p className="mt-0.5">Your location is only shared while this page is open. For background tracking and job alerts, use the Silica Drive phone app.</p>
          </section>

          {confirmSignOut ? (
            <div role="alertdialog" aria-label="Sign out with unsent updates" className="mt-2 rounded-lg border border-warn/30 bg-warn/10 p-3 lg:mt-0">
              <p className="text-sm font-semibold text-warn">
                {unsent.length === 1 ? '1 update hasn’t been sent yet.' : `${unsent.length} updates haven’t been sent yet.`}
              </p>
              <p className="mt-0.5 text-sm text-ink2">They stay on this phone and send the next time you sign in here.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" className="btn-quiet" onClick={() => setConfirmSignOut(false)} autoFocus>
                  Stay signed in
                </button>
                <button type="button" className="btn-danger" onClick={signOut}>
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn-danger mt-2 w-full py-3 lg:mt-0" onClick={() => (unsent.length ? setConfirmSignOut(true) : signOut())}>
              <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
            </button>
          )}
          <p className="mt-4 text-center text-xs text-muted lg:mt-0">Silica Drive {APP_VERSION_LABEL}</p>
        </div>
      </div>

      <Sheet
        open={!!editing}
        title={editing ? `Edit ${FIELD_LABEL[editing].toLowerCase()}` : ''}
        onClose={() => {
          setEditing(null);
          setEditDirty(false);
        }}
        confirmClose={editDirty ? 'Discard your change?' : undefined}
      >
        {editing && (
          <EditField
            field={editing}
            onDirty={setEditDirty}
            onDone={() => {
              setEditing(null);
              setEditDirty(false);
            }}
          />
        )}
      </Sheet>

      <Sheet open={photoSheet} title="Profile photo" onClose={() => setPhotoSheet(false)}>
        {photoSheet && <PhotoEditor onDone={() => setPhotoSheet(false)} />}
      </Sheet>

      <Sheet open={switching} title="Switch organisation" onClose={() => setSwitching(false)}>
        {switching && (
          <OrgSwitcher
            currentId={org?.id}
            onSwitched={async () => {
              await reloadDriver().catch(() => undefined);
              window.location.assign('/dashboard');
            }}
          />
        )}
      </Sheet>
    </div>
  );
}

/** The TinyDrop interface's Today numbers (the standard one shows ProgressSummary instead). */
function TodaySection() {
  const { driver } = useAuth();
  const { data: orders } = useDriverOrders({ pollMs: 60000 });
  const stats = useMemo(() => {
    const active = (orders?.active ?? []).filter((o) => !isFinishedOrder(o));
    const remaining = active.reduce((sum, o) => sum + (Number(o.time) || 0), 0);
    return { active: active.length, remaining };
  }, [orders]);
  const earned = driver?.today_earnings != null && driver.today_earnings !== '' ? money(driver.today_earnings, driver.currency) : 'None yet';
  return (
    <section className="section-card p-4">
      <h2 className="mb-3 text-sm font-semibold text-ink">Today</h2>
      <dl className="grid grid-cols-3 gap-2">
        <StatTile label="Active orders" value={String(stats.active)} />
        <StatTile label="Earned" value={earned} />
        <StatTile label="Time left" value={stats.remaining ? formatDuration(stats.remaining) : 'None'} />
      </dl>
    </section>
  );
}

function Row({ label, value, onClick, icon, action }: { label: string; value: string; onClick: () => void; icon?: React.ReactNode; action?: string }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-card/60">
      {icon && <span className="text-muted">{icon}</span>}
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted">{label}</p>
        <p className="truncate text-sm font-semibold text-ink">{value}</p>
      </div>
      {action ? <span className="text-sm font-semibold text-accent">{action}</span> : <ChevronRight className="h-4 w-4 text-muted" />}
    </button>
  );
}

function LinkRow({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-3.5 text-sm text-ink hover:bg-card/60">
      <span className="flex-1">{label}</span>
      <ExternalLink className="h-4 w-4 text-muted" />
    </a>
  );
}

function EditField({ field, onDone, onDirty }: { field: Field; onDone: () => void; onDirty: (dirty: boolean) => void }) {
  const { driver, updateDriver } = useAuth();
  const api = useApi();
  const initial = (driver?.[field] as string | null | undefined) ?? '';
  const [value, setValueState] = useState(initial);
  const setValue = (next: string) => {
    setValueState(next);
    onDirty(next !== initial);
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    let next = value.trim();
    if (field === 'phone') next = next ? `+${next.replace(/[^\d]/g, '')}` : '';
    if (field === 'name' && !next) return setError('Enter your name.');
    if (field === 'email' && next && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) return setError('Enter a valid email.');
    if (field === 'phone' && next.length < 8) return setError('Enter the number with its country code, e.g. +254…');
    setBusy(true);
    setError(null);
    try {
      const saved = await api<Driver>(`drivers/${driver?.id}`, { method: 'PUT', body: { [field]: next } });
      updateDriver(saved?.id ? saved : { ...driver!, [field]: next });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="edit-field" className="label">
          {FIELD_LABEL[field]}
        </label>
        <input
          id="edit-field"
          className="field"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          type={field === 'email' ? 'email' : field === 'phone' ? 'tel' : 'text'}
          inputMode={field === 'phone' ? 'tel' : field === 'email' ? 'email' : 'text'}
          autoComplete={field === 'phone' ? 'tel' : field}
          placeholder={field === 'phone' ? '+254 7XX XXX XXX' : undefined}
          autoFocus
        />
        {field === 'phone' && <p className="mt-1.5 text-xs text-muted">Include the country code. This is the number you sign in with.</p>}
      </div>
      {error && <ErrorNote message={error} />}
      <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
      </button>
    </form>
  );
}

function PhotoEditor({ onDone }: { onDone: () => void }) {
  const { driver, token, updateDriver } = useAuth();
  const api = useApi();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async (kind: 'upload' | 'remove', file?: File | null) => {
    if (!driver) return;
    setBusy(kind);
    setError(null);
    try {
      let photo: string | null = null;
      if (kind === 'upload') {
        if (!file) return;
        const data = await photoToBase64(file, 800);
        photo = (await uploadBase64(token, data, { file_name: `driver-${Date.now()}.jpg`, subject_id: driver.id, subject_type: 'driver', type: 'photo' })).id;
      }
      const saved = await api<Driver>(`drivers/${driver.id}`, { method: 'PUT', body: { photo } });
      updateDriver(saved?.id ? saved : driver);
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-center py-2">
        <Avatar name={driver?.name} src={driver?.photo_url ?? driver?.avatar_url} size="lg" />
      </div>
      <input ref={ref} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => save('upload', e.target.files?.[0]).finally(() => (e.target.value = ''))} />
      {error && <ErrorNote message={error} />}
      <button type="button" className="btn-primary w-full py-3" disabled={!!busy} onClick={() => ref.current?.click()}>
        {busy === 'upload' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />} Take or choose a photo
      </button>
      <button type="button" className="btn-quiet w-full py-3" disabled={!!busy} onClick={() => save('remove')}>
        {busy === 'remove' && <Loader2 className="h-4 w-4 animate-spin" />} Remove photo
      </button>
    </div>
  );
}

function OrgSwitcher({ currentId, onSwitched }: { currentId?: string; onSwitched: () => void }) {
  const api = useApi();
  const { driver } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback((signal: AbortSignal) => api(`drivers/${driver?.id}/organizations`, { signal }).then((r) => asList<Organization>(r)), [api, driver?.id]);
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
