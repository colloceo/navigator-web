import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { LoadingSpinner } from './components/ui/LoadingSpinner';
import { AppearanceProvider } from './contexts/AppearanceContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ExperienceProvider, useExperience } from './contexts/ExperienceContext';
import { LocationProvider, useDriverLocation } from './contexts/LocationContext';
import { RealtimeProvider } from './contexts/RealtimeContext';
import { AccountPage } from './pages/account/AccountPage';
import { CreateAccountPage } from './pages/auth/CreateAccountPage';
import { LocationPermissionPage } from './pages/auth/LocationPermissionPage';
import { SignInPage } from './pages/auth/SignInPage';
import { WelcomePage } from './pages/auth/WelcomePage';
import { ChatListPage } from './pages/chat/ChatListPage';
import { ChatThreadPage } from './pages/chat/ChatThreadPage';
import { CreateChatPage } from './pages/chat/CreateChatPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { CashPage } from './pages/earnings/CashPage';
import { EarningsPage } from './pages/earnings/EarningsPage';
import { OrderDetailPage } from './pages/orders/OrderDetailPage';
import { OrderSectionPage } from './pages/orders/OrderSectionPage';
import { OrdersPage } from './pages/orders/OrdersPage';
import { ReportDetailPage } from './pages/reports/ReportDetailPage';
import { ReportsPage } from './pages/reports/ReportsPage';

// The TinyDrop school-bus interface loads only for drivers whose organisation chose it.
const TinyDropShell = lazy(() => import('./experiences/tinydrop/TinyDropShell').then((m) => ({ default: m.TinyDropShell })));
const TdToday = lazy(() => import('./experiences/tinydrop/pages/TodayPage').then((m) => ({ default: m.TodayPage })));
const TdTrip = lazy(() => import('./experiences/tinydrop/pages/TripPage').then((m) => ({ default: m.TripPage })));
const TdMessages = lazy(() => import('./experiences/tinydrop/pages/MessagesPages').then((m) => ({ default: m.MessagesPage })));
const TdThread = lazy(() => import('./experiences/tinydrop/pages/MessagesPages').then((m) => ({ default: m.ThreadPage })));
const TdReport = lazy(() => import('./experiences/tinydrop/pages/ReportPage').then((m) => ({ default: m.ReportPage })));
const TdAlerts = lazy(() => import('./experiences/tinydrop/pages/AlertsPage').then((m) => ({ default: m.AlertsPage })));

function RequireDriver() {
  const { isSignedIn } = useAuth();
  const { permission } = useDriverLocation();
  if (!isSignedIn) return <Navigate to="/welcome" replace />;
  // Like the app, location comes first: the map, tracking and ETAs all depend on it.
  if (permission === 'unknown') return <LoadingSpinner className="min-h-[100dvh]" />;
  if (permission !== 'granted') return <LocationPermissionPage />;
  return <ExperienceGate />;
}

/** Sends the driver to the interface their organisation chose, and keeps them inside it. */
function ExperienceGate() {
  const { experience, ready } = useExperience();
  const { pathname } = useLocation();
  if (!ready) return <LoadingSpinner className="min-h-[100dvh]" />;
  if (!experience.owns(pathname)) return <Navigate to={experience.home} replace />;
  return (
    <Suspense fallback={<LoadingSpinner className="min-h-[100dvh]" />}>
      <Outlet />
    </Suspense>
  );
}

function GuestOnly() {
  const { isSignedIn } = useAuth();
  return isSignedIn ? <Navigate to="/dashboard" replace /> : <Outlet />;
}

export default function App() {
  return (
    <AppearanceProvider>
      <AuthProvider>
        <ExperienceProvider>
        <LocationProvider>
          <RealtimeProvider>
            <BrowserRouter>
              <Routes>
                <Route element={<GuestOnly />}>
                  <Route path="/welcome" element={<WelcomePage />} />
                  <Route path="/sign-in" element={<SignInPage />} />
                  <Route path="/create-account" element={<CreateAccountPage />} />
                </Route>
                <Route element={<RequireDriver />}>
                  <Route element={<AppShell />}>
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/orders" element={<OrdersPage />} />
                    <Route path="/orders/:id" element={<OrderDetailPage />} />
                    <Route path="/orders/:id/:section" element={<OrderSectionPage />} />
                    <Route path="/reports" element={<ReportsPage />} />
                    <Route path="/reports/:kind/:id" element={<ReportDetailPage />} />
                    <Route path="/chat" element={<ChatListPage />} />
                    <Route path="/chat/new" element={<CreateChatPage />} />
                    <Route path="/chat/:id" element={<ChatThreadPage />} />
                    <Route path="/account" element={<AccountPage />} />
      <Route path="/earnings" element={<EarningsPage />} />
      <Route path="/cash" element={<CashPage />} />
                  </Route>
                  <Route path="/school" element={<TinyDropShell />}>
                    <Route index element={<TdToday />} />
                    <Route path="trips/:id" element={<TdTrip />} />
                    <Route path="messages" element={<TdMessages />} />
                    <Route path="messages/:tripId" element={<TdMessages />} />
                    <Route path="messages/:tripId/:studentId" element={<TdThread />} />
                    <Route path="report" element={<TdReport />} />
                    <Route path="alerts" element={<TdAlerts />} />
                    <Route path="account" element={<AccountPage />} />
                  </Route>
                </Route>
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </BrowserRouter>
          </RealtimeProvider>
        </LocationProvider>
        </ExperienceProvider>
      </AuthProvider>
    </AppearanceProvider>
  );
}
