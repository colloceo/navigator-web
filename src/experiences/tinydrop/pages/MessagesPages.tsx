import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Lock, Send } from 'lucide-react';
import { useChannel } from '../../../contexts/RealtimeContext';
import { useExperience } from '../../../contexts/ExperienceContext';
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner';
import { useTrip } from '../hooks';
import { Avatar } from '../components/Avatar';
import { TdPageHeader, useShell } from '../TinyDropShell';
import { firstName, gateName, timeOf, tripLabel, useTd, type TdMessage } from '../api';

type ThreadSummary = { student_uuid: string; last: TdMessage; unread: number; open?: boolean };

type ChatDay = {
  date: string;
  trips: { trip_id: string; direction: 'pickup' | 'dropoff'; route?: string | null; status: string; threads: number; messages: number; unread: number; open: boolean }[];
};

function dayLabel(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Earlier days' trips with family messages (90 days kept). Read-only: those rides are over. */
function EarlierChats({ exclude }: { exclude?: string }) {
  const td = useTd();
  const [days, setDays] = useState<ChatDay[] | null>(null);
  useEffect(() => {
    td<{ days: ChatDay[] }>('chats')
      .then((res) => setDays(res.days))
      .catch(() => setDays([]));
  }, [td]);

  const list = (days ?? []).map((d) => ({ ...d, trips: d.trips.filter((t) => t.trip_id !== exclude && t.messages > 0) })).filter((d) => d.trips.length);
  if (!list.length) return null;
  return (
    <section aria-label="Earlier chats" className="mt-6">
      <h2 className="px-5 text-[14px] font-bold text-muted">Earlier</h2>
      {list.map((day) => (
        <div key={day.date} className="mt-2">
          <h3 className="px-5 text-[13px] font-bold uppercase tracking-wide text-muted">{dayLabel(day.date)}</h3>
          <ul className="mx-4 mt-1 divide-y divide-line rounded-2xl border border-line bg-sheet">
            {day.trips.map((t) => (
              <li key={t.trip_id}>
                <Link to={`/school/messages/${t.trip_id}`} className="flex min-h-[60px] items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-[16px] font-bold">
                      {t.direction === 'dropoff' ? 'Afternoon drop-off' : 'Morning pickup'}
                      {!t.open && <Lock className="h-3.5 w-3.5 text-muted" aria-label="Closed" />}
                    </p>
                    <p className="truncate text-[14px] text-ink2">
                      {t.threads} {t.threads === 1 ? 'family' : 'families'}, {t.messages} {t.messages === 1 ? 'message' : 'messages'}
                    </p>
                  </div>
                  {t.unread > 0 && <span className="min-w-[24px] rounded-full bg-bad px-2 text-center text-[13px] font-bold leading-6 text-white">{t.unread}</span>}
                  <ChevronRight className="h-5 w-5 text-muted" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** Every child on the trip, with the latest message and unread count; tap to open that family's thread. */
export function MessagesPage() {
  const { tripId } = useParams();
  const { active } = useShell();
  const id = tripId ?? active?.public_id;
  const td = useTd();
  const { trip } = useTrip(id);
  const [threads, setThreads] = useState<ThreadSummary[]>([]);

  const load = useCallback(async () => {
    if (!id) return;
    const res = await td<{ threads: ThreadSummary[] }>(`trips/${id}/messages`).catch(() => null);
    if (res) setThreads(res.threads);
  }, [id, td]);
  useEffect(() => {
    void load();
  }, [load]);
  useChannel(trip ? `tinydrop.trip.${trip.public_id}` : null, () => void load(), 400);

  if (!id) {
    return (
      <div>
        <TdPageHeader title="Messages" />
        <p className="px-4 text-[16px] text-ink2">Messages with families open when you have a trip today.</p>
        <EarlierChats />
      </div>
    );
  }
  if (!trip) return <LoadingSpinner className="min-h-[50dvh]" />;
  const closed = trip.status === 'completed' || trip.status === 'cancelled';
  const tripDay = trip.trip_date ? dayLabel(trip.trip_date) : '';

  const byStudent = new Map(threads.map((t) => [t.student_uuid, t]));
  const children = trip.stops.filter((s) => s.stop_type === 'home').flatMap((s) => s.students.map((st) => ({ st, stop: s })));
  children.sort((a, b) => (byStudent.get(b.st.student_uuid)?.last.created_at ?? '').localeCompare(byStudent.get(a.st.student_uuid)?.last.created_at ?? ''));

  return (
    <div>
      <TdPageHeader title="Messages" subtitle={closed ? `${tripDay}, ${tripLabel(trip).toLowerCase()}. Read only: this ride is over.` : `${tripLabel(trip)}, one thread per child`} />
      <ul className="mx-4 mt-2 divide-y divide-line rounded-2xl border border-line bg-sheet">
        {children.map(({ st, stop }) => {
          const t = byStudent.get(st.student_uuid);
          return (
            <li key={st.uuid}>
              <Link to={`/school/messages/${trip.public_id}/${st.student_public_id ?? st.student_uuid}`} className="flex min-h-[64px] items-center gap-3 px-4 py-3">
                <Avatar name={st.full_name} photoUrl={st.photo_url} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[17px] font-bold">{st.full_name}</span>
                    {t && <span className="td-num shrink-0 text-[13px] text-muted">{timeOf(t.last.created_at)}</span>}
                  </p>
                  <p className={`truncate text-[14px] ${t?.unread ? 'font-bold text-ink' : 'text-ink2'}`}>
                    {t ? `${t.last.from === 'driver' ? 'You: ' : ''}${t.last.body}` : gateName(stop.label)}
                  </p>
                </div>
                {!!t?.unread && <span className="min-w-[24px] rounded-full bg-bad px-2 text-center text-[13px] font-bold leading-6 text-white">{t.unread}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      {!tripId && <EarlierChats exclude={trip.public_id} />}
    </div>
  );
}

/** One family's thread for this trip: quick replies first, typing second. */
export function ThreadPage() {
  const { tripId, studentId } = useParams();
  const td = useTd();
  const navigate = useNavigate();
  const { tinydrop } = useExperience();
  const [messages, setMessages] = useState<TdMessage[] | null>(null);
  const [student, setStudent] = useState<{ name?: string | null } | null>(null);
  const [canSend, setCanSend] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const { trip } = useTrip(tripId);

  const load = useCallback(async () => {
    if (!tripId || !studentId) return;
    try {
      const res = await td<{ messages: TdMessage[]; student: { name?: string }; can_send: boolean }>(`trips/${tripId}/messages`, { query: { student: studentId } });
      setMessages(res.messages);
      setStudent(res.student);
      setCanSend(res.can_send);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [td, tripId, studentId]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => document.visibilityState === 'visible' && void load(), 8000);
    return () => clearInterval(timer);
  }, [load]);
  useChannel(trip ? `tinydrop.trip.${trip.public_id}` : null, () => void load(), 300);
  useEffect(() => {
    void end.current?.scrollIntoView({ block: 'end' });
  }, [messages?.length]);

  const send = async (body: { quick_key?: string; body?: string }) => {
    setSending(true);
    setError(null);
    try {
      await td(`trips/${tripId}/messages`, { method: 'POST', body: { student: studentId, ...body } });
      setText('');
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  const name = student?.name ?? 'Family';
  return (
    <div className="flex h-[100dvh] flex-col">
      <header className="flex items-center gap-2 border-b border-line bg-sheet px-3 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))]">
        <button type="button" onClick={() => navigate(-1)} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-xl">
          <ArrowLeft className="h-6 w-6" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-[17px] font-bold">{name}'s family</p>
          <p className="text-[13px] text-ink2">{canSend ? 'Parents see this in their TinyDrop app' : 'This ride is over; messages are closed'}</p>
        </div>
      </header>

      <div className="flex-1 space-y-2 overflow-y-auto px-3 py-4" aria-live="polite">
        {messages === null && <LoadingSpinner />}
        {messages?.length === 0 && <p className="px-2 text-center text-[15px] text-muted">No messages yet. Use a quick reply below to tell the family what is happening.</p>}
        {messages?.map((m) => (
          <div key={m.id} className={`flex ${m.from === 'driver' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 ${m.from === 'driver' ? 'rounded-br-md bg-accent text-black' : 'rounded-bl-md border border-line bg-sheet'}`}>
              {m.from !== 'driver' && <p className="text-[13px] font-bold text-ink2">{m.sender_name}</p>}
              <p className="text-[16px] leading-snug">{m.body}</p>
              <p className={`td-num mt-0.5 text-right text-[12px] ${m.from === 'driver' ? 'text-black/70' : 'text-muted'}`}>
                {timeOf(m.created_at)}
                {m.from === 'driver' && (m.read ? ', read' : '')}
              </p>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>

      {messages !== null && !canSend && (
        <p className="flex items-center gap-2 border-t border-line bg-sheet px-4 pb-[calc(0.9rem+env(safe-area-inset-bottom))] pt-3 text-[15px] text-ink2">
          <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
          This ride is over, so messages are closed. They are kept for 90 days.
        </p>
      )}
      {canSend && (
        <div className="border-t border-line bg-sheet px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-3">
            {(tinydrop?.quick_replies ?? []).map((q) => (
              <button key={q.key} type="button" disabled={sending} onClick={() => send({ quick_key: q.key })} className="min-h-[44px] shrink-0 rounded-full border-2 border-black px-4 text-[15px] font-semibold">
                {q.text}
              </button>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) void send({ body: text.trim() });
            }}
          >
            <input className="field min-h-[48px] flex-1 text-[16px]" placeholder={`Message ${firstName(name)}'s family`} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} aria-label="Message" />
            <button type="submit" disabled={sending || !text.trim()} aria-label="Send" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-black text-accent disabled:opacity-50">
              <Send className="h-5 w-5" />
            </button>
          </form>
          {error && <p className="mt-2 text-[14px] font-semibold text-bad">{error}</p>}
        </div>
      )}
    </div>
  );
}
