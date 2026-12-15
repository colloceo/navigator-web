import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { request, setUnauthorizedHandler } from '../services/api';
import { storage } from '../utils/storage';
import type { Driver } from '../types';

export type LoginMethod = 'email' | 'phone';
export type OtpChannel = 'sms' | 'email';

type AuthConfig = { loginMethods: LoginMethod[] };

// What the server allows when it has no drivers/auth-config yet (same fallback as the phone app).
const AUTH_CONFIG_FALLBACK: AuthConfig = { loginMethods: ['phone'] };

type AuthContextValue = {
  driver: Driver | null;
  token: string | null;
  isSignedIn: boolean;
  authConfig: AuthConfig;
  /** Sends a one-time code. Resolves with the channel the server actually used. */
  requestCode: (identity: string) => Promise<OtpChannel>;
  verifyCode: (identity: string, code: string) => Promise<Driver>;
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
    request<{ loginMethods?: LoginMethod[] }>('drivers/auth-config')
      .then((res) => {
        const methods = Array.isArray(res?.loginMethods) ? res.loginMethods.filter((m) => m === 'email' || m === 'phone') : [];
        if (alive && methods.length) setAuthConfig({ loginMethods: methods });
      })
      .catch(() => undefined);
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
      storage.setString(TOKEN_KEY, res.token);
      setToken(res.token);
      updateDriver(res);
      return res;
    },
    [updateDriver]
  );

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
      requestCode,
      verifyCode,
      reloadDriver,
      updateDriver,
      signOut,
    }),
    [driver, token, authConfig, requestCode, verifyCode, reloadDriver, updateDriver, signOut]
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
