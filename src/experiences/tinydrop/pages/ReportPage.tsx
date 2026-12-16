import { useState } from 'react';
import { CarFront, Clock, HeartPulse, ShieldAlert, Siren, TrafficCone, UserRoundX, Users } from 'lucide-react';
import { useApi, useAuth } from '../../../contexts/AuthContext';
import { currentPoint } from '../../../hooks/useLocation';
import { Sheet } from '../../../components/ui/Sheet';
import { DelaySheet, SosSheet } from '../components/SafetySheets';
import { TdPageHeader, useShell } from '../TinyDropShell';
import { tripLabel } from '../api';

/** School-bus issues, stored as Fleetbase issues so the school sees them with every other report. */
const ISSUES = [
  { key: 'breakdown', label: 'Bus breakdown', icon: CarFront, type: 'vehicle', category: 'Mechanical Problems', priority: 'critical' },
  { key: 'accident', label: 'Accident', icon: ShieldAlert, type: 'route', category: 'Safety Concerns', priority: 'critical' },
  { key: 'traffic', label: 'Road closed or heavy traffic', icon: TrafficCone, type: 'route', category: 'Blocked Routes', priority: 'medium' },
  { key: 'behaviour', label: 'Student behaviour', icon: Users, type: 'operational', category: 'Communication', priority: 'medium' },
  { key: 'medical', label: 'A child is unwell', icon: HeartPulse, type: 'driver', category: 'Health and Safety Violations', priority: 'critical' },
  { key: 'stranger', label: 'Unknown adult at a gate', icon: UserRoundX, type: 'security', category: 'Physical Security', priority: 'high' },
] as const;

type IssueKind = (typeof ISSUES)[number];

function IssueSheet({ issue, onClose }: { issue: IssueKind | null; onClose: () => void }) {
  const api = useApi();
  const { driver } = useAuth();
  const { active } = useShell();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!issue) return;
    setBusy(true);
    setError(null);
    try {
      const tag = active ? `[TinyDrop ${tripLabel(active)} ${active.public_id}${active.vehicle_plate ? `, ${active.vehicle_plate}` : ''}] ` : '[TinyDrop] ';
      await api('issues', {
        method: 'POST',
        body: {
          driver: driver?.id,
          type: issue.type,
          category: issue.category,
          priority: issue.priority,
          status: 'pending',
          report: `${tag}${issue.label}. ${text.trim()}`.trim(),
          location: await currentPoint(),
        },
      });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={!!issue}
      title={issue?.label ?? 'Report'}
      onClose={() => {
        setDone(false);
        setText('');
        onClose();
      }}
    >
      {done ? (
        <div>
          <p className="td-display text-[22px]">Report sent</p>
          <p className="mt-2 text-[16px]">The school can see it now, with your location and trip.</p>
        </div>
      ) : (
        <div>
          <label className="label" htmlFor="td-issue">
            What happened?
          </label>
          <textarea id="td-issue" className="field min-h-[120px] text-[16px]" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Where, who and what you did" />
          {issue?.priority === 'critical' && <p className="mt-2 text-[14px] font-semibold text-bad">If anyone is in danger, use SOS instead: it alerts the school immediately.</p>}
          {error && <p className="mt-2 text-[15px] font-semibold text-bad">{error}</p>}
          <button type="button" disabled={busy || !text.trim()} onClick={submit} className="btn-primary mt-4 min-h-[56px] w-full text-[17px]">
            {busy ? 'Sending' : 'Send report'}
          </button>
        </div>
      )}
    </Sheet>
  );
}

export function ReportPage() {
  const { active } = useShell();
  const [sos, setSos] = useState(false);
  const [late, setLate] = useState(false);
  const [issue, setIssue] = useState<IssueKind | null>(null);
  const running = active?.status === 'in_progress' || active?.status === 'scheduled';

  return (
    <div>
      <TdPageHeader title="Report" subtitle={active ? tripLabel(active) : 'No trip right now'} />
      <div className="space-y-3 px-4">
        <button type="button" disabled={!active} onClick={() => setSos(true)} className="flex min-h-[76px] w-full items-center gap-4 rounded-2xl bg-bad px-5 text-left text-white disabled:opacity-50">
          <Siren className="h-8 w-8 shrink-0" aria-hidden="true" />
          <span>
            <span className="block text-[19px] font-bold">SOS</span>
            <span className="block text-[14px] opacity-90">Emergency: the school gets your location now</span>
          </span>
        </button>
        <button type="button" disabled={!running} onClick={() => setLate(true)} className="flex min-h-[72px] w-full items-center gap-4 rounded-2xl border-2 border-black bg-accent px-5 text-left text-black disabled:opacity-50">
          <Clock className="h-7 w-7 shrink-0" aria-hidden="true" />
          <span>
            <span className="block text-[18px] font-bold">Running late</span>
            <span className="block text-[14px]">Tell every family still waiting</span>
          </span>
        </button>
      </div>

      <h2 className="px-4 pb-2 pt-6 text-[14px] font-bold text-muted">Report a problem</h2>
      <ul className="mx-4 divide-y divide-line rounded-2xl border border-line bg-sheet">
        {ISSUES.map((i) => (
          <li key={i.key}>
            <button type="button" onClick={() => setIssue(i)} className="flex min-h-[60px] w-full items-center gap-3 px-4 text-left text-[16px] font-semibold">
              <i.icon className={`h-6 w-6 shrink-0 ${i.priority === 'critical' ? 'text-bad' : 'text-ink2'}`} aria-hidden="true" />
              {i.label}
            </button>
          </li>
        ))}
      </ul>

      {active && <SosSheet trip={active} open={sos} onClose={() => setSos(false)} />}
      {active && <DelaySheet trip={active} open={late} onClose={() => setLate(false)} />}
      <IssueSheet issue={issue} onClose={() => setIssue(null)} />
    </div>
  );
}
