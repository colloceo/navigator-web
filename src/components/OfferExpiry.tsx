import { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';
import type { Order } from '../types';
import { offerExpiry } from '../utils/orderGroups';

/** Seconds left until `deadline` (never below 0), refreshed every second while mounted. */
export function useSecondsLeft(deadline: Date | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [deadline?.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!deadline) return null;
  return Math.max(0, Math.round((deadline.getTime() - now) / 1000));
}

function label(seconds: number) {
  if (seconds <= 0) return 'Offer expired';
  if (seconds >= 3600) return `Expires in ${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`;
  if (seconds >= 600) return `Expires in ${Math.ceil(seconds / 60)} min`;
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return `Expires in ${m}:${s}`;
}

/** How long the driver has to answer an offer. Shows nothing when the server gives no deadline. */
export function OfferExpiry({ order, className = '' }: { order: Order; className?: string }) {
  const seconds = useSecondsLeft(offerExpiry(order));
  if (seconds == null) return null;
  const tone = seconds <= 0 ? 'text-bad' : seconds < 60 ? 'text-bad' : 'text-warn';
  return (
    <p className={`flex items-center gap-1.5 text-xs font-semibold tabular-nums ${tone} ${className}`} role="timer" aria-live="off">
      <Timer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {label(seconds)}
    </p>
  );
}

/** True once the offer's deadline has passed. */
export function useOfferExpired(order: Order | null): boolean {
  const seconds = useSecondsLeft(order ? offerExpiry(order) : null);
  return seconds === 0;
}
