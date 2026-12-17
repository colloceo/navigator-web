import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { ClipboardList, LayoutDashboard, MessagesSquare, Package, UserRound, Wallet } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useMarketplaceRider } from '../../experiences/marketplace/api';
import { APP_VERSION_LABEL } from '../../utils/appVersion';
import { Avatar } from '../ui/Avatar';
import { InstallBanner } from './InstallBanner';
import { OnlineToggle } from '../OnlineToggle';

const TABS = [
  { to: '/dashboard', label: 'Dash', icon: LayoutDashboard },
  { to: '/orders', label: 'Orders', icon: Package },
  { to: '/reports', label: 'Reports', icon: ClipboardList },
  { to: '/chat', label: 'Chat', icon: MessagesSquare },
  { to: '/account', label: 'Account', icon: UserRound },
];

// Riders of a marketplace also see what they earn and the cash they hold.
const EARNINGS_TAB = { to: '/earnings', label: 'Earn', icon: Wallet };

export function AppShell() {
  const { driver } = useAuth();
  const location = useLocation();
  const marketplaceRider = useMarketplaceRider();
  const tabs = marketplaceRider ? [...TABS.slice(0, 4), EARNINGS_TAB, ...TABS.slice(4)] : TABS;
  // Full-screen pages (an order, a conversation) hide the tab bar on phones, as in the app.
  const immersive = /^\/(orders|chat|reports)\/[^/]+/.test(location.pathname);
  // The dashboard map is already sized to the screen; extra desktop padding made it scroll.
  const fullHeight = location.pathname === '/dashboard';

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
              <Icon className="h-[18px] w-[18px]" />
              {label === 'Dash' ? 'Dashboard' : label}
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
          <p className="text-[11px] text-muted">Silica Drive {APP_VERSION_LABEL}</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <main className={`mx-auto w-full flex-1 ${fullHeight ? 'max-w-none' : 'max-w-5xl'} ${immersive ? '' : `pb-[calc(4.5rem+env(safe-area-inset-bottom))] ${fullHeight ? 'lg:pb-0' : 'lg:pb-8'}`}`}>
          <Outlet />
        </main>
      </div>

      {!immersive && (
        <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-sheet/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          <div className={`grid ${tabs.length === 6 ? 'grid-cols-6' : 'grid-cols-5'}`}>
            {tabs.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => `flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold ${isActive ? 'text-accent' : 'text-muted'}`}
              >
                <Icon className="h-[22px] w-[22px]" />
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
      <InstallBanner />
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
