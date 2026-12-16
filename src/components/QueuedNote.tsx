import { CloudUpload, TriangleAlert, X } from 'lucide-react';
import { dismissFailed, SAVED_NOTE, useStatusQueue } from '../services/statusQueue';

/**
 * Status changes saved with no signal for one order (or all orders), and any the server refused
 * once they were sent. Shows nothing when there is nothing to say.
 */
export function QueuedNote({ orderId, className = '' }: { orderId?: string; className?: string }) {
  const { items, failed } = useStatusQueue(orderId);
  if (!items.length && !failed.length) return null;
  return (
    <div className={`space-y-2 ${className}`}>
      {items.length > 0 && (
        <p role="status" className="flex items-start gap-2 rounded-lg bg-warn/10 px-3 py-2 text-sm font-semibold text-warn">
          <CloudUpload className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {items.length === 1 ? `${items[0].label}: ${SAVED_NOTE.toLowerCase()}.` : `${items.length} updates saved, sending when there's signal.`}
          </span>
        </p>
      )}
      {failed.map((f) => (
        <div key={f.id} role="alert" className="flex items-start gap-2 rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="font-semibold">{f.label} was not saved.</span> {f.error}
          </span>
          <button type="button" onClick={() => dismissFailed(f.id)} aria-label="Dismiss" className="icon-btn -my-2.5 -mr-2 shrink-0 text-bad hover:bg-bad/10 hover:text-bad">
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
