import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Sheet } from './Sheet';

/**
 * Asks once before a step that can't be undone (finishing an order, declining an offer). Cancel is
 * first and quiet; the action is the full-width button the driver means to press.
 */
export function ConfirmSheet({
  open,
  title,
  body,
  confirmLabel,
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Sheet open={open} title={title} onClose={onCancel}>
      {body && <div className="text-[15px] text-ink2">{body}</div>}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" className="btn-quiet" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="button" className={tone === 'danger' ? 'btn-danger' : 'btn-primary'} onClick={onConfirm} disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}
