import { useNavigate } from 'react-router-dom';
import { TdPageHeader, useShell } from '../TinyDropShell';
import { timeOf } from '../api';
import { PushCard } from '../components/PushCard';

const TONE: Record<string, string> = {
  alert: 'bg-bad',
  livery: 'bg-accent',
  safe: 'bg-ok',
};

/** Everything the school and families sent this driver, newest first. */
export function AlertsPage() {
  const { alerts } = useShell();
  const navigate = useNavigate();

  return (
    <div>
      <TdPageHeader
        title="Alerts"
        subtitle={alerts.unread ? `${alerts.unread} unread` : 'All caught up'}
        action={
          alerts.unread > 0 ? (
            <button type="button" onClick={() => alerts.markRead()} className="min-h-[44px] rounded-xl border border-line px-3 text-[14px] font-bold">
              Mark all read
            </button>
          ) : undefined
        }
      />
      <PushCard />
      {alerts.alerts.length === 0 ? (
        <p className="px-4 pt-6 text-[16px] text-ink2">Alerts about your trips appear here: children not riding, messages from parents, and changes from the school.</p>
      ) : (
        <ul className="mx-4 mt-3 divide-y divide-line rounded-2xl border border-line bg-sheet">
          {alerts.alerts.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => {
                  if (!a.read_at) void alerts.markRead([a.id]);
                  navigate(a.url || '/school');
                }}
                className="flex w-full items-start gap-3 px-4 py-3.5 text-left"
              >
                <span className={`mt-1.5 h-3 w-3 shrink-0 rounded-sm ${a.read_at ? 'bg-line' : TONE[a.tone] ?? 'bg-black'}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={`text-[16px] ${a.read_at ? 'font-semibold text-ink2' : 'font-bold'}`}>{a.title}</span>
                    <span className="td-num shrink-0 text-[13px] text-muted">{timeOf(a.created_at)}</span>
                  </span>
                  <span className="mt-0.5 block text-[15px] text-ink2">{a.body}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
