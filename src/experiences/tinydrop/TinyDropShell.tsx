import './theme.css';
import 'leaflet/dist/leaflet.css';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, CalendarClock, MessageSquareText, TriangleAlert, UserRound } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useExperience } from '../../contexts/ExperienceContext';
import { useRealtime } from '../../contexts/RealtimeContext';
import { useAlerts, useTodayTrips } from './hooks';
import { OfflineQueueProvider, SyncStrip } from './offlineQueue';
import type { TdAlert, TdTrip } from './api';

type ShellValue = {
  trips: TdTrip[] | null;
  /** The trip the driver is on now, or the next one today. */
  active: TdTrip | null;
  reloadTrips: () => Promise<void>;
  alerts: ReturnType<typeof useAlerts>;
};

const ShellContext = createContext<ShellValue | undefined>(undefined);

export function useShell() {
  const ctx = useContext(ShellContext);
  if (!ctx) throw new Error('useShell must be used inside the TinyDrop shell');
  return ctx;
}

const TABS = [
  { to: '/school', label: 'Today', icon: CalendarClock, end: true },
  { to: '/school/messages', label: 'Messages', icon: MessageSquareText },
  { to: '/school/report', label: 'Report', icon: TriangleAlert },
  { to: '/school/alerts', label: 'Alerts', icon: Bell },
  { to: '/school/account', label: 'Account', icon: UserRound },
];

function pickActive(trips: TdTrip[] | null) {
  if (!trips?.length) return null;
  return trips.find((t) => t.status === 'in_progress') ?? trips.find((t) => t.status === 'scheduled') ?? null;
}

function AlertBanner({ alert, onOpen, onClose }: { alert: TdAlert; onOpen: () => void; onClose: () => void }) {
  useEffect(() => {
    if (alert.urgent) navigator.vibrate?.([250, 100, 250]);
    const t = setTimeout(onClose, alert.urgent ? 12000 : 7000);
    return () => clearTimeout(t);
  }, [alert, onClose]);
  const tone = alert.tone === 'alert' ? 'bg-bad text-white' : 'bg-black text-white';
  return (
    <div role="alert" className={`td-rise fixed inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top))] z-[60] mx-auto max-w-lg rounded-2xl ${tone} p-4 shadow-2xl`}>
      <div className="flex items-start gap-3">
        <span className="mt-1 h-3 w-3 shrink-0 rounded-sm bg-accent" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-bold leading-snug">{alert.title}</p>
          <p className="mt-0.5 text-[15px] leading-snug opacity-90">{alert.body}</p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={onOpen} className="min-h-[44px] flex-1 rounded-xl bg-accent px-4 text-[15px] font-bold text-black">
          Open
        </button>
        <button type="button" onClick={onClose} className="min-h-[44px] rounded-xl px-4 text-[15px] font-semibold text-white/90">
          Dismiss
        </button>
      </div>
    </div>
  );
}

export function TinyDropShell() {
  const { driver } = useAuth();
  const { tinydrop } = useExperience();
  const { connected } = useRealtime();
  const navigate = useNavigate();
  const location = useLocation();
  const { trips, reload } = useTodayTrips();
  const alerts = useAlerts();
  const immersive = /^\/school\/trips\/[^/]+/.test(location.pathname) || /^\/school\/messages\/./.test(location.pathname);

  // A tapped notification on an already-open app asks to go to its screen.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => e.data?.type === 'tinydrop-open' && e.data.url && navigate(e.data.url);
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
  }, [navigate]);

  const value: ShellValue = { trips, active: pickActive(trips), reloadTrips: reload, alerts };

  return (
    <ShellContext.Provider value={value}>
      <OfflineQueueProvider>
        <div className="theme-tinydrop flex min-h-[100dvh] flex-col bg-bg text-ink">
          {!immersive && (
            <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-sheet px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 flex-col justify-center rounded-lg bg-accent px-1.5" aria-hidden="true">
                  <span className="h-1.5 rounded-sm bg-black" />
                </span>
                <div className="min-w-0">
                  <p className="td-display truncate text-[17px] leading-tight">{tinydrop?.school?.name ?? 'School bus'}</p>
                  <p className="flex items-center gap-1.5 text-[13px] text-muted">
                    <span className={`h-2 w-2 rounded-full ${driver?.online ? 'bg-ok' : 'bg-muted'}`} aria-hidden="true" />
                    {driver?.online ? 'Online' : 'Offline'}
                    {!connected && <span>, live updates paused</span>}
                  </p>
                </div>
              </div>
              <NavLink to="/school/account" aria-label="Account" className="flex h-11 w-11 items-center justify-center rounded-full border border-line">
                <UserRound className="h-5 w-5" />
              </NavLink>
            </header>
          )}
          {!immersive && (
            <div className="sticky top-[calc(4.25rem+env(safe-area-inset-top))] z-20">
              <SyncStrip />
            </div>
          )}

          <main className={`mx-auto w-full max-w-2xl flex-1 ${immersive ? '' : 'pb-[calc(5rem+env(safe-area-inset-bottom))]'}`}>
            <Outlet />
          </main>

          {!immersive && (
            <nav aria-label="TinyDrop" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-sheet pb-[env(safe-area-inset-bottom)]">
              <div className="mx-auto grid max-w-2xl grid-cols-5">
                {TABS.map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) => `relative flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-bold sm:text-[13px] ${isActive ? 'text-ink' : 'text-muted'}`}
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && <span className="absolute inset-x-6 top-0 h-1 rounded-b bg-accent" aria-hidden="true" />}
                        <span className="relative">
                          <Icon className="h-6 w-6" />
                          {label === 'Alerts' && alerts.unread > 0 && (
                            <span className="absolute -right-2.5 -top-1.5 min-w-[20px] rounded-full bg-bad px-1.5 text-center text-[11px] font-bold leading-5 text-white">
                              {alerts.unread > 9 ? '9+' : alerts.unread}
                            </span>
                          )}
                        </span>
                        {label}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </nav>
          )}

          {alerts.fresh && (
            <AlertBanner
              alert={alerts.fresh}
              onOpen={() => {
                const a = alerts.fresh!;
                alerts.dismissFresh();
                void alerts.markRead([a.id]);
                navigate(a.url || '/school');
              }}
              onClose={alerts.dismissFresh}
            />
          )}
        </div>
      </OfflineQueueProvider>
    </ShellContext.Provider>
  );
}

export function TdPageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 px-4 pb-2 pt-5">
      <div className="min-w-0">
        <h1 className="td-display text-[26px] leading-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-[15px] text-ink2">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
