import { TriangleAlert, X } from 'lucide-react';

/** Something went partly wrong but the main thing worked (e.g. a report saved without some photos). */
export function WarnNote({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  return (
    <div role="status" className="flex items-start gap-2.5 rounded-lg border border-warn/30 bg-warn/10 py-1 pl-3.5 pr-1 text-sm text-warn">
      <TriangleAlert className="mt-2 h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="flex-1 py-1.5">{message}</span>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-warn/10 lg:h-9 lg:w-9">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** The message under a form field that needs fixing; link it with aria-describedby. */
export function FieldError({ id, message }: { id: string; message?: string | null }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-sm font-medium text-bad">
      {message}
    </p>
  );
}
