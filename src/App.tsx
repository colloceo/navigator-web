import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { AppearanceProvider } from './contexts/AppearanceContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { usePresence } from './hooks/usePresence';
import { AccountPage } from './pages/account/AccountPage';
import { SignInPage } from './pages/auth/SignInPage';
import { WelcomePage } from './pages/auth/WelcomePage';
import { ChatListPage } from './pages/chat/ChatListPage';
import { ChatThreadPage } from './pages/chat/ChatThreadPage';
import { OrderDetailPage } from './pages/orders/OrderDetailPage';
import { OrdersPage } from './pages/orders/OrdersPage';
import { ReportsPage } from './pages/reports/ReportsPage';

function RequireDriver() {
  const { isSignedIn } = useAuth();
  usePresence(isSignedIn);
  return isSignedIn ? <Outlet /> : <Navigate to="/welcome" replace />;
}

function GuestOnly() {
  const { isSignedIn } = useAuth();
  return isSignedIn ? <Navigate to="/orders" replace /> : <Outlet />;
}

export default function App() {
  return (
    <AppearanceProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<GuestOnly />}>
              <Route path="/welcome" element={<WelcomePage />} />
              <Route path="/sign-in" element={<SignInPage />} />
            </Route>
            <Route element={<RequireDriver />}>
              <Route element={<AppShell />}>
                <Route path="/orders" element={<OrdersPage />} />
                <Route path="/orders/:id" element={<OrderDetailPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/chat" element={<ChatListPage />} />
                <Route path="/chat/:id" element={<ChatThreadPage />} />
                <Route path="/account" element={<AccountPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/orders" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </AppearanceProvider>
  );
}
