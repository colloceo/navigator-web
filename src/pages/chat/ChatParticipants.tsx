import { useCallback, useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { Avatar } from '../../components/ui/Avatar';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { useApi } from '../../contexts/AuthContext';
import { useResource } from '../../hooks/useResource';
import { asList } from '../../services/api';
import type { ChatChannel, ChatParticipant } from '../../types';

/** Who is in the conversation, with add and remove, as in the app's participants panel. */
export function ChatParticipants({ channel, me, onChanged }: { channel: ChatChannel; me: ChatParticipant | null; onChanged: () => void }) {
  const api = useApi();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    (signal: AbortSignal) => api('chat-channels/available-participants', { query: { channel: channel.id }, signal }).then((r) => asList<ChatParticipant>(r)),
    [api, channel.id]
  );
  const { data: available, loading } = useResource(load, [load], { enabled: adding });
  const inChannel = new Set((channel.participants ?? []).map((p) => p.user));

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {error && <ErrorNote message={error} />}
      <ul className="divide-y divide-line rounded-xl border border-line">
        {(channel.participants ?? []).map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-3.5 py-2.5">
            <Avatar name={p.name} src={p.avatar_url} online={p.is_online} size="sm" />
            <span className="min-w-0 flex-1 truncate text-sm text-ink">
              {p.name}
              {p.id === me?.id && <span className="text-muted"> (you)</span>}
            </span>
            {p.id !== me?.id && (
              <button
                type="button"
                aria-label={`Remove ${p.name}`}
                disabled={!!busy}
                onClick={() => window.confirm(`Remove ${p.name} from this conversation?`) && act(p.id, () => api(`chat-channels/remove-participant/${p.id}`, { method: 'DELETE' }))}
                className="icon-btn -my-2 -mr-2 text-muted hover:text-bad"
              >
                {busy === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
              </button>
            )}
          </li>
        ))}
      </ul>

      {!adding ? (
        <button type="button" className="btn-quiet w-full" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" /> Add people
        </button>
      ) : loading && !available ? (
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-accent" />
      ) : (
        <div>
          <p className="label">Add someone</p>
          <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {(available ?? []).filter((p) => !inChannel.has(p.id)).length === 0 && <li className="p-3.5 text-sm text-muted">Everyone is already here.</li>}
            {(available ?? [])
              .filter((p) => !inChannel.has(p.id))
              .map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => act(`add-${p.id}`, () => api(`chat-channels/${channel.id}/add-participant`, { method: 'POST', body: { user: p.id } }))}
                    className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-card"
                  >
                    <Avatar name={p.name} src={p.avatar_url} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm text-ink">{p.name}</span>
                    {busy === `add-${p.id}` ? <Loader2 className="h-4 w-4 animate-spin text-accent" /> : <Plus className="h-4 w-4 text-accent" />}
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}
