import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { LoadingSpinner } from './components/ui/LoadingSpinner';
import { AppearanceProvider } from './contexts/AppearanceContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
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
import { OrderDetailPage } from './pages/orders/OrderDetailPage';
import { OrderSectionPage } from './pages/orders/OrderSectionPage';
import { OrdersPage } from './pages/orders/OrdersPage';
import { ReportDetailPage } from './pages/reports/ReportDetailPage';
import { ReportsPage } from './pages/reports/ReportsPage';

function RequireDriver() {
  const { isSignedIn } = useAuth();
  const { permission } = useDriverLocation();
  if (!isSignedIn) return <Navigate to="/welcome" replace />;
  // Like the app, location comes first: the map, tracking and ETAs all depend on it.
  if (permission === 'unknown') return <LoadingSpinner className="min-h-[100dvh]" />;
  if (permission !== 'granted') return <LocationPermissionPage />;
  return <Outlet />;
}

function GuestOnly() {
  const { isSignedIn } = useAuth();
  return isSignedIn ? <Navigate to="/dashboard" replace /> : <Outlet />;
}

export default function App() {
  return (
    <AppearanceProvider>
      <AuthProvider>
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
                  </Route>
                </Route>
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </BrowserRouter>
          </RealtimeProvider>
        </LocationProvider>
      </AuthProvider>
    </AppearanceProvider>
  );
}
