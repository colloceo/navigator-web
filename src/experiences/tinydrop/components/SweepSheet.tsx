import { useState } from 'react';
import { Sheet } from '../../../components/ui/Sheet';
import { firstName, useTd, type TdTrip } from '../api';

/**
 * No child left on the bus: the driver walks to the back and confirms every seat is empty.
 * Shown when the last stop is done, and kept up until it is answered.
 */
export function SweepSheet({ trip, open, onDone }: { trip: TdTrip; open: boolean; onDone: (trip: TdTrip) => void }) {
  const td = useTd();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stillOnBoard = trip.direction === 'dropoff' ? trip.stops.flatMap((s) => s.students).filter((s) => s.status === 'boarded') : [];

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await td<{ trip: TdTrip }>(`trips/${trip.public_id}/sweep`, { method: 'POST', body: { confirmed: true } });
      let next = res.trip;
      if (next.status === 'in_progress' && next.pending_students === 0) {
        next = (await td<{ trip: TdTrip }>(`trips/${trip.public_id}/complete`, { method: 'POST', body: {} })).trip;
      }
      onDone(next);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} title="Check the bus is empty" onClose={() => undefined}>
      <p className="td-display text-[22px] leading-tight">Walk to the back of the bus.</p>
      <p className="mt-2 text-[16px] text-ink2">Look under every seat. Children fall asleep and get left behind; this check stops that.</p>
      {stillOnBoard.length > 0 && (
        <p className="mt-3 rounded-xl bg-bad/10 p-3 text-[15px] font-semibold text-bad">
          Still marked on board: {stillOnBoard.map((s) => firstName(s.full_name)).join(', ')}. Hand them over or call the school before you finish.
        </p>
      )}
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={() => setChecked((c) => !c)}
        className={`mt-4 flex min-h-[64px] w-full items-center gap-3 rounded-xl border-2 px-4 text-left text-[17px] font-bold ${checked ? 'border-black bg-accent text-black' : 'border-line'}`}
      >
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-2 border-black ${checked ? 'bg-black text-accent' : ''}`} aria-hidden="true">
          {checked ? '✓' : ''}
        </span>
        Every seat is empty. No child is on the bus.
      </button>
      {error && <p className="mt-3 text-[15px] font-semibold text-bad">{error}</p>}
      <button type="button" disabled={!checked || busy || stillOnBoard.length > 0} onClick={submit} className="mt-4 min-h-[56px] w-full rounded-xl bg-black text-[17px] font-bold text-white disabled:opacity-50">
        {busy ? 'Saving' : 'Finish the trip'}
      </button>
    </Sheet>
  );
}
