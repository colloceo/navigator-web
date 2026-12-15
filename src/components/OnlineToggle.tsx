import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useApi, useAuth } from '../contexts/AuthContext';
import type { Driver } from '../types';

export function OnlineToggle({ compact = false }: { compact?: boolean }) {
  const { driver, updateDriver } = useAuth();
  const api = useApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const online = !!driver?.online;

  const toggle = async () => {
    if (!driver || busy) return;
    setBusy(true);
    setError(null);
    try {
      const next = await api<Driver>(`drivers/${driver.id}/toggle-online`, { method: 'POST', body: { online: !online } });
      updateDriver(next?.id ? next : { ...driver, online: !online });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <button
        type="button"
        role="switch"
        aria-checked={online}
        onClick={toggle}
        disabled={busy}
        className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 ${compact ? 'py-2' : 'py-2.5'} text-sm font-semibold transition-colors ${
          online ? 'border-ok/40 bg-ok/10 text-ok' : 'border-line bg-card text-ink2'
        }`}
      >
        <span className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${online ? 'bg-ok' : 'bg-muted'}`} />
          {online ? 'Online' : 'Offline'}
        </span>
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <span className={`relative h-5 w-9 rounded-full transition-colors ${online ? 'bg-ok' : 'bg-muted/40'}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${online ? 'left-[18px]' : 'left-0.5'}`} />
          </span>
        )}
      </button>
      {error && <p className="mt-1.5 text-xs text-bad">{error}</p>}
    </div>
  );
}
