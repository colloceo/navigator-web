import { useEffect, useMemo, useState } from 'react';
import { Check, HeartPulse, MapPin, Phone, QrCode, Siren, TriangleAlert, UserRoundX, X } from 'lucide-react';
import { Sheet } from '../../../components/ui/Sheet';
import { firstName, timeOf, useTd, type TdHeadcountState, type TdStop, type TdStudent, type TdTrip } from '../api';
import { useOfflineQueue } from '../offlineQueue';
import { useVoice } from '../voice';
import { Avatar } from './Avatar';
import { CardScanner, cardHash, normalizeCardCode } from './CardScanner';

/**
 * Special trips in the driver app:
 *   RollCallCard  the school stop: every child ticked on (or handed back) one by one, or by bus card
 *   VenueCard     a venue: everyone off, then everyone back on (tap or card), staying / collected / can't find
 *   MissingBanner a child who cannot be found, on every bus of the trip
 *   MedicalSheet  the medical & emergency card
 * Every tap is sent through the offline queue, so a roll call in a car park with no signal still counts.
 */

type Done = (trip: TdTrip | null, say?: string) => void;

const STATE_TEXT: Record<string, { text: string; tone: string }> = {
  on: { text: 'On the bus', tone: 'text-ok' },
  off: { text: 'Off the bus', tone: 'text-ink2' },
  staying: { text: 'Staying with a teacher', tone: 'text-ink2' },
  collected: { text: 'Collected', tone: 'text-ink2' },
  missing: { text: "Can't be found", tone: 'text-bad' },
  found: { text: 'Found, not on yet', tone: 'text-warn' },
};

/** Every child of the trip, by student uuid, for photos and medical notes. */
function childIndex(trip: TdTrip) {
  const map = new Map<string, TdStudent>();
  for (const s of trip.stops) for (const st of s.students) if (!map.has(st.student_uuid)) map.set(st.student_uuid, st);
  return map;
}

function useCardMatch(trip: TdTrip) {
  const kids = useMemo(() => childIndex(trip), [trip]);
  return async (text: string) => {
    const hash = await cardHash(text);
    for (const st of kids.values()) if (hash && st.card_hash === hash) return st;
    return null;
  };
}

/** The school stop on a special trip: a roll call, child by child. */
export function RollCallCard({ trip, stop, onDone }: { trip: TdTrip; stop: TdStop; onDone: Done }) {
  const queue = useOfflineQueue();
  const { say } = useVoice();
  const match = useCardMatch(trip);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scan, setScan] = useState(false);
  const [notHere, setNotHere] = useState<TdStudent | null>(null);
  const drop = stop.role === 'drop';
  const pending = stop.students.filter((s) => s.status === 'pending');
  const done = stop.students.filter((s) => ['boarded', 'dropped_off'].includes(s.status)).length;

  const send = async (student: TdStudent, body: Record<string, unknown>, spoken: string) => {
    setBusy(student.student_uuid);
    setError(null);
    try {
      const res = await queue.send('confirm', trip, stop, { student_uuids: [student.student_uuid], ...body });
      onDone(res.status === 'sent' ? res.trip : null, spoken);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const tick = (s: TdStudent) => send(s, { method: 'roll_call' }, `${s.preferred_name || firstName(s.full_name)} ${drop ? 'handed over' : 'on the bus'}.`);

  const onCode = async (text: string) => {
    const kid = await match(text);
    if (!kid) {
      setError("That card isn't for a child on this bus.");
      say("That card isn't for a child on this bus.", { interrupt: true });
      return;
    }
    if (kid.status !== 'pending') {
      say(`${kid.preferred_name || firstName(kid.full_name)} is already ticked.`, { interrupt: true });
      return;
    }
    navigator.vibrate?.(120);
    await send(kid, drop ? { method: 'roll_call' } : { method: 'qr_card', card: normalizeCardCode(text) }, `${kid.preferred_name || firstName(kid.full_name)} on the bus.`);
  };

  return (
    <section className="overflow-hidden rounded-2xl border-2 border-black bg-accent text-black" aria-label="Roll call">
      <div className="px-4 pb-3 pt-3.5">
        <p className="text-[14px] font-bold">{drop ? 'Back at school' : 'Roll call at school'}</p>
        <h2 className="td-display mt-0.5 text-[28px] leading-[1.05]">{trip.school_name ?? 'School'}</h2>
        <p className="td-num mt-1 text-[16px] font-semibold">
          {done} of {stop.students.length} {drop ? 'handed over' : 'on the bus'}
        </p>
      </div>
      {!drop && (
        <div className="border-t border-black/15 bg-sheet px-4 py-3 text-ink">
          <button type="button" onClick={() => setScan((v) => !v)} className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-black text-[16px] font-bold">
            <QrCode className="h-5 w-5" aria-hidden="true" /> {scan ? 'Stop scanning' : 'Scan bus cards'}
          </button>
          {scan && (
            <div className="mt-3 overflow-hidden rounded-xl">
              <CardScanner paused={!!busy} onCode={onCode} />
            </div>
          )}
        </div>
      )}
      <ul className="divide-y divide-black/15 bg-sheet px-4 text-ink" aria-label="Children">
        {stop.students.map((s) => {
          const ok = ['boarded', 'dropped_off'].includes(s.status);
          const gone = ['no_show', 'absent'].includes(s.status);
          return (
            <li key={s.uuid} className="flex items-center gap-3 py-2.5">
              <Avatar name={s.full_name} photoUrl={s.photo_url} size={44} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-[17px] font-bold">
                  {s.full_name}
                  {(s.medical || s.medical_notes) && <HeartPulse className="h-4 w-4 shrink-0 text-bad" aria-label="Has medical notes" />}
                </p>
                <p className={`text-[14px] ${ok ? 'text-ok' : gone ? 'text-bad' : 'text-ink2'}`}>
                  {ok ? (drop ? 'Handed over' : 'On the bus') : gone ? 'Not here' : 'Waiting'}
                  {s.queued ? ', saved, sending when there is signal' : ''}
                </p>
              </div>
              {s.status === 'pending' && (
                <>
                  {!drop && (
                    <button type="button" onClick={() => setNotHere(s)} aria-label={`${firstName(s.full_name)} is not here`} className="flex h-12 w-12 items-center justify-center rounded-xl border border-line">
                      <UserRoundX className="h-5 w-5" />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy === s.student_uuid}
                    onClick={() => tick(s)}
                    aria-label={`${firstName(s.full_name)} ${drop ? 'handed over' : 'is on the bus'}`}
                    className="flex h-12 min-w-[64px] items-center justify-center gap-1 rounded-xl bg-black px-3 text-[15px] font-bold text-accent disabled:opacity-60"
                  >
                    <Check className="h-5 w-5" aria-hidden="true" /> {drop ? 'Off' : 'On'}
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {error && <p className="bg-sheet px-4 pb-3 text-[15px] font-semibold text-bad">{error}</p>}
      {pending.length === 0 && <p className="bg-black px-4 py-3 text-[16px] font-bold text-accent">Everyone is {drop ? 'handed over' : 'ticked'}. {drop ? '' : 'You can set off.'}</p>}

      <Sheet open={!!notHere} title={notHere ? `${firstName(notHere.full_name)} is not here` : ''} onClose={() => setNotHere(null)}>
        <p className="text-[16px]">The family and the school are told that the bus left without {notHere ? firstName(notHere.full_name) : 'them'}.</p>
        <button
          type="button"
          onClick={() => {
            const kid = notHere!;
            setNotHere(null);
            void send(kid, { method: 'no_show', notes: 'Not at school for the special trip roll call' }, `${firstName(kid.full_name)} marked not here.`);
          }}
          className="btn-primary mt-4 min-h-[56px] w-full text-[17px]"
        >
          Leave without {notHere ? firstName(notHere.full_name) : 'them'}
        </button>
      </Sheet>
    </section>
  );
}

/** A venue: count everyone off, then everyone back on before the bus can leave. */
export function VenueCard({ trip, stop, onDone }: { trip: TdTrip; stop: TdStop; onDone: Done }) {
  const queue = useOfflineQueue();
  const { say } = useVoice();
  const match = useCardMatch(trip);
  const kids = useMemo(() => childIndex(trip), [trip]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scan, setScan] = useState(false);
  const [more, setMore] = useState<string | null>(null);
  const [collector, setCollector] = useState('');
  const hc = stop.headcount;
  const arrived = !['pending', 'approaching'].includes(stop.status);
  const end = stop.role === 'arrive';
  const children = hc?.children ?? [];
  const accounted = children.filter((c) => ['on', 'staying', 'collected'].includes(c.state ?? '')).length;
  const everyoneOff = children.length > 0 && children.every((c) => ['off', 'staying', 'collected'].includes(c.state ?? ''));
  const canLeave = !end && children.length > 0 && accounted === children.length;
  // Getting off first at a visit; on the way back the bus is boarding straight away.
  const boarding = stop.role === 'depart' || children.some((c) => c.state === 'on' || c.state === 'missing' || c.state === 'found') || (everyoneOff && !end);

  const post = async (checks: { student_uuid?: string; card?: string; event: string; note?: string }[], spoken?: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await queue.send('headcount', trip, stop, { checks });
      onDone(res.status === 'sent' ? res.trip : null, spoken);
      return true;
    } catch (err) {
      setError((err as Error).message);
      say((err as Error).message, { interrupt: true });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const arrive = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await queue.send('arrive', trip, stop, {});
      onDone(res.status === 'sent' ? res.trip : null, `At ${stop.label}.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await queue.send('leave', trip, stop, {});
      onDone(res.status === 'sent' ? res.trip : null, `Everyone accounted for. Leaving ${stop.label}.`);
    } catch (err) {
      setError((err as Error).message);
      say((err as Error).message, { interrupt: true });
    } finally {
      setBusy(false);
    }
  };

  const onCode = async (text: string) => {
    const kid = await match(text);
    const here = kid && children.find((c) => c.student_uuid === kid.student_uuid);
    if (!kid || !here) {
      setError("That card isn't for a child on this bus.");
      say("That card isn't for a child on this bus.", { interrupt: true });
      return;
    }
    if (here.state === 'on') return;
    navigator.vibrate?.(120);
    await post([{ student_uuid: kid.student_uuid, event: 'on' }], `${kid.preferred_name || firstName(kid.full_name)} on.`);
  };

  const remaining = children.length - accounted;
  return (
    <section className={`overflow-hidden rounded-2xl border-2 ${hc?.missing ? 'border-bad' : 'border-black'} bg-accent text-black`} aria-label="Venue headcount">
      <div className="px-4 pb-3 pt-3.5">
        <p className="text-[14px] font-bold">{stop.role_label ?? 'Visit'}</p>
        <h2 className="td-display mt-0.5 text-[28px] leading-[1.05]">{stop.label}</h2>
        {stop.notes && <p className="mt-1 text-[15px]">{stop.notes}</p>}
        {arrived && hc && (
          <p className="td-num mt-1 text-[17px] font-bold">
            {end || !boarding ? `${hc.off + hc.staying + hc.collected} of ${hc.total} off the bus` : `${hc.on} of ${hc.total - hc.staying - hc.collected} on board`}
            {hc.staying > 0 && `, ${hc.staying} staying`}
            {hc.collected > 0 && `, ${hc.collected} collected`}
          </p>
        )}
      </div>

      {!arrived ? (
        <div className="grid grid-cols-[1fr_auto] gap-2 bg-black p-3">
          <button type="button" disabled={busy} onClick={arrive} className="min-h-[60px] rounded-xl bg-accent text-[18px] font-bold text-black disabled:opacity-60">
            {busy ? 'Saving' : `I'm at ${stop.label}`}
          </button>
          {stop.lat != null && (
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}&travelmode=driving`} target="_blank" rel="noopener noreferrer" aria-label="Directions" className="flex min-h-[60px] w-16 items-center justify-center rounded-xl border-2 border-accent text-accent">
              <MapPin className="h-6 w-6" />
            </a>
          )}
        </div>
      ) : (
        <>
          {!boarding || end ? (
            <div className="bg-black p-3">
              <button
                type="button"
                disabled={busy || everyoneOff}
                onClick={() => post(children.filter((c) => !['off', 'staying', 'collected'].includes(c.state ?? '')).map((c) => ({ student_uuid: c.student_uuid, event: 'off' })), 'Everyone off.')}
                className="min-h-[60px] w-full rounded-xl bg-accent text-[18px] font-bold text-black disabled:opacity-60"
              >
                {everyoneOff ? 'Everyone is off' : `Everyone off (${children.length})`}
              </button>
              {end && <p className="mt-2 text-center text-[14px] text-accent">This is where the trip goes. Counting everyone off finishes this leg.</p>}
            </div>
          ) : (
            <div className="border-t border-black/15 bg-sheet px-4 py-3 text-ink">
              <button type="button" onClick={() => setScan((v) => !v)} className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-black text-[16px] font-bold">
                <QrCode className="h-5 w-5" aria-hidden="true" /> {scan ? 'Stop scanning' : 'Scan bus cards as they get on'}
              </button>
              {scan && (
                <div className="mt-3 overflow-hidden rounded-xl">
                  <CardScanner paused={busy} onCode={onCode} />
                </div>
              )}
            </div>
          )}

          <ul className="divide-y divide-black/15 bg-sheet px-4 text-ink" aria-label="Children">
            {children.map((c) => {
              const kid = kids.get(c.student_uuid);
              const st = STATE_TEXT[c.state ?? ''] ?? { text: boarding ? 'Not back on yet' : 'On the bus', tone: 'text-ink2' };
              return (
                <li key={c.student_uuid} className="py-2.5">
                  <div className="flex items-center gap-3">
                    <Avatar name={c.name ?? kid?.full_name} photoUrl={kid?.photo_url} size={44} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-[17px] font-bold">
                        {c.name}
                        {(kid?.medical || kid?.medical_notes) && <HeartPulse className="h-4 w-4 shrink-0 text-bad" aria-label="Has medical notes" />}
                      </p>
                      <p className={`text-[14px] ${st.tone}`}>
                        {st.text}
                        {c.note ? `: ${c.note}` : ''}
                        {c.queued ? ', saved, sending when there is signal' : ''}
                      </p>
                    </div>
                    {boarding && !end && !['on', 'staying', 'collected'].includes(c.state ?? '') && (
                      <>
                        <button type="button" onClick={() => setMore(more === c.student_uuid ? null : c.student_uuid)} aria-expanded={more === c.student_uuid} className="h-12 rounded-xl border border-line px-3 text-[14px] font-bold">
                          More
                        </button>
                        <button type="button" disabled={busy} onClick={() => post([{ student_uuid: c.student_uuid, event: 'on' }], `${firstName(c.name)} on.`)} className="flex h-12 min-w-[64px] items-center justify-center gap-1 rounded-xl bg-black px-3 text-[15px] font-bold text-accent disabled:opacity-60">
                          <Check className="h-5 w-5" aria-hidden="true" /> On
                        </button>
                      </>
                    )}
                    {!boarding && !end && c.state !== 'off' && (
                      <button type="button" disabled={busy} onClick={() => post([{ student_uuid: c.student_uuid, event: 'off' }])} className="h-12 rounded-xl border border-line px-3 text-[14px] font-bold">
                        Off
                      </button>
                    )}
                  </div>
                  {more === c.student_uuid && (
                    <div className="mt-2 grid gap-2 rounded-xl bg-card p-3">
                      <button type="button" onClick={() => post([{ student_uuid: c.student_uuid, event: 'staying', note: 'With the teacher' }], `${firstName(c.name)} is staying with a teacher.`).then(() => setMore(null))} className="min-h-[48px] rounded-xl border border-line text-[15px] font-bold">
                        Staying with a teacher
                      </button>
                      <div className="flex gap-2">
                        <input value={collector} onChange={(e) => setCollector(e.target.value)} placeholder="Collected by (name)" aria-label="Who collected the child" className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-line px-3 text-[15px]" />
                        <button type="button" disabled={!collector.trim()} onClick={() => post([{ student_uuid: c.student_uuid, event: 'collected', note: collector.trim() }], `${firstName(c.name)} collected.`).then((ok) => ok && (setMore(null), setCollector('')))} className="min-h-[48px] rounded-xl bg-black px-3 text-[15px] font-bold text-white disabled:opacity-50">
                          Collected
                        </button>
                      </div>
                      {c.state !== 'missing' ? (
                        <button type="button" onClick={() => post([{ student_uuid: c.student_uuid, event: 'missing' }], `Alarm raised. ${firstName(c.name)} cannot be found. The school has been told.`).then(() => setMore(null))} className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-bad text-[16px] font-bold text-white">
                          <Siren className="h-5 w-5" aria-hidden="true" /> Can't find {firstName(c.name)}
                        </button>
                      ) : (
                        <button type="button" onClick={() => post([{ student_uuid: c.student_uuid, event: 'found' }], `${firstName(c.name)} found.`).then(() => setMore(null))} className="min-h-[52px] rounded-xl border-2 border-ok text-[16px] font-bold text-ok">
                          Found {firstName(c.name)}
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {error && <p className="bg-sheet px-4 pb-3 text-[15px] font-semibold text-bad">{error}</p>}
          {boarding && !end && (
            <div className="bg-black p-3">
              <button type="button" disabled={busy || !canLeave} onClick={leave} className="min-h-[60px] w-full rounded-xl bg-accent text-[18px] font-bold text-black disabled:opacity-50">
                {canLeave ? `Leave ${stop.label}` : hc?.missing ? 'A child is missing' : `${remaining} still to count`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** A child who cannot be found, on this bus or another bus of the trip. */
export function MissingBanner({ trip }: { trip: TdTrip }) {
  const { say } = useVoice();
  const missing = trip.missing ?? [];
  const key = missing.map((m) => m.student_uuid).join(',');
  useEffect(() => {
    if (!key) return;
    navigator.vibrate?.([300, 150, 300, 150, 300]);
    say(`Missing child: ${missing.map((m) => m.name).join(' and ')}.`, { interrupt: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!missing.length) return null;
  return (
    <div role="alert" className="rounded-2xl bg-bad p-4 text-white">
      {missing.map((m) => (
        <div key={m.student_uuid}>
          <p className="flex items-center gap-2 text-[18px] font-bold">
            <TriangleAlert className="h-5 w-5" aria-hidden="true" /> {m.name} can't be found
          </p>
          <p className="mt-0.5 text-[15px]">
            At {m.stop} since {timeOf(m.since)}. The school and the other buses have been told. The bus waits until they are found or the school says where they are.
          </p>
        </div>
      ))}
      {trip.driver_state.school?.phone && (
        <a href={`tel:${trip.driver_state.school.phone}`} className="mt-3 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-white px-4 text-[16px] font-bold text-bad">
          <Phone className="h-5 w-5" aria-hidden="true" /> Call the school
        </a>
      )}
    </div>
  );
}

type Medical = {
  title?: string | null;
  teacher: { name?: string | null; phone?: string | null };
  school?: { name?: string | null; phone?: string | null } | null;
  children: { student_uuid: string; name: string; photo_url?: string | null; date_of_birth?: string | null; medical_notes?: string | null; guardian?: { name?: string | null; phone?: string | null; relationship?: string | null } | null }[];
};

/** The medical & emergency card: who has notes, and who to call for every child on the bus. */
export function MedicalSheet({ trip, open, onClose }: { trip: TdTrip; open: boolean; onClose: () => void }) {
  const td = useTd();
  const [data, setData] = useState<Medical | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    td<Medical>(`trips/${trip.public_id}/medical`)
      .then(setData)
      .catch((err) => setError((err as Error).message));
  }, [open, td, trip.public_id]);

  const withNotes = data?.children.filter((c) => c.medical_notes) ?? [];
  const others = data?.children.filter((c) => !c.medical_notes) ?? [];

  return (
    <Sheet open={open} title="Medical & emergency" onClose={onClose}>
      {error && <p className="text-[15px] font-semibold text-bad">{error}</p>}
      {!data && !error && <p className="text-[15px] text-ink2">Loading</p>}
      {data && (
        <div className="space-y-4">
          {(data.teacher.name || data.teacher.phone) && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line p-3">
              <div>
                <p className="text-[13px] font-bold text-muted">Teacher in charge</p>
                <p className="text-[16px] font-bold">{data.teacher.name ?? 'Teacher'}</p>
              </div>
              {data.teacher.phone && (
                <a href={`tel:${data.teacher.phone}`} className="flex h-12 items-center gap-2 rounded-xl bg-black px-4 text-[15px] font-bold text-white">
                  <Phone className="h-4 w-4" aria-hidden="true" /> Call
                </a>
              )}
            </div>
          )}
          <section>
            <h3 className="text-[14px] font-bold text-muted">Medical notes ({withNotes.length})</h3>
            {withNotes.length === 0 && <p className="mt-1 text-[15px] text-ink2">No child on this bus has medical notes.</p>}
            <ul className="mt-1 divide-y divide-line">
              {withNotes.map((c) => (
                <MedicalRow key={c.student_uuid} c={c} />
              ))}
            </ul>
          </section>
          <section>
            <h3 className="text-[14px] font-bold text-muted">Everyone else ({others.length})</h3>
            <ul className="mt-1 divide-y divide-line">
              {others.map((c) => (
                <MedicalRow key={c.student_uuid} c={c} />
              ))}
            </ul>
          </section>
        </div>
      )}
      <button type="button" onClick={onClose} className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border border-line text-[16px] font-bold">
        <X className="h-5 w-5" aria-hidden="true" /> Close
      </button>
    </Sheet>
  );
}

function MedicalRow({ c }: { c: Medical['children'][number] }) {
  return (
    <li className="flex items-start gap-3 py-2.5">
      <Avatar name={c.name} photoUrl={c.photo_url} size={40} />
      <div className="min-w-0 flex-1">
        <p className="text-[16px] font-bold">{c.name}</p>
        {c.medical_notes && <p className="text-[15px] font-semibold text-bad">{c.medical_notes}</p>}
        {c.guardian && (
          <p className="text-[14px] text-ink2">
            {c.guardian.name}
            {c.guardian.relationship ? ` (${c.guardian.relationship})` : ''}
          </p>
        )}
      </div>
      {c.guardian?.phone && (
        <a href={`tel:${c.guardian.phone}`} aria-label={`Call ${c.guardian.name ?? 'the parent'}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line">
          <Phone className="h-5 w-5" />
        </a>
      )}
    </li>
  );
}

export type { TdHeadcountState };
