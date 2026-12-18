import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BriefcaseMedical, Clock, CloudUpload, HeartPulse, KeyRound, MessageSquareText, Navigation, Phone, Siren, TriangleAlert, Volume2, VolumeX, X } from 'lucide-react';
import { useDriverLocation, useFastLocation } from '../../../contexts/LocationContext';
import { useExperience } from '../../../contexts/ExperienceContext';
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner';
import { HandoverSheet, SchoolHandoverSheet, type HandoverResult } from '../components/HandoverSheet';
import { DelaySheet, SosSheet } from '../components/SafetySheets';
import { SweepSheet } from '../components/SweepSheet';
import { TripMap } from '../components/TripMap';
import { Avatar } from '../components/Avatar';
import { MedicalSheet, MissingBanner, RollCallCard, VenueCard } from '../components/SpecialTrip';
import { useTrip } from '../hooks';
import { useShell } from '../TinyDropShell';
import { applyQueued, SyncStrip, useOfflineQueue } from '../offlineQueue';
import { spokenList, useVoice } from '../voice';
import { distanceLabel, firstName, gateName, isSpecial, metersBetween, rollCall, timeOf, tripLabel, type TdStop, type TdStudent, type TdTrip } from '../api';

function studentState(s: TdStudent, direction: TdTrip['direction']) {
  switch (s.status) {
    case 'boarded':
      return { text: direction === 'dropoff' ? 'On the bus' : 'Picked up', tone: 'text-ok' };
    case 'dropped_off':
      return { text: direction === 'dropoff' ? 'Dropped off' : 'At school', tone: 'text-ok' };
    case 'absent':
      return { text: 'Not riding today', tone: 'text-muted' };
    case 'no_show':
      return { text: 'Not at the gate', tone: 'text-bad' };
    default:
      return { text: 'Waiting', tone: 'text-ink2' };
  }
}

/** What the read-aloud says about the stop the bus is heading to. */
function nextStopLine(trip: TdTrip, stop: TdStop) {
  if (stop.stop_type === 'venue') {
    return `Next stop: ${stop.label}.${stop.notes ? ` ${stop.notes}.` : ''}`;
  }
  if (stop.stop_type === 'school' && isSpecial(trip)) {
    const waiting = stop.students.filter((s) => s.status === 'pending').length;
    return `${trip.school_name ?? 'School'}. ${waiting} ${waiting === 1 ? 'child' : 'children'} to ${stop.role === 'drop' ? 'hand over' : 'tick on'}.`;
  }
  if (stop.stop_type === 'school') {
    const onBoard = rollCall(trip).onBoard;
    return `Next stop: ${trip.school_name ?? 'school'}.${trip.direction === 'pickup' && onBoard ? ` ${onBoard} ${onBoard === 1 ? 'child' : 'children'} on board.` : ''}`;
  }
  const pending = stop.students.filter((s) => s.status === 'pending');
  const waiting = pending.map((s) => s.preferred_name || firstName(s.full_name));
  const where = [gateName(stop.label), stop.address ? gateName(stop.address, '') : ''].filter(Boolean).join(', ');
  if (waiting.length === 0) return `Next stop: ${where}. No children waiting.`;
  const birthdays = pending.filter((s) => s.birthday_today).map((s) => s.preferred_name || firstName(s.full_name));
  const cake = birthdays.length ? ` It's ${spokenList(birthdays)}'s birthday today.` : '';
  return `Next stop: ${where}. ${waiting.length} ${waiting.length === 1 ? 'child' : 'children'}: ${spokenList(waiting)}.${cake}`;
}

function ChildRow({ s, trip, unread }: { s: TdStudent; trip: TdTrip; unread: number }) {
  const base = studentState(s, trip.direction);
  const state = s.queued ? { text: `${base.text}, saved, sending when there is signal`, tone: 'text-ink2' } : base;
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Avatar name={s.full_name} photoUrl={s.photo_url} size={48} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[17px] font-bold">
          {s.full_name}
          {s.preferred_name && <span className="text-[14px] font-semibold text-ink2">({s.preferred_name})</span>}
          {s.birthday_today && (
            <span className="text-[16px]" role="img" aria-label="Birthday today">
              🎂
            </span>
          )}
          {s.medical_notes && <HeartPulse className="h-4 w-4 shrink-0 text-bad" aria-label={`Medical note: ${s.medical_notes}`} />}
        </p>
        <p className={`text-[14px] ${state.tone}`}>
          {[state.text, s.grade, s.medical_notes ? s.medical_notes : null].filter(Boolean).join(', ')}
        </p>
      </div>
      <Link
        to={`/school/messages/${trip.public_id}/${s.student_public_id ?? s.student_uuid}`}
        aria-label={`Message ${firstName(s.full_name)}'s family`}
        className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line"
      >
        <MessageSquareText className="h-5 w-5" />
        {unread > 0 && <span className="absolute -right-1.5 -top-1.5 min-w-[20px] rounded-full bg-bad px-1 text-center text-[11px] font-bold leading-5 text-white">{unread}</span>}
      </Link>
      {s.primary_guardian?.phone && (
        <a href={`tel:${s.primary_guardian.phone}`} aria-label={`Call ${s.primary_guardian.name ?? 'the parent'}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line">
          <Phone className="h-5 w-5" />
        </a>
      )}
    </li>
  );
}

/** The one bold thing on screen: the stop the bus is heading to, its children and the next action. */
function StopCard({ trip, stop, distance, onArrive, onHandover, busy }: { trip: TdTrip; stop: TdStop; distance: number | null; onArrive: () => void; onHandover: () => void; busy: boolean }) {
  const arrived = stop.status === 'arrived';
  const homeStops = trip.stops.filter((s) => s.stop_type === 'home').length;
  const school = stop.stop_type === 'school';
  return (
    <section className="overflow-hidden rounded-2xl border-2 border-black bg-accent text-black" aria-label="Current stop">
      <div className="px-4 pb-3 pt-3.5">
        <p className="text-[14px] font-bold">
          {school ? 'School' : `Stop ${stop.sequence} of ${homeStops + 1}`}
          {distance != null && !arrived && <span className="td-num">, {distanceLabel(distance)} away</span>}
          {arrived && ', you are here'}
        </p>
        <h2 className="td-display mt-0.5 text-[28px] leading-[1.05]">{school ? trip.school_name ?? 'School' : gateName(stop.label)}</h2>
        {stop.address && <p className="mt-1 text-[15px]">{gateName(stop.address, '')}</p>}
        {stop.security_access_code && (
          <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-black px-2.5 py-1 text-[14px] font-bold text-accent">
            <KeyRound className="h-4 w-4" aria-hidden="true" /> Gate code {stop.security_access_code}
          </p>
        )}
      </div>
      {!school && (
        <ul className="divide-y divide-black/15 bg-sheet px-4 text-ink" aria-label="Children at this stop">
          {stop.students.map((s) => (
            <ChildRow key={s.uuid} s={s} trip={trip} unread={trip.driver_state.unread[s.student_uuid] ?? 0} />
          ))}
        </ul>
      )}
      <div className="grid grid-cols-[1fr_auto] gap-2 bg-black p-3">
        {arrived || school ? (
          <button type="button" onClick={onHandover} className="min-h-[60px] rounded-xl bg-accent text-[18px] font-bold text-black">
            {school ? (trip.direction === 'pickup' ? 'Hand over at school' : 'Children boarding') : 'Hand over'}
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={onArrive} className="min-h-[60px] rounded-xl bg-accent text-[18px] font-bold text-black disabled:opacity-60">
            {busy ? 'Saving' : "I'm at the gate"}
          </button>
        )}
        {stop.lat != null && (
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}&travelmode=driving`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Directions in Google Maps"
            className="flex min-h-[60px] w-16 items-center justify-center rounded-xl border-2 border-accent text-accent"
          >
            <Navigation className="h-6 w-6" />
          </a>
        )}
      </div>
    </section>
  );
}

export function TripPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { tinydrop } = useExperience();
  const { reloadTrips } = useShell();
  const { trip: serverTrip, error, setTrip } = useTrip(id);
  const queue = useOfflineQueue();
  const voice = useVoice();
  const { say } = voice;
  // The server's trip with arrivals and handovers saved on this phone (no signal) applied on top.
  const trip = useMemo(() => (serverTrip ? applyQueued(serverTrip, queue.items) : null), [serverTrip, queue.items]);
  const queuedHere = queue.items.filter((i) => i.tripId === trip?.public_id).length;
  const { position } = useDriverLocation();
  useFastLocation(trip?.status === 'in_progress');

  // Saved handovers sent in the background bring back the server's latest trip.
  useEffect(() => {
    if (queue.syncedTrip && queue.syncedTrip.public_id === id) setTrip(queue.syncedTrip);
  }, [queue.syncedTrip, id, setTrip]);

  const [handover, setHandover] = useState(false);
  const [medical, setMedical] = useState(false);
  const [sos, setSos] = useState(false);
  const [late, setLate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'warn' | 'bad' } | null>(null);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.tone === 'bad' ? 15000 : 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const current = trip?.stops.find((s) => s.is_current) ?? null;
  const distance = useMemo(() => {
    if (!position || current?.lat == null || current.lng == null) return null;
    return metersBetween(position, { lat: current.lat, lng: current.lng });
  }, [position, current?.lat, current?.lng]);

  const radius = tinydrop?.features.arrive_radius_m ?? 60;
  const nearGate = !!current && current.stop_type === 'home' && ['pending', 'approaching'].includes(current.status) && distance != null && distance <= radius && dismissed !== current.uuid;

  useEffect(() => {
    if (!nearGate || !current) return;
    navigator.vibrate?.([200, 100, 200]);
    say(`Arriving at ${gateName(current.label)}.`, { interrupt: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nearGate]);

  // Read the next stop out whenever it changes (and once when the trip opens).
  const spokenStop = useRef<string | null>(null);
  useEffect(() => {
    if (!trip || trip.status !== 'in_progress') return;
    const key = current?.uuid ?? 'done';
    if (spokenStop.current === key) return;
    const first = spokenStop.current === null;
    spokenStop.current = key;
    // A moment's wait lets "Amani handed over" go first when a handover moved the bus on.
    const line = current ? nextStopLine(trip, current) : first ? null : 'Last stop done. Please check the bus is empty.';
    if (line) setTimeout(() => say(line), 600);
  }, [trip, current, say]);

  const toggleVoice = () => {
    const on = !voice.enabled;
    voice.setEnabled(on);
    if (on && trip?.status === 'in_progress' && current) setTimeout(() => say(nextStopLine(trip, current)), 50);
  };

  const handedOver = (result: HandoverResult, close = true) => {
    if (close) setHandover(false);
    if (result.trip) setTrip(result.trip);
    void reloadTrips();
    const who = spokenList(result.names.filter(Boolean));
    const what =
      result.method === 'no_show'
        ? `${who} marked not here.`
        : result.method === 'qr_card'
          ? who
            ? `${who} on the bus.`
            : 'On the bus.'
          : who
            ? `${who} handed over.`
            : 'Handover done.';
    if (result.warning) {
      setNotice({ text: result.warning, tone: 'bad' });
      say(`${what} The code did not match. The school has been told.`);
    } else if (result.queued) {
      const text = result.method === 'pin' ? 'No signal. Code saved, it will be checked when signal returns.' : 'No signal. Handover saved, it will send when signal returns.';
      setNotice({ text, tone: 'warn' });
      say(`${what} ${text}`);
    } else {
      say(what);
    }
  };

  // A special-trip roll call or headcount: the trip moves on, the app says what happened.
  const specialDone = (next: TdTrip | null, spoken?: string) => {
    if (next) setTrip(next);
    void reloadTrips();
    if (spoken) say(spoken);
  };

  // The empty-bus check waits for every saved handover to reach the school.
  const allDone = !!trip && (trip.status === 'completed' || (trip.status === 'in_progress' && trip.pending_students === 0 && !current));
  const needsSweep = !!trip && !!tinydrop?.features.sweep && !trip.driver_state.sweep_at && allDone && queuedHere === 0;

  if (error && !trip) return <p className="p-6 text-[16px] text-bad">{error}</p>;
  if (!trip) return <LoadingSpinner className="min-h-[60dvh]" />;

  const arrive = async () => {
    if (!current) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await queue.send('arrive', trip, current, {});
      if (res.status === 'sent') setTrip(res.trip);
      setHandover(true);
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const { onBoard, expected } = rollCall(trip);
  const upcoming = trip.stops.filter((s) => s.uuid !== current?.uuid && !['completed', 'skipped'].includes(s.status));
  const finished = trip.stops.filter((s) => ['completed', 'skipped'].includes(s.status));
  const unreadTotal = Object.values(trip.driver_state.unread ?? {}).reduce((a, b) => a + b, 0);

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-sheet px-3 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))]">
        <button type="button" onClick={() => navigate('/school')} aria-label="Back to today" className="flex h-11 w-11 items-center justify-center rounded-xl">
          <ArrowLeft className="h-6 w-6" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-bold">{tripLabel(trip)}</p>
          <p className="td-num text-[13px] text-ink2">
            On board {onBoard} of {expected}
            {trip.driver_state.delay && `, told families ${trip.driver_state.delay.minutes} min late`}
          </p>
        </div>
        {isSpecial(trip) && (
          <button type="button" onClick={() => setMedical(true)} aria-label="Medical and emergency card" className="flex h-11 w-11 items-center justify-center rounded-xl border border-line">
            <BriefcaseMedical className="h-5 w-5 text-bad" />
          </button>
        )}
        {voice.supported && (
          <button
            type="button"
            onClick={toggleVoice}
            aria-pressed={voice.enabled}
            aria-label={voice.enabled ? 'Read aloud is on. Turn it off' : 'Turn on read aloud'}
            className={`flex h-11 w-11 items-center justify-center rounded-xl border ${voice.enabled ? 'border-black bg-accent text-black' : 'border-line'}`}
          >
            {voice.enabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>
        )}
        {trip.status === 'in_progress' && (
          <>
            <button type="button" onClick={() => setLate(true)} aria-label="Running late" className="flex h-11 items-center gap-1.5 rounded-xl border border-line px-3 text-[14px] font-bold">
              <Clock className="h-5 w-5" aria-hidden="true" /> <span className="hidden min-[420px]:inline">Late</span>
            </button>
            <button type="button" onClick={() => setSos(true)} className="flex h-11 items-center gap-1.5 rounded-xl bg-bad px-3 text-[14px] font-bold text-white">
              <Siren className="h-5 w-5" aria-hidden="true" /> SOS
            </button>
          </>
        )}
      </header>
      <div className="sticky top-[calc(3.75rem+env(safe-area-inset-top))] z-30">
        <SyncStrip />
      </div>

      <TripMap trip={trip} position={position} className="h-[34dvh] min-h-[200px] w-full" />

      <div className="flex-1 space-y-4 px-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3">
        {trip.status === 'scheduled' && (
          <div className="rounded-2xl border border-line bg-sheet p-4">
            <p className="text-[17px] font-bold">This trip hasn't started</p>
            <p className="mt-1 text-[15px] text-ink2">Start it from Today after the vehicle check.</p>
            <Link to="/school" className="btn-primary mt-3 min-h-[52px] w-full text-[16px]">
              Go to Today
            </Link>
          </div>
        )}

        <MissingBanner trip={trip} />

        {trip.status === 'in_progress' && current && isSpecial(trip) && current.stop_type === 'venue' ? (
          <VenueCard trip={trip} stop={current} onDone={specialDone} />
        ) : trip.status === 'in_progress' && current && isSpecial(trip) && current.stop_type === 'school' ? (
          <RollCallCard trip={trip} stop={current} onDone={specialDone} />
        ) : (
          trip.status === 'in_progress' && current && <StopCard trip={trip} stop={current} distance={distance} busy={busy} onArrive={arrive} onHandover={() => setHandover(true)} />
        )}
        {actionError && <p className="text-[15px] font-semibold text-bad">{actionError}</p>}

        {notice && (
          <div role="status" className={`flex items-start gap-3 rounded-2xl p-4 text-[15px] font-semibold ${notice.tone === 'bad' ? 'bg-bad text-white' : 'bg-black text-accent'}`}>
            <p className="min-w-0 flex-1">{notice.text}</p>
            <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="-m-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
              <X className="h-5 w-5" />
            </button>
          </div>
        )}

        {queue.notices
          .filter((n) => n.tripId === trip.public_id)
          .map((n) => (
            <div key={n.id} role="alert" className="flex items-start gap-3 rounded-2xl border-2 border-bad bg-sheet p-4">
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-bad" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold">{n.text}</p>
                {trip.driver_state.school?.phone && (
                  <a href={`tel:${trip.driver_state.school.phone}`} className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-black px-4 text-[15px] font-bold text-white">
                    <Phone className="h-4 w-4" aria-hidden="true" /> Call the school
                  </a>
                )}
              </div>
              <button type="button" onClick={() => queue.dismissNotice(n.id)} aria-label="Dismiss" className="-m-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
                <X className="h-5 w-5" />
              </button>
            </div>
          ))}

        {allDone && queuedHere > 0 && (
          <div className="flex items-start gap-3 rounded-2xl border-2 border-black bg-sheet p-4">
            <CloudUpload className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[16px] font-bold">Every stop is done</p>
              <p className="mt-1 text-[15px] text-ink2">
                {queuedHere === 1 ? '1 handover is' : `${queuedHere} handovers are`} saved on this phone. Finish the trip when they have been sent; keep the app open where there is signal.
              </p>
            </div>
          </div>
        )}

        {trip.status === 'completed' && (
          <div className="rounded-2xl border-2 border-ok bg-ok/10 p-4">
            <p className="td-display text-[22px] text-ok">Trip finished</p>
            <p className="mt-1 text-[15px]">
              {trip.confirmed_students} of {trip.total_students} children handed over{trip.completed_at ? `, done at ${timeOf(trip.completed_at)}` : ''}.
            </p>
          </div>
        )}

        {unreadTotal > 0 && (
          <Link to={`/school/messages/${trip.public_id}`} className="flex min-h-[52px] items-center gap-3 rounded-2xl border-2 border-black bg-sheet px-4 text-[16px] font-bold">
            <MessageSquareText className="h-5 w-5" aria-hidden="true" />
            {unreadTotal} new {unreadTotal === 1 ? 'message' : 'messages'} from families
          </Link>
        )}

        {upcoming.length > 0 && (
          <section aria-label="Next stops">
            <h3 className="px-1 text-[14px] font-bold text-muted">Next</h3>
            <ol className="mt-1 divide-y divide-line rounded-2xl border border-line bg-sheet">
              {upcoming.map((s) => (
                <li key={s.uuid} className="flex items-center gap-3 px-4 py-3">
                  <span className="td-display flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-black text-[14px]">{s.stop_type === 'school' ? 'S' : s.stop_type === 'venue' ? 'V' : s.sequence}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-semibold">{s.stop_type === 'school' ? trip.school_name : s.stop_type === 'venue' ? s.label : gateName(s.label)}</p>
                    {s.stop_type === 'venue' && s.role_label && <p className="truncate text-[14px] text-ink2">{[s.role_label, s.notes].filter(Boolean).join(', ')}</p>}
                    {s.stop_type === 'home' && (
                      <p className="truncate text-[14px] text-ink2">{s.students.map((x) => `${x.preferred_name || firstName(x.full_name)}${x.birthday_today ? ' 🎂' : ''}`).join(', ')}</p>
                    )}
                  </div>
                  {s.students.some((x) => x.medical_notes) && <HeartPulse className="h-4 w-4 shrink-0 text-bad" aria-label="Medical note at this stop" />}
                </li>
              ))}
            </ol>
          </section>
        )}

        {finished.length > 0 && (
          <section aria-label="Done">
            <h3 className="px-1 text-[14px] font-bold text-muted">Done</h3>
            <ul className="mt-1 divide-y divide-line rounded-2xl border border-line bg-sheet">
              {finished.map((s) => (
                <li key={s.uuid} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[15px]">
                  <span className="truncate">{s.stop_type === 'school' ? trip.school_name : s.stop_type === 'venue' ? s.label : gateName(s.label)}</span>
                  <span className={`shrink-0 font-semibold ${s.status === 'skipped' ? 'text-muted' : 'text-ok'}`}>{s.status === 'skipped' ? 'Skipped' : timeOf(s.completed_at)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {nearGate && current && !handover && (
        <div className="td-rise fixed inset-x-3 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-lg rounded-2xl border-2 border-black bg-accent p-4 text-black shadow-2xl" role="alertdialog" aria-label="Arrived at a stop">
          <p className="text-[15px] font-bold">You are at</p>
          <p className="td-display text-[26px] leading-tight">{gateName(current.label)}</p>
          <p className="mt-1 text-[15px]">{current.students.filter((s) => s.status === 'pending').map((s) => firstName(s.full_name)).join(' and ')}</p>
          <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
            <button type="button" disabled={busy} onClick={arrive} className="min-h-[60px] rounded-xl bg-black text-[18px] font-bold text-white">
              Hand over now
            </button>
            <button type="button" onClick={() => setDismissed(current.uuid)} className="min-h-[60px] rounded-xl border-2 border-black px-4 text-[16px] font-bold">
              Not yet
            </button>
          </div>
        </div>
      )}

      {current && current.stop_type === 'home' && (
        <HandoverSheet
          trip={trip}
          stop={current}
          open={handover}
          onClose={() => setHandover(false)}
          onDone={handedOver}
          onProgress={(result) => handedOver(result, false)}
        />
      )}
      {isSpecial(trip) && <MedicalSheet trip={trip} open={medical} onClose={() => setMedical(false)} />}
      {current && current.stop_type === 'school' && !isSpecial(trip) && (
        <SchoolHandoverSheet
          trip={trip}
          stop={current}
          open={handover}
          onClose={() => setHandover(false)}
          onDone={handedOver}
        />
      )}
      <SosSheet trip={trip} open={sos} onClose={() => setSos(false)} />
      <DelaySheet trip={trip} open={late} onClose={() => setLate(false)} onSent={setTrip} />
      <SweepSheet
        trip={trip}
        open={needsSweep}
        onDone={(next) => {
          setTrip(next);
          void reloadTrips();
        }}
      />
    </div>
  );
}
