import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { Sheet } from '../../../components/ui/Sheet';
import { useExperience } from '../../../contexts/ExperienceContext';
import { useTd, type TdTrip } from '../api';

type Answer = boolean | undefined;

/** The vehicle check before a trip: every item answered, all passing, before the trip can start. */
export function ChecklistSheet({ trip, open, onClose, onDone }: { trip: TdTrip; open: boolean; onClose: () => void; onDone: (trip: TdTrip) => void }) {
  const td = useTd();
  const { tinydrop } = useExperience();
  const items = tinydrop?.checklist ?? [];
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const answered = items.every((i) => answers[i.key] !== undefined);
  const failing = items.filter((i) => answers[i.key] === false);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await td<{ trip: TdTrip }>(`trips/${trip.public_id}/checklist`, {
        method: 'POST',
        body: { items: Object.fromEntries(items.map((i) => [i.key, answers[i.key] === true])), note: note.trim() || null },
      });
      onDone(res.trip);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} title="Vehicle check" onClose={onClose}>
      <p className="text-[15px] text-ink2">Walk round the bus and answer each one. All must pass before the trip can start.</p>
      <ul className="mt-4 divide-y divide-line">
        {items.map((item) => (
          <li key={item.key} className="flex items-center justify-between gap-3 py-3">
            <span className="text-[16px] font-semibold">{item.label}</span>
            <span className="flex shrink-0 gap-2">
              <button
                type="button"
                aria-pressed={answers[item.key] === true}
                aria-label={`${item.label}: yes`}
                onClick={() => setAnswers((a) => ({ ...a, [item.key]: true }))}
                className={`flex h-12 w-14 items-center justify-center rounded-xl border-2 ${answers[item.key] === true ? 'border-ok bg-ok text-white' : 'border-line'}`}
              >
                <Check className="h-6 w-6" />
              </button>
              <button
                type="button"
                aria-pressed={answers[item.key] === false}
                aria-label={`${item.label}: no`}
                onClick={() => setAnswers((a) => ({ ...a, [item.key]: false }))}
                className={`flex h-12 w-14 items-center justify-center rounded-xl border-2 ${answers[item.key] === false ? 'border-bad bg-bad text-white' : 'border-line'}`}
              >
                <X className="h-6 w-6" />
              </button>
            </span>
          </li>
        ))}
      </ul>
      {failing.length > 0 && (
        <div className="mt-3">
          <p className="text-[15px] font-semibold text-bad">
            {failing.map((f) => f.label).join(', ')}: fix it, or tell the school before you set off. The trip can't start until the check passes.
          </p>
          <label className="label mt-3" htmlFor="td-check-note">
            Note for the school
          </label>
          <input id="td-check-note" className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Front left tyre looks low" maxLength={300} />
        </div>
      )}
      {error && <p className="mt-3 text-[15px] text-bad">{error}</p>}
      <button type="button" disabled={!answered || saving} onClick={submit} className="btn-primary mt-5 min-h-[56px] w-full text-[17px]">
        {saving ? 'Saving the check' : failing.length ? 'Save the check' : 'Check passed'}
      </button>
    </Sheet>
  );
}
