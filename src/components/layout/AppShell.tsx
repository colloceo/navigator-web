import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { ClipboardList, CloudOff, LayoutDashboard, MessagesSquare, Package, UserRound, Wallet } from 'lucide-react';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { DriverWorkProvider, useDriverWork } from '../../contexts/DriverWorkContext';
import { useOnline } from '../../hooks/useOnline';
import { useQueueSync } from '../../services/statusQueue';
import { useMarketplaceRider } from '../../experiences/marketplace/api';
import { APP_VERSION_LABEL } from '../../utils/appVersion';
import { Avatar } from '../ui/Avatar';
import { ToastProvider } from '../ui/Toast';
import { InstallBanner } from './InstallBanner';
import { OnlineToggle } from '../OnlineToggle';

const TABS = [
  { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { to: '/orders', label: 'Orders', icon: Package },
  { to: '/reports', label: 'Reports', icon: ClipboardList },
  { to: '/chat', label: 'Chat', icon: MessagesSquare },
  { to: '/account', label: 'Account', icon: UserRound },
];

// Riders of a marketplace also see what they earn and the cash they hold.
const EARNINGS_TAB = { to: '/earnings', label: 'Earn', icon: Wallet };

export function AppShell() {
  return (
    <DriverWorkProvider>
      <ToastProvider>
        <Shell />
      </ToastProvider>
    </DriverWorkProvider>
  );
}

/** What each tab is waiting on: offers to answer on Orders, unread messages on Chat. */
function useTabCounts(): Record<string, number> {
  const { groups, chatUnread } = useDriverWork();
  return { '/orders': groups?.respond.length ?? 0, '/chat': chatUnread };
}

function countLabel(to: string, count: number) {
  return to === '/orders'
    ? `${count} ${count === 1 ? 'order needs' : 'orders need'} your response`
    : `${count} unread ${count === 1 ? 'message' : 'messages'}`;
}

function CountBadge({ to, count, className = '' }: { to: string; count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span className={`min-w-[20px] rounded-full bg-bad px-1.5 text-center text-xs font-bold leading-5 text-white dark:text-[#1a0007] ${className}`}>
      <span aria-hidden="true">{count > 9 ? '9+' : count}</span>
      <span className="sr-only">{countLabel(to, count)}</span>
    </span>
  );
}

/**
 * Says the phone has no signal, on every tab screen. Order and chat screens hide the tab bar and
 * show their own note, and the phone dashboard says it inside its drawer, so on phones it only shows
 * over the tab bar of the other tabs; desktop shows it everywhere.
 */
function NoSignalBar({ withTabBar }: { withTabBar: boolean }) {
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      className={`fixed inset-x-0 z-20 justify-center px-3 lg:bottom-4 lg:left-64 lg:flex ${withTabBar ? 'bottom-[calc(4.25rem+env(safe-area-inset-bottom))] flex' : 'hidden'}`}
    >
      <p className="flex w-full max-w-md items-center gap-2 rounded-lg border border-warn/40 bg-sheet px-3 py-2 text-sm font-semibold text-warn shadow-md">
        <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        No signal. Updates are saved and sent when it returns.
      </p>
    </div>
  );
}

/** Sends status changes saved with no signal once it returns, then refreshes the orders. */
function QueueSync() {
  const api = useApi();
  const { driver } = useAuth();
  const { orders } = useDriverWork();
  useQueueSync(api, driver?.id, () => void orders.reload(true));
  return null;
}

function Shell() {
  const { driver } = useAuth();
  const counts = useTabCounts();
  const location = useLocation();
  const online = useOnline();
  const marketplaceRider = useMarketplaceRider();
  const tabs = marketplaceRider ? [...TABS.slice(0, 4), EARNINGS_TAB, ...TABS.slice(4)] : TABS;
  // Full-screen pages (an order, a conversation) hide the tab bar on phones, as in the app.
  const immersive = /^\/(orders|chat|reports)\/[^/]+/.test(location.pathname);
  // The dashboard map is already sized to the screen; extra desktop padding made it scroll.
  // Map pages: the map fills the screen on desktop, with a card floating over it.
  const fullHeight = location.pathname === '/dashboard' || /^\/orders\/[^/]+$/.test(location.pathname);

  return (
    <div className="flex min-h-[100dvh] bg-bg">
      <aside className="sticky top-0 hidden h-[100dvh] w-64 shrink-0 flex-col border-r border-line bg-sheet lg:flex">
        <div className="flex items-center gap-3 px-5 py-5">
          <img src="/brand/drive-mark.png" alt="" className="h-8 w-8" />
          <div>
            <p className="text-[15px] font-bold leading-tight text-ink">Silica Drive</p>
            <p className="text-xs text-muted">Driver</p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {tabs.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${isActive ? 'bg-accent/15 text-accent' : 'text-ink2 hover:bg-card hover:text-ink'}`
              }
            >
              <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              <span className="flex-1">{label}</span>
              <CountBadge to={to} count={counts[to] ?? 0} />
            </NavLink>
          ))}
        </nav>
        <div className="space-y-3 border-t border-line p-4">
          <div className="flex items-center gap-3">
            <Avatar name={driver?.name} src={driver?.photo_url ?? driver?.avatar_url} online={driver?.online} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{driver?.name ?? 'Driver'}</p>
              <p className="truncate text-xs text-muted">{driver?.phone ?? driver?.email}</p>
            </div>
          </div>
          <OnlineToggle />
          <p className="text-xs text-muted">Silica Drive {APP_VERSION_LABEL}</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <main className={`mx-auto w-full flex-1 ${fullHeight ? 'max-w-none' : 'max-w-5xl'} ${immersive ? '' : `${online || fullHeight ? 'pb-[calc(4rem+env(safe-area-inset-bottom))]' : 'pb-[calc(7.5rem+env(safe-area-inset-bottom))]'} ${fullHeight ? 'lg:pb-0' : 'lg:pb-8'}`}`}>
          <Outlet />
        </main>
      </div>

      {!immersive && (
        <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-sheet/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          <div className={`grid h-16 ${tabs.length === 6 ? 'grid-cols-6' : 'grid-cols-5'}`}>
            {tabs.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => `flex flex-col items-center justify-center gap-1 text-[12px] font-semibold ${isActive ? 'text-accent' : 'text-muted'}`}
              >
                <span className="relative">
                  <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
                  <CountBadge to={to} count={counts[to] ?? 0} className="absolute -right-3 -top-1.5" />
                </span>
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
      <NoSignalBar withTabBar={!immersive && location.pathname !== '/dashboard'} />
      <InstallBanner />
      <QueueSync />
    </div>
  );
}

/** Page heading used by the tab screens. */
export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3 px-4 pb-3 pt-[calc(1rem+env(safe-area-inset-top))] lg:px-8 lg:pt-8">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-ink2">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
