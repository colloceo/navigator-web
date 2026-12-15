import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { request, setUnauthorizedHandler } from '../services/api';
import { storage } from '../utils/storage';
import type { Driver } from '../types';

export type LoginMethod = 'email' | 'phone';
export type OtpChannel = 'sms' | 'email';

export type AuthConfig = {
  loginMethods: LoginMethod[];
  selfSignup: { enabled: boolean; method: 'invite' | 'button'; requiresDocuments: boolean; requiredDocuments: string[] };
};

// What the server allows when it has no drivers/auth-config yet (same fallback as the phone app).
const AUTH_CONFIG_FALLBACK: AuthConfig = {
  loginMethods: ['phone'],
  selfSignup: { enabled: false, method: 'invite', requiresDocuments: false, requiredDocuments: [] },
};

type AuthContextValue = {
  driver: Driver | null;
  token: string | null;
  isSignedIn: boolean;
  authConfig: AuthConfig;
  /** False until the server's auth settings have been fetched (or the fetch failed). */
  authConfigReady: boolean;
  /** Sends a one-time code. Resolves with the channel the server actually used. */
  requestCode: (identity: string) => Promise<OtpChannel>;
  verifyCode: (identity: string, code: string) => Promise<Driver>;
  /** Starts a session from a driver record that carries a token (sign-in or sign-up). */
  startSession: (driver: Driver) => void;
  reloadDriver: () => Promise<Driver | null>;
  updateDriver: (next: Driver) => void;
  signOut: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const TOKEN_KEY = 'driver_token';
const DRIVER_KEY = 'driver';

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function normalizePhone(value: string): string {
  const digits = value.replace(/[^\d]/g, '');
  return `+${digits}`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => storage.getString(TOKEN_KEY));
  const [driver, setDriver] = useState<Driver | null>(() => storage.getMap<Driver>(DRIVER_KEY));
  const [authConfig, setAuthConfig] = useState<AuthConfig>(AUTH_CONFIG_FALLBACK);
  const [authConfigReady, setAuthConfigReady] = useState(false);
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const signOut = useCallback(() => {
    storage.removeItem(TOKEN_KEY);
    storage.removeItem(DRIVER_KEY);
    setToken(null);
    setDriver(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(signOut);
    return () => setUnauthorizedHandler(null);
  }, [signOut]);

  useEffect(() => {
    let alive = true;
    request<{ loginMethods?: LoginMethod[]; selfSignup?: Partial<AuthConfig['selfSignup']> }>('drivers/auth-config')
      .then((res) => {
        const methods = Array.isArray(res?.loginMethods) ? res.loginMethods.filter((m) => m === 'email' || m === 'phone') : [];
        if (!alive || !methods.length) return;
        const signup = res?.selfSignup ?? {};
        setAuthConfig({
          loginMethods: methods,
          selfSignup: {
            enabled: !!signup.enabled,
            method: signup.method === 'button' ? 'button' : 'invite',
            requiresDocuments: !!signup.requiresDocuments,
            requiredDocuments: Array.isArray(signup.requiredDocuments) ? signup.requiredDocuments : [],
          },
        });
      })
      .catch(() => undefined)
      .finally(() => alive && setAuthConfigReady(true));
    return () => {
      alive = false;
    };
  }, []);

  const updateDriver = useCallback((next: Driver) => {
    // Only the sign-in response carries the token; later driver responses send it as null.
    const { token: _ignored, ...rest } = next;
    setDriver(rest);
    storage.setMap(DRIVER_KEY, rest);
  }, []);

  const requestCode = useCallback(async (identity: string): Promise<OtpChannel> => {
    const value = identity.trim();
    const body = isEmail(value) ? { identity: value } : { phone: normalizePhone(value) };
    const res = await request<{ method?: string }>('drivers/login-with-sms', { method: 'POST', body });
    return res?.method === 'email' ? 'email' : 'sms';
  }, []);

  const verifyCode = useCallback(
    async (identity: string, code: string): Promise<Driver> => {
      const value = identity.trim();
      const res = await request<Driver>('drivers/verify-code', {
        method: 'POST',
        body: { identity: isEmail(value) ? value : normalizePhone(value), code: code.trim(), for: 'driver_login' },
      });
      if (!res?.id || !res.token) throw new Error('Could not verify that code.');
      startSession(res);
      return res;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [updateDriver]
  );

  function startSession(next: Driver) {
    if (!next.token) return;
    storage.setString(TOKEN_KEY, next.token);
    setToken(next.token);
    updateDriver(next);
  }

  const reloadDriver = useCallback(async () => {
    const current = tokenRef.current;
    const id = driver?.id;
    if (!current || !id) return null;
    const res = await request<Driver>(`drivers/${id}`, { token: current });
    if (res?.id) updateDriver(res);
    return res ?? null;
  }, [driver?.id, updateDriver]);

  const value = useMemo<AuthContextValue>(
    () => ({
      driver,
      token,
      isSignedIn: !!token && !!driver,
      authConfig,
      authConfigReady,
      requestCode,
      verifyCode,
      startSession,
      reloadDriver,
      updateDriver,
      signOut,
    }),
    [driver, token, authConfig, authConfigReady, requestCode, verifyCode, reloadDriver, updateDriver, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

/** API call with the signed-in driver's token. */
export function useApi() {
  const { token } = useAuth();
  return useCallback(
    <T = any,>(path: string, options: Omit<Parameters<typeof request>[1] & object, 'token'> = {}) => request<T>(path, { ...options, token }),
    [token]
  );
}
