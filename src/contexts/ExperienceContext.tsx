import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { request } from '../services/api';
import { storage } from '../utils/storage';
import { EXPERIENCES, type Experience, type ExperienceId } from '../experiences/registry';
import { useAuth } from './AuthContext';

/** What the TinyDrop interface needs from the server (GET /tinydrop/v1/driver/app-config). */
export type TinyDropConfig = {
  interface: 'tinydrop';
  school?: { name?: string | null; phone?: string | null } | null;
  features: { checklist: boolean; sweep: boolean; no_show_reason: boolean; pin_length: number; arrive_radius_m: number; card_boarding?: boolean };
  checklist: { key: string; label: string }[];
  quick_replies: { key: string; text: string }[];
  push: { enabled: boolean; public_key: string | null };
};

type ExperienceValue = {
  experience: Experience;
  /** False until the organisation's choice is known (a cached choice counts). */
  ready: boolean;
  tinydrop: TinyDropConfig | null;
  refresh: () => Promise<void>;
};

const ExperienceContext = createContext<ExperienceValue | undefined>(undefined);

export const TINYDROP_BASE = '/api/tinydrop/v1';

type Cached = { id: ExperienceId; tinydrop: TinyDropConfig | null };

/**
 * Resolves which interface the driver's organisation chose. Organisations without an extension
 * that offers one (a 404, or no answer) get the standard app. The last answer is cached per driver,
 * so the app opens straight into the right interface and re-checks in the background.
 */
export function ExperienceProvider({ children }: { children: ReactNode }) {
  const { driver, token, isSignedIn } = useAuth();
  const cacheKey = driver?.id ? `experience:${driver.id}:${driver.company ?? ''}` : null;
  const [state, setState] = useState<Cached | null>(() => (cacheKey ? storage.getMap<Cached>(cacheKey) : null));

  const refresh = useCallback(async () => {
    if (!isSignedIn || !token || !cacheKey) return;
    let next: Cached = { id: 'standard', tinydrop: null };
    try {
      const res = await request<{ interface?: string } & Partial<TinyDropConfig>>('driver/app-config', { token, base: TINYDROP_BASE });
      if (res?.interface === 'tinydrop') next = { id: 'tinydrop', tinydrop: res as TinyDropConfig };
    } catch (err) {
      // Offline: keep the last known choice rather than bouncing the driver between interfaces.
      if ((err as { offline?: boolean })?.offline && state) return;
    }
    storage.setMap(cacheKey, next);
    setState(next);
  }, [isSignedIn, token, cacheKey, state]);

  useEffect(() => {
    if (!cacheKey) {
      setState(null);
      return;
    }
    setState(storage.getMap<Cached>(cacheKey));
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  const value = useMemo<ExperienceValue>(
    () => ({
      experience: EXPERIENCES[state?.id ?? 'standard'],
      ready: !isSignedIn || state !== null,
      tinydrop: state?.tinydrop ?? null,
      refresh,
    }),
    [state, isSignedIn, refresh]
  );

  return <ExperienceContext.Provider value={value}>{children}</ExperienceContext.Provider>;
}

export function useExperience() {
  const ctx = useContext(ExperienceContext);
  if (!ctx) throw new Error('useExperience must be used within ExperienceProvider');
  return ctx;
}
