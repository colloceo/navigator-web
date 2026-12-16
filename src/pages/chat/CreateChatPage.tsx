import { useCallback, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Loader2, Search } from 'lucide-react';
import { Avatar } from '../../components/ui/Avatar';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { useResource } from '../../hooks/useResource';
import { asList } from '../../services/api';
import type { ChatChannel, ChatParticipant } from '../../types';

export function CreateChatPage() {
  const api = useApi();
  const { driver } = useAuth();
  const navigate = useNavigate();
  const load = useCallback((signal: AbortSignal) => api('chat-channels/available-participants', { signal }).then((r) => asList<ChatParticipant>(r)), [api]);
  const { data: people, loading, error } = useResource(load, [load]);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const toggle = (id: string) => setPicked((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  const shown = (people ?? []).filter((p) => p.id !== driver?.user && (p.name ?? '').toLowerCase().includes(query.trim().toLowerCase()));

  // With no name typed, the conversation is named after the people in it.
  const pickedNames = (people ?? []).filter((p) => picked.includes(p.id)).map((p) => (p.name ?? '').split(' ')[0]).filter(Boolean);
  const autoName = pickedNames.length <= 3 ? pickedNames.join(', ') : `${pickedNames.slice(0, 3).join(', ')} and ${pickedNames.length - 3} more`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!picked.length) {
      setSaveError('Pick at least one person to talk to.');
      return;
    }
    setBusy(true);
    setSaveError(null);
    try {
      const channel = await api<ChatChannel>('chat-channels', { method: 'POST', body: { name: name.trim() || autoName || 'Conversation', participants: [driver?.user, ...picked].filter(Boolean) } });
      navigate(`/chat/${channel.id}`, { replace: true });
    } catch (err) {
      setSaveError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="lg:p-8">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-sheet/95 px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] backdrop-blur lg:static lg:rounded-t-2xl lg:border lg:px-3">
        <button type="button" onClick={() => navigate('/chat')} aria-label="Back to chats" className="icon-btn">
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <p className="text-[15px] font-semibold text-ink">New conversation</p>
      </header>
      <form onSubmit={submit} className="mx-auto max-w-2xl space-y-4 p-4 pb-28 lg:rounded-b-2xl lg:border lg:border-t-0 lg:border-line lg:bg-sheet lg:p-6">
        <div>
          <label htmlFor="chat-name" className="label">
            Name <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id="chat-name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={autoName || 'For example, Westlands deliveries'} />
        </div>
        <div>
          <p className="label">People {picked.length > 0 && <span className="text-accent">({picked.length} selected)</span>}</p>
          <div className="relative mb-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input className="field pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search people" />
          </div>
          {error && <ErrorNote message={error} />}
          {loading && !people ? (
            <LoadingSpinner className="py-6" />
          ) : (
            <ul className="max-h-[45dvh] divide-y divide-line overflow-y-auto rounded-xl border border-line">
              {shown.length === 0 && (
                <li className="p-4 text-sm text-ink2">{query.trim() ? `No one matches “${query.trim()}”.` : 'Nobody to add yet.'}</li>
              )}
              {shown.map((p) => {
                const on = picked.includes(p.id);
                return (
                  <li key={p.id}>
                    <button type="button" onClick={() => toggle(p.id)} aria-pressed={on} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-card">
                      <Avatar name={p.name} src={p.avatar_url} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-sm text-ink">{p.name}</span>
                      <span className={`flex h-5 w-5 items-center justify-center rounded-md border ${on ? 'border-accent bg-accent text-on-accent' : 'border-line'}`}>
                        {on && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {saveError && <ErrorNote message={saveError} />}
        <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Start conversation
        </button>
      </form>
    </div>
  );
}
