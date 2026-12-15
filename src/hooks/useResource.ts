import { useCallback, useEffect, useRef, useState } from 'react';

/** Loads something once (and again on reload or when `key` changes), keeping the last good value on refresh. */
export function useResource<T>(loader: (signal: AbortSignal) => Promise<T>, key: unknown[], options: { pollMs?: number; enabled?: boolean } = {}) {
  const { pollMs, enabled = true } = options;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(async (quiet = false) => {
    controller.current?.abort();
    const ctrl = new AbortController();
    controller.current = ctrl;
    if (!quiet) setLoading(true);
    try {
      const next = await loaderRef.current(ctrl.signal);
      if (ctrl.signal.aborted) return;
      setData(next);
      setError(null);
    } catch (err) {
      if (ctrl.signal.aborted || (err as Error)?.name === 'AbortError') return;
      setError((err as Error)?.message || 'Something went wrong.');
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, key);

  useEffect(() => {
    if (!enabled) return;
    void load();
    return () => controller.current?.abort();
  }, [load, enabled]);

  useEffect(() => {
    if (!enabled || !pollMs) return;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, pollMs);
    return () => clearInterval(id);
  }, [load, pollMs, enabled]);

  return { data, error, loading, reload: load, setData };
}
