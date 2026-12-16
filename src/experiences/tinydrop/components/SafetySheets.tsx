import { useEffect, useRef, useState } from 'react';
import { Phone } from 'lucide-react';
import { Sheet } from '../../../components/ui/Sheet';
import { useDriverLocation } from '../../../contexts/LocationContext';
import { useTd, type TdTrip } from '../api';

const HOLD_MS = 2000;

/** SOS: hold for two seconds so a pocket tap never sends it. The school gets an SMS with the location. */
export function SosSheet({ trip, open, onClose }: { trip: TdTrip; open: boolean; onClose: () => void }) {
  const td = useTd();
  const { position } = useDriverLocation();
  const [note, setNote] = useState('');
  const [holding, setHolding] = useState(false);
  const [sent, setSent] = useState<{ school_phone?: string | null; school_sms?: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (open) {
      setSent(null);
      setError(null);
    }
  }, [open]);

  const send = async () => {
    setHolding(false);
    navigator.vibrate?.([400, 100, 400]);
    try {
      const res = await td(`trips/${trip.public_id}/sos`, { method: 'POST', body: { lat: position?.lat, lng: position?.lng, note: note.trim() || null } });
      setSent(res);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const start = () => {
    setError(null);
    setHolding(true);
    timer.current = setTimeout(send, HOLD_MS);
  };
  const cancel = () => {
    clearTimeout(timer.current);
    setHolding(false);
  };
  const schoolPhone = sent?.school_phone ?? trip.driver_state.school?.phone;

  return (
    <Sheet open={open} title="Emergency" onClose={onClose}>
      {sent ? (
        <div>
          <p className="td-display text-[24px] text-bad">SOS sent</p>
          <p className="mt-2 text-[16px]">The school has your location{sent.school_sms ? ' by SMS' : ''} and it is on their screen. Stay with the children.</p>
          {schoolPhone && (
            <a href={`tel:${schoolPhone}`} className="mt-4 flex min-h-[56px] items-center justify-center gap-2 rounded-xl bg-black text-[17px] font-bold text-white">
              <Phone className="h-5 w-5" aria-hidden="true" /> Call the school
            </a>
          )}
          <a href="tel:999" className="mt-2 flex min-h-[56px] items-center justify-center gap-2 rounded-xl border-2 border-bad text-[17px] font-bold text-bad">
            <Phone className="h-5 w-5" aria-hidden="true" /> Call 999
          </a>
        </div>
      ) : (
        <div>
          <p className="text-[16px]">Use this for an accident, a breakdown in an unsafe place, a medical emergency or a threat. The school gets your location straight away.</p>
          <input className="field mt-3" placeholder="What is happening? (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          <button
            type="button"
            onPointerDown={start}
            onPointerUp={cancel}
            onPointerLeave={cancel}
            onPointerCancel={cancel}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !holding && start()}
            onKeyUp={(e) => (e.key === 'Enter' || e.key === ' ') && cancel()}
            className="relative mt-4 flex min-h-[72px] w-full select-none items-center justify-center overflow-hidden rounded-xl bg-bad text-[19px] font-bold text-white"
          >
            <span className="absolute inset-y-0 left-0 bg-black/25" style={{ width: holding ? '100%' : '0%', transition: holding ? `width ${HOLD_MS}ms linear` : 'none' }} aria-hidden="true" />
            <span className="relative">{holding ? 'Keep holding' : 'Hold to send SOS'}</span>
          </button>
          {error && <p className="mt-3 text-[15px] font-semibold text-bad">{error}</p>}
        </div>
      )}
    </Sheet>
  );
}

const MINUTES = [5, 10, 15, 20, 30, 45];
const REASONS = ['Heavy traffic', 'Road closed', 'Breakdown', 'Late start', 'Weather'];

/** Tells every family still waiting that the bus is late, in one go. */
export function DelaySheet({ trip, open, onClose, onSent }: { trip: TdTrip; open: boolean; onClose: () => void; onSent?: (trip: TdTrip) => void }) {
  const td = useTd();
  const [minutes, setMinutes] = useState(10);
  const [reason, setReason] = useState('Heavy traffic');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDone(null);
      setError(null);
    }
  }, [open]);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await td<{ notified: number; trip: TdTrip }>(`trips/${trip.public_id}/delay`, { method: 'POST', body: { minutes, reason } });
      setDone(res.notified);
      onSent?.(res.trip);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} title="Running late" onClose={onClose}>
      {done !== null ? (
        <div>
          <p className="td-display text-[22px]">Families told</p>
          <p className="mt-2 text-[16px]">{done === 0 ? 'No family is waiting any more on this trip.' : `${done} ${done === 1 ? 'guardian has' : 'guardians have'} been told the bus is about ${minutes} minutes late.`}</p>
          <button type="button" onClick={onClose} className="btn-primary mt-4 min-h-[52px] w-full text-[16px]">
            Back to the trip
          </button>
        </div>
      ) : (
        <div>
          <p className="label">About how late?</p>
          <div className="grid grid-cols-3 gap-2">
            {MINUTES.map((m) => (
              <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)} className={`td-num min-h-[52px] rounded-xl border-2 text-[17px] font-bold ${minutes === m ? 'border-black bg-accent text-black' : 'border-line'}`}>
                {m} min
              </button>
            ))}
          </div>
          <p className="label mt-4">Why?</p>
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => (
              <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)} className={`min-h-[44px] rounded-full border-2 px-4 text-[15px] font-semibold ${reason === r ? 'border-black bg-black text-white' : 'border-line'}`}>
                {r}
              </button>
            ))}
          </div>
          {error && <p className="mt-3 text-[15px] font-semibold text-bad">{error}</p>}
          <button type="button" disabled={busy} onClick={send} className="btn-primary mt-5 min-h-[56px] w-full text-[17px]">
            {busy ? 'Telling families' : `Tell waiting families: ${minutes} min late`}
          </button>
        </div>
      )}
    </Sheet>
  );
}
