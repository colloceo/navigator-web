import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Makes everything outside `el` inert (not focusable, hidden from screen readers) and returns a
 * function that undoes it. The sheet renders in place, so this walks up from it to the body and
 * marks the siblings at each level, leaving the sheet's own ancestors alone.
 */
function inertOutside(el: HTMLElement): () => void {
  const marked: Element[] = [];
  let node: HTMLElement | null = el;
  while (node && node !== document.body) {
    const parent: HTMLElement | null = node.parentElement;
    if (!parent) break;
    for (const sibling of Array.from(parent.children)) {
      if (sibling !== node && !sibling.hasAttribute('inert') && sibling.tagName !== 'SCRIPT') {
        sibling.setAttribute('inert', '');
        marked.push(sibling);
      }
    }
    node = parent;
  }
  return () => marked.forEach((m) => m.removeAttribute('inert'));
}

/**
 * Bottom sheet on phones, centred dialog on wider screens. Focus moves into the sheet, stays there
 * while it is open and goes back to where it was after. With `confirmClose` (say what would be lost,
 * e.g. "Discard this photo?"), a stray tap outside does nothing and Escape or Close asks first.
 */
export function Sheet({
  open,
  title,
  onClose,
  confirmClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  confirmClose?: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const guardRef = useRef(confirmClose);
  guardRef.current = confirmClose;
  const [asking, setAsking] = useState(false);
  const askingRef = useRef(asking);
  askingRef.current = asking;

  const requestClose = () => {
    if (guardRef.current) setAsking(true);
    else onCloseRef.current();
  };
  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  useEffect(() => {
    if (!open) {
      setAsking(false);
      return;
    }
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const restoreInert = panel.current ? inertOutside(panel.current.parentElement ?? panel.current) : () => undefined;
    // Start at the title so a screen reader announces what opened; Tab goes on to the controls.
    // A field that asked for focus (autoFocus) keeps it.
    if (!panel.current?.contains(document.activeElement)) heading.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (askingRef.current) setAsking(false);
        else requestCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel.current) return;
      const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === heading.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      restoreInert();
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        className="absolute inset-0 cursor-default bg-black/60"
        onClick={() => !confirmClose && onClose()}
      />
      <div ref={panel} className="relative max-h-[88dvh] w-full overflow-y-auto rounded-t-2xl border border-line bg-sheet pb-[env(safe-area-inset-bottom)] sm:max-w-lg sm:rounded-2xl">
        <div className="sticky top-0 z-10 border-b border-line bg-sheet px-5 py-3">
          <div className="flex items-center justify-between gap-3">
            <h2 ref={heading} tabIndex={-1} className="text-base font-bold text-ink focus:outline-none">
              {title}
            </h2>
            <button type="button" onClick={requestClose} aria-label="Close" className="icon-btn -mr-2.5 text-muted">
              <X className="h-5 w-5" />
            </button>
          </div>
          {asking && confirmClose && (
            <div role="alertdialog" aria-label={confirmClose} className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-warn/10 px-3 py-2">
              <p className="min-w-0 flex-1 text-sm font-semibold text-warn">{confirmClose}</p>
              <button type="button" className="btn-quiet min-h-[44px] px-3 lg:min-h-[36px]" onClick={() => setAsking(false)} autoFocus>
                Keep going
              </button>
              <button
                type="button"
                className="btn-danger min-h-[44px] px-3 lg:min-h-[36px]"
                onClick={() => {
                  setAsking(false);
                  onClose();
                }}
              >
                Discard
              </button>
            </div>
          )}
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
