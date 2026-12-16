import { AlertCircle } from 'lucide-react';

/** What went wrong, with a way to try again. `compact` fits inline under a control. */
export function ErrorNote({ message, onRetry, compact = false }: { message: string; onRetry?: () => void; compact?: boolean }) {
  return (
    <div
      role="alert"
      className={`flex items-start gap-2.5 rounded-lg border border-bad/30 bg-bad/10 text-bad ${compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-3 text-sm'}`}
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="flex-1">{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="-my-2 min-h-[44px] shrink-0 font-semibold underline underline-offset-2 lg:min-h-0">
          Try again
        </button>
      )}
    </div>
  );
}
