import { useEffect, useRef, useState } from 'react';
import { Delete, HeartPulse } from 'lucide-react';
import { Sheet } from '../../../components/ui/Sheet';
import { SignaturePad, type SignaturePadHandle } from '../../../components/SignaturePad';
import { useExperience } from '../../../contexts/ExperienceContext';
import { firstName, gateName, type TdStop, type TdTrip } from '../api';
import { useOfflineQueue } from '../offlineQueue';
import { useVoice } from '../voice';

type Mode = 'code' | 'sign' | 'absent';

/** What happened at the gate, for the trip screen to show and read out. */
export type HandoverResult = {
  /** The server's trip, or null when the handover was saved with no signal. */
  trip: TdTrip | null;
  names: string[];
  method: string;
  queued: boolean;
  /** Set when a code saved with no signal turned out not to match. */
  warning?: string;
};

const NOT_HERE_REASONS = ['No one came to the gate', 'Parent said the child is not riding', 'Gate locked, no answer', 'Child refused to board'];

/** Big-digit keypad: thumbs, gloves and a moving bus. */
function Keypad({ length, value, onChange, shake }: { length: number; value: string; onChange: (v: string) => void; shake: boolean }) {
  const press = (d: string) => value.length < length && onChange(value + d);
  return (
    <div>
      <div className={`flex justify-center gap-2.5 ${shake ? 'td-shake' : ''}`} aria-live="polite" aria-label={`${value.length} of ${length} digits entered`}>
        {Array.from({ length }).map((_, i) => (
          <div key={i} className={`td-display flex h-16 w-14 items-center justify-center rounded-xl border-2 text-[34px] ${value[i] ? 'border-black bg-accent text-black' : 'border-line'}`}>
            {value[i] ?? ''}
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" onClick={() => press(d)} className="td-display h-16 rounded-xl border border-line bg-raised text-[28px] active:bg-accent active:text-black">
            {d}
          </button>
        ))}
        <span />
        <button type="button" onClick={() => press('0')} className="td-display h-16 rounded-xl border border-line bg-raised text-[28px] active:bg-accent active:text-black">
          0
        </button>
        <button type="button" aria-label="Delete last digit" onClick={() => onChange(value.slice(0, -1))} className="flex h-16 items-center justify-center rounded-xl border border-line bg-raised">
          <Delete className="h-7 w-7" />
        </button>
      </div>
    </div>
  );
}

/**
 * Handing children over at a home gate: the family's code (default), the parent's signature,
 * or "not here" with a reason. Siblings at the gate are selected together.
 */
export function HandoverSheet({ trip, stop, open, onClose, onDone }: { trip: TdTrip; stop: TdStop; open: boolean; onClose: () => void; onDone: (result: HandoverResult) => void }) {
  const queue = useOfflineQueue();
  const { say } = useVoice();
  const { tinydrop } = useExperience();
  const pinLength = tinydrop?.features.pin_length ?? 4;
  const pending = stop.students.filter((s) => s.status === 'pending');
  const [selected, setSelected] = useState<string[]>(() => pending.map((s) => s.student_uuid));
  const [mode, setMode] = useState<Mode>('code');
  const [pin, setPin] = useState('');
  const [shake, setShake] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signed, setSigned] = useState(false);
  const pad = useRef<SignaturePadHandle>(null);

  useEffect(() => {
    if (open) {
      setSelected(pending.map((s) => s.student_uuid));
      setMode('code');
      setPin('');
      setReason('');
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stop.uuid]);

  const confirm = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    const handed = pending.filter((s) => selected.includes(s.student_uuid)).map((s) => firstName(s.full_name));
    try {
      const res = await queue.send('confirm', trip, stop, { ...body, student_uuids: selected });
      navigator.vibrate?.(80);
      onDone(
        res.status === 'sent'
          ? { trip: res.trip, names: handed, method: String(body.method), queued: false, warning: res.warning }
          : { trip: null, names: handed, method: String(body.method), queued: true }
      );
    } catch (err) {
      const message = (err as Error).message;
      const wrongCode = body.method === 'pin' && /pin/i.test(message);
      setError(wrongCode ? "That code doesn't match. Ask the parent to read it again from their TinyDrop app." : message);
      if (wrongCode) say('Code did not match. Try again.', { interrupt: true });
      if (body.method === 'pin') {
        setShake(true);
        navigator.vibrate?.([60, 40, 60]);
        setTimeout(() => {
          setShake(false);
          setPin('');
        }, 380);
      }
    } finally {
      setBusy(false);
    }
  };

  // The code is checked as soon as the last digit goes in.
  useEffect(() => {
    if (mode === 'code' && pin.length === pinLength && !busy) void confirm({ method: 'pin', pin });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  const names = pending.filter((s) => selected.includes(s.student_uuid)).map((s) => firstName(s.full_name));

  return (
    <Sheet open={open} title={`Hand over at ${gateName(stop.label)}`} onClose={onClose}>
      {pending.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Children being handed over">
          {pending.map((s) => {
            const on = selected.includes(s.student_uuid);
            return (
              <button
                key={s.student_uuid}
                type="button"
                aria-pressed={on}
                onClick={() => setSelected((prev) => (on ? prev.filter((x) => x !== s.student_uuid) : [...prev, s.student_uuid]))}
                className={`min-h-[44px] rounded-full border-2 px-4 text-[15px] font-bold ${on ? 'border-black bg-black text-white' : 'border-line text-ink2'}`}
              >
                {firstName(s.full_name)}
              </button>
            );
          })}
        </div>
      )}
      {pending.some((s) => s.medical_notes) && (
        <p className="mb-4 flex items-start gap-2 rounded-xl bg-bad/10 p-3 text-[14px] font-semibold text-bad">
          <HeartPulse className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {pending
            .filter((s) => s.medical_notes)
            .map((s) => `${firstName(s.full_name)}: ${s.medical_notes}`)
            .join('. ')}
        </p>
      )}

      <div role="tablist" aria-label="How the parent confirms" className="mb-4 grid grid-cols-3 gap-1 rounded-xl border border-line p-1">
        {(
          [
            ['code', 'Code'],
            ['sign', 'Signature'],
            ['absent', 'Not here'],
          ] as [Mode, string][]
        ).map(([m, label]) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`min-h-[44px] rounded-lg text-[15px] font-bold ${mode === m ? 'bg-black text-white' : 'text-ink2'}`}>
            {label}
          </button>
        ))}
      </div>

      {selected.length === 0 && <p className="text-[15px] text-bad">Choose at least one child.</p>}

      {mode === 'code' && selected.length > 0 && (
        <div>
          <p className="mb-3 text-center text-[16px]">Ask the parent for the {pinLength}-digit code for {names.join(' and ')}.</p>
          {!queue.online && (
            <p className="mb-3 rounded-xl bg-black p-3 text-center text-[14px] font-semibold text-accent">
              No signal. The code is saved and checked when signal returns. If the parent is unsure, take a signature instead.
            </p>
          )}
          <Keypad length={pinLength} value={pin} onChange={setPin} shake={shake} />
        </div>
      )}

      {mode === 'sign' && selected.length > 0 && (
        <div>
          <p className="mb-3 text-[16px]">The parent signs here to receive {names.join(' and ')}.</p>
          <SignaturePad ref={pad} onChange={(empty) => setSigned(!empty)} />
          <div className="mt-2 flex justify-between">
            <button type="button" className="btn-quiet" onClick={() => pad.current?.clear()}>
              Clear
            </button>
          </div>
          <button type="button" disabled={!signed || busy} onClick={() => confirm({ method: 'signature', signature: pad.current?.toPng() })} className="btn-primary mt-4 min-h-[56px] w-full text-[17px]">
            {busy ? 'Saving the handover' : 'Confirm with signature'}
          </button>
        </div>
      )}

      {mode === 'absent' && selected.length > 0 && (
        <div>
          <p className="mb-3 text-[16px]">Tell the school why {names.join(' and ')} {names.length > 1 ? 'are' : 'is'} not getting on. The family is told straight away.</p>
          <div className="grid gap-2">
            {NOT_HERE_REASONS.map((r) => (
              <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)} className={`min-h-[48px] rounded-xl border-2 px-4 text-left text-[15px] font-semibold ${reason === r ? 'border-black bg-accent text-black' : 'border-line'}`}>
                {r}
              </button>
            ))}
          </div>
          <input className="field mt-2" placeholder="Or type the reason" value={NOT_HERE_REASONS.includes(reason) ? '' : reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
          <button type="button" disabled={(tinydrop?.features.no_show_reason && !reason.trim()) || busy} onClick={() => confirm({ method: 'no_show', notes: reason.trim() })} className="btn-danger mt-4 min-h-[56px] w-full text-[17px]">
            {busy ? 'Saving' : 'Mark not here and move on'}
          </button>
        </div>
      )}

      {error && <p className="mt-3 text-center text-[15px] font-semibold text-bad">{error}</p>}
    </Sheet>
  );
}

/** At school: one confirmation for everyone getting off (pickup) or on (drop-off), with an optional signature. */
export function SchoolHandoverSheet({ trip, stop, open, onClose, onDone }: { trip: TdTrip; stop: TdStop; open: boolean; onClose: () => void; onDone: (result: HandoverResult) => void }) {
  const queue = useOfflineQueue();
  const pad = useRef<SignaturePadHandle>(null);
  const [signed, setSigned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pickup = trip.direction === 'pickup';

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      const signature = signed ? pad.current?.toPng() : null;
      const method = signature ? 'signature' : 'school_batch';
      const res = await queue.send('confirm', trip, stop, { method, signature, notes: pickup ? 'Received by the duty teacher' : 'Boarded at school' });
      onDone(res.status === 'sent' ? { trip: res.trip, names: [], method, queued: false } : { trip: null, names: [], method, queued: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} title={pickup ? 'Hand over at school' : 'Children boarding at school'} onClose={onClose}>
      <p className="text-[16px]">{pickup ? 'The duty teacher signs to receive every child on the bus.' : 'Confirm every child on today’s list has boarded.'} The signature is optional.</p>
      <div className="mt-3">
        <SignaturePad ref={pad} onChange={(empty) => setSigned(!empty)} />
      </div>
      {error && <p className="mt-3 text-[15px] font-semibold text-bad">{error}</p>}
      <button type="button" disabled={busy} onClick={confirm} className="btn-primary mt-4 min-h-[56px] w-full text-[17px]">
        {busy ? 'Saving' : pickup ? 'All children handed over' : 'All children on board'}
      </button>
    </Sheet>
  );
}
