import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';

type Tone = 'success' | 'info';
type Toast = { id: number; message: string; tone: Tone };
type ShowOptions = { tone?: Tone; /** A short buzz on phones that support it. Default: on for success. */ vibrate?: boolean };

type ToastValue = { show: (message: string, options?: ShowOptions) => void };

const ToastContext = createContext<ToastValue | undefined>(undefined);

/** Confirms what just happened. Without a provider (e.g. outside the standard shell) it does nothing. */
export function useToast(): ToastValue {
  return useContext(ToastContext) ?? { show: () => undefined };
}

const DURATION_MS = 4500;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [shown, setShown] = useState(false);
  const counter = useRef(0);

  const show = useCallback((message: string, options: ShowOptions = {}) => {
    const tone = options.tone ?? 'success';
    if (options.vibrate ?? tone === 'success') {
      try {
        navigator.vibrate?.(40);
      } catch {
        // Some browsers throw when vibration is blocked; the banner is enough.
      }
    }
    counter.current += 1;
    setToast({ id: counter.current, message, tone });
  }, []);

  // Slide in, wait, slide out, then drop the toast.
  useEffect(() => {
    if (!toast) return;
    const raf = requestAnimationFrame(() => setShown(true));
    const hide = setTimeout(() => setShown(false), DURATION_MS);
    const drop = setTimeout(() => setToast((t) => (t?.id === toast.id ? null : t)), DURATION_MS + 250);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(hide);
      clearTimeout(drop);
    };
  }, [toast]);

  const value = useMemo(() => ({ show }), [show]);
  const Icon = toast?.tone === 'info' ? Info : CheckCircle2;

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex justify-center px-3 pt-[calc(0.75rem+env(safe-area-inset-top))] lg:pl-64" aria-live="polite" role="status">
        {toast && (
          <div
            key={toast.id}
            className={`pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border border-accent/40 bg-sheet px-4 py-3 shadow-xl transition-all duration-200 ease-out motion-reduce:transition-none ${
              shown ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0 motion-reduce:translate-y-0'
            }`}
          >
            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-sm font-semibold text-ink">{toast.message}</p>
            <button
              type="button"
              onClick={() => {
                setShown(false);
                setToast(null);
              }}
              aria-label="Dismiss"
              className="-m-1 shrink-0 rounded-lg p-1 text-muted hover:bg-card hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
