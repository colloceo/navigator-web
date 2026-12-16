import type { ReactNode } from 'react';
import type { Tone } from '../../utils/orderStatus';

// A 10% tint keeps every tone's text at 4.5:1 or better in light mode.
const TONES: Record<Tone, string> = {
  accent: 'bg-accent/10 text-accent',
  ok: 'bg-ok/10 text-ok',
  warn: 'bg-warn/10 text-warn',
  bad: 'bg-bad/10 text-bad',
  muted: 'bg-muted/10 text-muted',
};

export function Badge({ tone = 'accent', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${TONES[tone]}`}>
      {children}
    </span>
  );
}
