import { useCallback, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download, FileText, Loader2, Pencil, Reply, Trash2 } from 'lucide-react';
import { Avatar } from '../../components/ui/Avatar';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useApi } from '../../contexts/AuthContext';
import { useResource } from '../../hooks/useResource';
import { asList } from '../../services/api';
import type { Comment, Order, Proof } from '../../types';
import { dayLabel, orderNumber, relative, titleize } from '../../utils/format';
import { statusLabel } from '../../utils/statusLabels';

const SECTIONS = { timeline: 'Timeline', documents: 'Documents & proof of delivery', comments: 'Comments' } as const;
type Section = keyof typeof SECTIONS;

export function OrderSectionPage() {
  const { id = '', section = '' } = useParams();
  const navigate = useNavigate();
  const api = useApi();
  const load = useCallback((signal: AbortSignal) => api<Order>(`orders/${id}`, { signal }), [api, id]);
  const { data: order, error, loading } = useResource(load, [load]);

  if (!(section in SECTIONS)) return <Navigate to={`/orders/${id}`} replace />;
  const key = section as Section;

  return (
    <div className="lg:p-8">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-sheet/95 px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] backdrop-blur lg:static lg:rounded-t-2xl lg:border lg:px-3">
        <button type="button" onClick={() => navigate(`/orders/${id}`, { replace: true })} aria-label="Back to order" className="icon-btn">
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-ink">{SECTIONS[key]}</p>
          {order && <p className="truncate font-mono text-xs text-muted">{orderNumber(order)}</p>}
        </div>
      </header>
      <div className="mx-auto max-w-2xl p-4 lg:rounded-b-2xl lg:border lg:border-t-0 lg:border-line lg:bg-sheet lg:p-6">
        {loading && !order ? (
          <LoadingSpinner />
        ) : !order ? (
          <ErrorNote message={error ?? 'Order not found.'} />
        ) : key === 'timeline' ? (
          <Timeline order={order} />
        ) : key === 'documents' ? (
          <Documents order={order} />
        ) : (
          <Comments order={order} />
        )}
      </div>
    </div>
  );
}

function Timeline({ order }: { order: Order }) {
  // Built from the order's own dates, as the app does.
  const events = [
    { label: 'Created', at: order.created_at },
    { label: 'Scheduled for', at: order.scheduled_at },
    { label: 'Dispatched', at: order.dispatched_at },
    { label: 'Started', at: order.started_at },
    { label: `Now: ${statusLabel(order.status)}`, at: order.updated_at },
  ].filter((e) => e.at);
  return (
    <ol className="relative ml-2 border-l-2 border-line">
      {events.map((e, i) => (
        <li key={e.label} className="relative pb-6 pl-5 last:pb-0">
          <span className={`absolute -left-[7px] top-1 h-3 w-3 rounded-full ${i === events.length - 1 ? 'bg-accent' : 'bg-ink2'}`} aria-hidden="true" />
          <p className="text-sm font-semibold text-ink">
            {e.label}
            {i === events.length - 1 && <span className="sr-only">, latest</span>}
          </p>
          <p className="text-xs text-muted">{dayLabel(e.at)}</p>
        </li>
      ))}
    </ol>
  );
}

function Documents({ order }: { order: Order }) {
  const api = useApi();
  const load = useCallback((signal: AbortSignal) => api(`orders/${order.id}/proofs`, { signal }).then((r) => asList<Proof>(r)), [api, order.id]);
  const { data: proofs, loading, error } = useResource(load, [load]);
  const files = order.files ?? [];

  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-2 text-sm font-bold text-ink2">Proof of delivery</h2>
        {loading && !proofs ? (
          <LoadingSpinner className="py-6" />
        ) : error ? (
          <ErrorNote message={error} />
        ) : !proofs?.length ? (
          <p className="text-sm text-ink2">No proof captured yet.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {proofs.map((p) => {
              const url = p.url ?? p.file?.url ?? null;
              return (
                <li key={p.id} className="overflow-hidden rounded-xl border border-line">
                  {url ? (
                    <a href={url} target="_blank" rel="noreferrer">
                      <img src={url} alt={`Proof of delivery${p.remarks ? `, ${p.remarks}` : ''}${p.created_at ? `, ${dayLabel(p.created_at)}` : ''}`} className="aspect-square w-full bg-white object-contain" />
                    </a>
                  ) : (
                    <div className="flex aspect-square items-center justify-center bg-card p-3 text-center font-mono text-xs text-ink">{p.raw_data ?? 'Scanned code'}</div>
                  )}
                  <p className="truncate px-2.5 py-2 text-xs text-ink2">{p.remarks || relative(p.created_at) || 'Proof'}</p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section>
        <h2 className="mb-2 text-sm font-bold text-ink2">Documents</h2>
        {files.length === 0 ? (
          <p className="text-sm text-ink2">No documents on this order.</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {files.map((f, i) => (
              <li key={f.id ?? i}>
                <a href={f.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-3 hover:bg-card">
                  <FileText className="h-5 w-5 text-accent" />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{f.original_filename ?? 'Document'}</span>
                  <Download className="h-4 w-4 text-muted" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Comments({ order }: { order: Order }) {
  const api = useApi();
  const load = useCallback((signal: AbortSignal) => api(`orders/${order.id}/comments`, { signal }).then((r) => asList<Comment>(r)), [api, order.id]);
  const { data, loading, error, reload } = useResource(load, [load]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);

  const post = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setBusy(true);
    setPostError(null);
    try {
      await api('comments', { method: 'POST', body: { content: draft.trim(), subject: order.id } });
      setDraft('');
      void reload(true);
    } catch (err) {
      setPostError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={post} className="space-y-2">
        <textarea className="field min-h-20" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a comment for dispatch" aria-label="New comment" />
        {postError && <ErrorNote message={postError} />}
        <div className="flex justify-end">
          <button type="submit" className="btn-primary" disabled={busy || !draft.trim()}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Post
          </button>
        </div>
      </form>
      {error && <ErrorNote message={error} onRetry={() => reload()} />}
      {loading && !data ? (
        <LoadingSpinner />
      ) : !data?.length ? (
        <EmptyState title="No comments yet" description="Comments from dispatch about this order appear here." />
      ) : (
        <ul className="space-y-3">
          {data.map((c) => (
            <CommentItem key={c.id} comment={c} onChanged={() => reload(true)} />
          ))}
        </ul>
      )}
    </div>
  );
}

function CommentItem({ comment, onChanged, depth = 0 }: { comment: Comment; onChanged: () => void; depth?: number }) {
  const api = useApi();
  const [mode, setMode] = useState<'view' | 'reply' | 'edit'>('view');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setMode('view');
      setText('');
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className={depth ? 'ml-6 border-l-2 border-line pl-3' : ''}>
      <div className="rounded-xl border border-line bg-raised p-3.5">
        <div className="flex items-center gap-2.5">
          <Avatar name={comment.author?.name} src={comment.author?.avatar_url} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{comment.author?.name ?? 'Someone'}</p>
            <p className="text-xs text-muted">{relative(comment.created_at)}</p>
          </div>
        </div>
        {mode === 'edit' ? (
          <textarea className="field mt-2 min-h-16" value={text} onChange={(e) => setText(e.target.value)} aria-label="Edit comment" />
        ) : (
          <p className="mt-2 whitespace-pre-wrap text-sm text-ink">{comment.content}</p>
        )}
        {mode === 'reply' && <textarea className="field mt-2 min-h-16" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a reply" aria-label="Reply" autoFocus />}
        {error && (
          <div className="mt-2">
            <ErrorNote message={error} compact />
          </div>
        )}
        <div className="mt-1 flex flex-wrap gap-x-1 text-sm font-semibold lg:text-xs">
          {mode === 'view' ? (
            <>
              <button type="button" className="inline-flex min-h-[44px] items-center gap-1 px-2 text-accent lg:min-h-[32px]" onClick={() => setMode('reply')}>
                <Reply className="h-3.5 w-3.5" aria-hidden="true" /> Reply
              </button>
              {comment.editable && (
                <>
                  <button
                    type="button"
                    className="inline-flex min-h-[44px] items-center gap-1 px-2 text-ink2 lg:min-h-[32px]"
                    onClick={() => {
                      setText(comment.content);
                      setMode('edit');
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                  </button>
                  <button
                    type="button"
                    className="inline-flex min-h-[44px] items-center gap-1 px-2 text-bad lg:min-h-[32px]"
                    disabled={busy}
                    onClick={() => window.confirm('Delete this comment?') && act(() => api(`comments/${comment.id}`, { method: 'DELETE' }))}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn-primary px-3 py-1.5 lg:text-xs"
                disabled={busy || !text.trim()}
                onClick={() =>
                  act(() =>
                    mode === 'reply'
                      ? api('comments', { method: 'POST', body: { content: text.trim(), parent: comment.id } })
                      : api(`comments/${comment.id}`, { method: 'PUT', body: { content: text.trim() } })
                  )
                }
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {mode === 'reply' ? 'Reply' : 'Save'}
              </button>
              <button type="button" className="min-h-[44px] px-2 text-ink2 lg:min-h-[32px]" onClick={() => setMode('view')}>
                Cancel
              </button>
            </>
          )}
        </div>
      </div>
      {!!comment.replies?.length && (
        <ul className="mt-2 space-y-2">
          {comment.replies.map((r) => (
            <CommentItem key={r.id} comment={r} onChanged={onChanged} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}
