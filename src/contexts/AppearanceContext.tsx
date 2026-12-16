import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { storage } from '../utils/storage';

export type ThemeMode = 'dark' | 'light' | 'system';

type AppearanceContextValue = {
  mode: ThemeMode;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
};

const AppearanceContext = createContext<AppearanceContextValue | undefined>(undefined);

function resolveIsDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

export const AppearanceProvider = ({ children }: { children: React.ReactNode }) => {
  // No saved choice: follow the device (light when it has no preference). index.html applies the same rule before load.
  const [mode, setModeState] = useState<ThemeMode>(() => (storage.getString('appearance') as ThemeMode) || 'system');
  const [isDark, setIsDark] = useState<boolean>(() => resolveIsDark((storage.getString('appearance') as ThemeMode) || 'system'));

  const applyTheme = useCallback((nextMode: ThemeMode) => {
    const dark = resolveIsDark(nextMode);
    setIsDark(dark);
    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    root.style.colorScheme = dark ? 'dark' : 'light';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', dark ? '#080B12' : '#E9EDF4');
    }
  }, []);

  useEffect(() => {
    applyTheme(mode);
    if (mode !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [mode, applyTheme]);

  const setMode = useCallback((next: ThemeMode) => {
    storage.setString('appearance', next);
    setModeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setMode(isDark ? 'light' : 'dark');
  }, [isDark, setMode]);

  return (
    <AppearanceContext.Provider value={{ mode, isDark, setMode, toggleTheme }}>
      {children}
    </AppearanceContext.Provider>
  );
};

export function useAppearance() {
  const ctx = useContext(AppearanceContext);
  if (!ctx) throw new Error('useAppearance must be used within AppearanceProvider');
  return ctx;
}
