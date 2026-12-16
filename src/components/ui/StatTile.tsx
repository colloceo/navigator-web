import type { ReactNode } from 'react';

/** One labelled figure (jobs done, earned today). Put it inside a <dl>. */
export function StatTile({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-lg bg-card px-2 py-3 text-center">
      <dt className="text-xs font-medium text-ink2">{label}</dt>
      <dd className="mt-0.5 text-base font-bold tabular-nums text-ink">{value}</dd>
      {hint && <dd className="mt-0.5 text-xs text-muted">{hint}</dd>}
    </div>
  );
}
