import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bus, ChevronRight, ClipboardCheck, Volume2, VolumeX } from 'lucide-react';
import { useApi, useAuth } from '../../../contexts/AuthContext';
import { useExperience } from '../../../contexts/ExperienceContext';
import type { Driver } from '../../../types';
import { ChecklistSheet } from '../components/ChecklistSheet';
import { PushCard } from '../components/PushCard';
import { TdPageHeader, useShell } from '../TinyDropShell';
import { isSpecial, timeOf, tripLabel, useTd, type TdTrip } from '../api';
import { useOfflineQueue } from '../offlineQueue';
import { useVoice } from '../voice';

function statusLine(t: TdTrip) {
  if (t.status === 'in_progress') return `On the road: ${t.confirmed_students} of ${t.total_students} children handed over`;
  if (t.status === 'completed') return `Done${t.completed_at ? ` at ${timeOf(t.completed_at)}` : ''}${t.driver_state.sweep_at ? '' : ', empty-bus check still to do'}`;
  if (t.status === 'cancelled') return 'Cancelled by the school';
  return `${t.stop_count} stops, ${t.total_students} children`;
}

function TripCard({ trip, primary }: { trip: TdTrip; primary: boolean }) {
  const td = useTd();
  const api = useApi();
  const { driver, updateDriver } = useAuth();
  const { tinydrop } = useExperience();
  const { reloadTrips } = useShell();
  const navigate = useNavigate();
  const queue = useOfflineQueue();
  const [checking, setChecking] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsCheck = !!tinydrop?.features.checklist && !trip.driver_state.checklist?.passed;

  const start = async () => {
    setStarting(true);
    setError(null);
    try {
      // Location reaches the school and parents only while the driver is online.
      if (driver && !driver.online) {
        const next = await api<Driver>(`drivers/${driver.id}/toggle-online`, { method: 'POST', body: { online: true } }).catch(() => null);
        updateDriver(next?.id ? next : { ...driver, online: true });
      }
      await td(`trips/${trip.public_id}/start`, { method: 'POST', body: {} });
      await reloadTrips();
      navigate(`/school/trips/${trip.public_id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setStarting(false);
    }
  };

  const done = trip.status === 'completed' || trip.status === 'cancelled';
  return (
    <article className={`mx-4 mt-4 overflow-hidden rounded-2xl border ${primary ? 'border-black' : 'border-line'} bg-sheet`}>
      <div className={`${primary ? 'bg-accent text-black' : ''} px-4 pb-3 pt-4`}>
        {isSpecial(trip) && (
          <p className={`mb-1 inline-flex rounded-md px-2 py-0.5 text-[12px] font-bold uppercase tracking-wide ${primary ? 'bg-black text-accent' : 'bg-black text-white'}`}>
            Special trip{trip.leg === 'return' ? ', way back' : ''}
          </p>
        )}
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="td-display text-[22px] leading-tight">{tripLabel(trip)}</h2>
          <span className="td-display td-num text-[22px]">{timeOf(trip.scheduled_start_at)}</span>
        </div>
        <p className={`mt-1 text-[15px] ${primary ? '' : 'text-ink2'}`}>{statusLine(trip)}</p>
      </div>
      <div className="flex items-center gap-3 border-t border-line px-4 py-3 text-[15px] text-ink2">
        <Bus className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="truncate">
          {[trip.vehicle_plate, trip.route_name].filter(Boolean).join(', ') || 'School bus'}
        </span>
      </div>
      {!done && (
        <div className="border-t border-line p-4">
          {trip.status === 'in_progress' ? (
            <Link to={`/school/trips/${trip.public_id}`} className="flex min-h-[56px] items-center justify-center gap-2 rounded-xl bg-black text-[17px] font-bold text-white">
              Continue trip <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          ) : needsCheck ? (
            <button type="button" onClick={() => setChecking(true)} className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl bg-black text-[17px] font-bold text-white">
              <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
              {trip.driver_state.checklist ? 'Redo the vehicle check' : 'Vehicle check'}
            </button>
          ) : queue.items.length > 0 ? (
            <p className="rounded-xl bg-black p-4 text-center text-[15px] font-bold text-accent">
              Waiting for signal to send {queue.items.length === 1 ? '1 saved handover' : `${queue.items.length} saved handovers`} before this trip can start.
            </p>
          ) : (
            <button type="button" disabled={starting} onClick={start} className="min-h-[56px] w-full rounded-xl bg-black text-[17px] font-bold text-white disabled:opacity-60">
              {starting ? 'Starting the trip' : 'Start trip'}
            </button>
          )}
          {trip.driver_state.checklist && !trip.driver_state.checklist.passed && trip.status === 'scheduled' && (
            <p className="mt-2 text-[14px] font-semibold text-bad">The last check failed. Fix the problem and check again, or call the school.</p>
          )}
          {error && <p className="mt-2 text-[15px] text-bad">{error}</p>}
        </div>
      )}
      {trip.status === 'completed' && !trip.driver_state.sweep_at && tinydrop?.features.sweep && (
        <div className="border-t border-line p-4">
          <Link to={`/school/trips/${trip.public_id}`} className="flex min-h-[56px] items-center justify-center rounded-xl bg-bad text-[17px] font-bold text-white">
            Check the bus is empty
          </Link>
        </div>
      )}
      <ChecklistSheet
        trip={trip}
        open={checking}
        onClose={() => setChecking(false)}
        onDone={async () => {
          setChecking(false);
          await reloadTrips();
        }}
      />
    </article>
  );
}

/** Read-aloud is off until the driver turns it on here or on the trip screen. */
function ReadAloudCard() {
  const voice = useVoice();
  if (!voice.supported) return null;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={voice.enabled}
      onClick={() => voice.setEnabled(!voice.enabled)}
      className="mx-4 mt-4 flex min-h-[64px] w-[calc(100%-2rem)] items-center gap-3 rounded-2xl border border-line bg-sheet px-4 text-left"
    >
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${voice.enabled ? 'bg-accent text-black' : 'bg-raised'}`} aria-hidden="true">
        {voice.enabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-bold">Read aloud {voice.enabled ? 'is on' : 'is off'}</span>
        <span className="block text-[14px] text-ink2">Hear the next stop and each handover, so your eyes stay on the road.</span>
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full ${voice.enabled ? 'bg-black' : 'bg-line'}`} aria-hidden="true">
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-accent transition-all ${voice.enabled ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  );
}

export function TodayPage() {
  const { trips, active } = useShell();
  const { driver } = useAuth();
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div>
      <TdPageHeader title={`Hello, ${(driver?.name ?? 'driver').split(' ')[0]}`} subtitle={today} />
      <PushCard />
      <ReadAloudCard />
      {trips === null && <p className="px-4 pt-6 text-[16px] text-muted">Loading today's trips</p>}
      {trips?.length === 0 && (
        <div className="mx-4 mt-6 rounded-2xl border border-line bg-sheet p-5">
          <h2 className="text-[18px] font-bold">No trips today</h2>
          <p className="mt-1 text-[15px] text-ink2">The school's trips for today appear here when they are ready, usually at 5:30.</p>
        </div>
      )}
      {trips?.map((t) => (
        <TripCard key={t.uuid} trip={t} primary={t.uuid === active?.uuid} />
      ))}
    </div>
  );
}
