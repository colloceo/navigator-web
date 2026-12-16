import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bus, ChevronRight, ClipboardCheck } from 'lucide-react';
import { useApi, useAuth } from '../../../contexts/AuthContext';
import { useExperience } from '../../../contexts/ExperienceContext';
import type { Driver } from '../../../types';
import { ChecklistSheet } from '../components/ChecklistSheet';
import { PushCard } from '../components/PushCard';
import { TdPageHeader, useShell } from '../TinyDropShell';
import { timeOf, tripLabel, useTd, type TdTrip } from '../api';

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

export function TodayPage() {
  const { trips, active } = useShell();
  const { driver } = useAuth();
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div>
      <TdPageHeader title={`Hello, ${(driver?.name ?? 'driver').split(' ')[0]}`} subtitle={today} />
      <PushCard />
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
