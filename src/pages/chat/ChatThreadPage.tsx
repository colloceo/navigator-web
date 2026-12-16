import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ImagePlus, Loader2, RotateCw, SendHorizonal, Users } from 'lucide-react';
import { ChatParticipants } from './ChatParticipants';
import { Sheet } from '../../components/ui/Sheet';
import { useChannel } from '../../contexts/RealtimeContext';
import { uploadBase64 } from '../../services/files';
import { photoToBase64 } from '../../utils/image';
import { Avatar } from '../../components/ui/Avatar';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { useResource } from '../../hooks/useResource';
import type { ChatChannel, ChatMessage } from '../../types';
import { clock, dayDivider, parseDate } from '../../utils/format';
import { channelMessages, channelTitle, myParticipant, senderId, senderOf } from './chatUtils';

const QUICK_REPLIES = ["I'm on my way", 'I have arrived', 'Running a few minutes late', 'Please call me'];

/** Keeps the thread the height of the visible area, so the phone keyboard never hides the composer. */
function useVisibleHeight() {
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setHeight(vv.height);
    update();
    vv.addEventListener('resize', update);
    return () => vv.removeEventListener('resize', update);
  }, []);
  return height;
}

export function ChatThreadPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const api = useApi();
  const { driver, token } = useAuth();
  const height = useVisibleHeight();

  const load = useCallback((signal: AbortSignal) => api<ChatChannel>(`chat-channels/${id}`, { signal }), [api, id]);
  const { data: channel, error, loading, reload } = useResource(load, [load], { pollMs: 8000 });
  // New messages, receipts and participant changes all arrive on the channel's own socket channel.
  useChannel(id ? `chat.${id}` : null, () => void reload(true), 300);
  const [showPeople, setShowPeople] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [pending, setPending] = useState<ChatMessage[]>([]);
  // Messages that didn't reach the server stay in the thread so the driver can send them again.
  const [failed, setFailed] = useState<{ id: string; content: string }[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const me = myParticipant(channel, driver);
  const others = (channel?.participants ?? []).filter((p) => p.id !== me?.id);
  const serverMessages = channel ? channelMessages(channel) : [];
  const messages = [...serverMessages, ...pending.filter((p) => !serverMessages.some((m) => m.id === p.id))].sort(
    (a, b) => (parseDate(a.created_at)?.getTime() ?? 0) - (parseDate(b.created_at)?.getTime() ?? 0)
  );

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  // Mark what the driver can see as read (best effort, like the app).
  useEffect(() => {
    if (!me) return;
    const unread = serverMessages.filter((m) => senderId(m) !== me.id && senderId(m) !== 'system').slice(-1)[0];
    if (unread) api(`chat-channels/read-message/${unread.id}`, { method: 'POST', body: { participant: me.id } }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id, serverMessages.length]);

  const send = async (text: string, retryId?: string) => {
    const content = text.trim();
    if (!content || sending) return;
    if (!me) {
      setSendError("You're not a participant in this conversation, so you can't reply here.");
      return;
    }
    setSending(true);
    setSendError(null);
    if (retryId) setFailed((prev) => prev.filter((f) => f.id !== retryId));
    try {
      const sent = await api<ChatMessage>(`chat-channels/${id}/send-message`, { method: 'POST', body: { sender: me.id, content } });
      setPending((prev) => [...prev, sent?.id ? sent : { id: `local-${Date.now()}`, content, created_at: new Date().toISOString(), sender: me }]);
      if (!retryId) setDraft('');
      void reload(true);
    } catch {
      setFailed((prev) => [...prev, { id: retryId ?? `failed-${Date.now()}`, content }]);
      if (!retryId) setDraft('');
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const sendPhoto = async (file?: File | null) => {
    if (!file || !me) return;
    setUploading(true);
    setSendError(null);
    try {
      const data = await photoToBase64(file);
      const uploaded = await uploadBase64(token, data, {
        file_name: `chat-${Date.now()}.jpg`,
        type: 'chat_channel',
        subject_type: 'chat_attachment',
        subject_id: id,
      });
      await api(`chat-channels/${id}/send-message`, { method: 'POST', body: { sender: me.id, content: '', file: uploaded.id } });
      void reload(true);
    } catch (err) {
      setSendError((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(draft);
  };

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [draft]);

  return (
    <div
      className="fixed inset-x-0 top-0 z-40 flex flex-col bg-bg lg:static lg:z-auto lg:mt-6 lg:h-[calc(100dvh-3rem)] lg:overflow-hidden lg:rounded-xl lg:border lg:border-line"
      style={{ height: height ? `${height}px` : '100dvh' }}
    >
      <header className="flex items-center gap-2 border-b border-line bg-sheet px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))]">
        <button type="button" onClick={() => navigate('/chat')} aria-label="Back to chats" className="icon-btn">
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        {channel && (
          <>
            <Avatar name={channelTitle(channel, me)} src={others[0]?.avatar_url} online={others[0]?.is_online} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-ink">{channelTitle(channel, me)}</p>
              <p className="truncate text-xs text-muted">{others.length ? others.map((p) => p.name).join(', ') : 'Only you'}</p>
            </div>
            <button type="button" onClick={() => setShowPeople(true)} aria-label="People in this conversation" className="icon-btn">
              <Users className="h-5 w-5" aria-hidden="true" />
            </button>
          </>
        )}
      </header>

      <div ref={scrollRef} role="log" aria-label="Messages" className="flex-1 overflow-y-auto overscroll-contain px-3 py-4">
        {loading && !channel ? (
          <LoadingSpinner />
        ) : error && !channel ? (
          <ErrorNote message={error} onRetry={() => reload()} />
        ) : messages.length === 0 && failed.length === 0 ? (
          <p className="mt-10 text-center text-sm text-muted">No messages yet. Say hello.</p>
        ) : (
          messages.map((message, i) => {
            const date = parseDate(message.created_at) ?? new Date();
            const prev = messages[i - 1];
            const prevDate = prev ? parseDate(prev.created_at) : null;
            const newDay = !prevDate || prevDate.toDateString() !== date.toDateString();
            const sid = senderId(message);
            const system = sid === 'system';
            const mine = !!me && sid === me.id;
            const grouped = !newDay && prev && senderId(prev) === sid;
            const sender = senderOf(message);
            return (
              <Fragment key={message.id}>
                {newDay && (
                  <div className="my-3 flex justify-center">
                    <span className="rounded-full bg-card px-3 py-1 text-xs font-semibold text-ink2">{dayDivider(date)}</span>
                  </div>
                )}
                {system ? (
                  <p className="my-2 px-6 text-center text-xs text-muted">{message.content}</p>
                ) : (
                  <div className={`flex ${mine ? 'justify-end' : 'justify-start'} ${grouped ? 'mt-0.5' : 'mt-3'}`}>
                    <div className={`max-w-[80%] rounded-[18px] px-3.5 py-2 ${mine ? 'rounded-br-md bg-accent text-on-accent' : 'rounded-bl-md bg-sheet text-ink'}`}>
                      {!mine && !grouped && others.length > 1 && sender?.name && <p className="mb-0.5 text-xs font-semibold text-accent">{sender.name}</p>}
                      {(message.attachments ?? []).map((a, j) =>
                        a.url && (a.content_type ?? 'image').startsWith('image') ? (
                          <a key={a.id ?? j} href={a.url} target="_blank" rel="noreferrer" className="mb-1 block">
                            <img src={a.url} alt={`Photo from ${mine ? 'you' : sender?.name ?? 'someone'}, ${clock(date)}`} className="max-h-64 rounded-xl object-cover" />
                          </a>
                        ) : a.url ? (
                          <a key={a.id ?? j} href={a.url} target="_blank" rel="noreferrer" className="mb-1 block text-sm underline">
                            {a.original_filename ?? 'Attachment'}
                          </a>
                        ) : null
                      )}
                      {message.content && <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">{message.content}</p>}
                      <p className={`mt-0.5 text-right text-xs ${mine ? 'text-on-accent/90' : 'text-muted'}`}>{clock(date)}</p>
                    </div>
                  </div>
                )}
              </Fragment>
            );
          })
        )}
        {failed.map((f) => (
          <div key={f.id} className="mt-3 flex flex-col items-end">
            <p className="max-w-[80%] whitespace-pre-wrap break-words rounded-[18px] rounded-br-md border border-bad/40 bg-bad/10 px-3.5 py-2 text-[15px] leading-snug text-ink">{f.content}</p>
            <button
              type="button"
              disabled={sending}
              onClick={() => send(f.content, f.id)}
              className="mt-0.5 inline-flex min-h-[44px] items-center gap-1.5 px-1 text-xs font-semibold text-bad"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" /> Not sent. Tap to retry
            </button>
          </div>
        ))}
      </div>

      <div className="border-t border-line bg-sheet px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2">
        {sendError && (
          <div className="mb-2">
            <ErrorNote message={sendError} compact />
          </div>
        )}
        {!draft && (
          <div className="-mx-3 mb-2 flex gap-2 overflow-x-auto px-3">
            {QUICK_REPLIES.map((reply) => (
              <button
                key={reply}
                type="button"
                disabled={sending}
                onClick={() => send(reply)}
                className="min-h-[44px] shrink-0 rounded-full border border-line bg-raised px-3.5 text-sm font-medium text-ink2 hover:border-accent hover:text-ink lg:min-h-[36px]"
              >
                {reply}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={onSubmit} className="flex items-end gap-2">
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => sendPhoto(e.target.files?.[0]).finally(() => (e.target.value = ''))} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading || !me}
            aria-label="Send a photo"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink2 hover:bg-card hover:text-ink disabled:opacity-40"
          >
            {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
          </button>
          <textarea
            ref={inputRef}
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) {
                e.preventDefault();
                void send(draft);
              }
            }}
            placeholder="Message"
            aria-label="Message"
            className="field max-h-32 flex-1 resize-none rounded-[20px] py-2.5"
          />
          <button type="submit" disabled={!draft.trim() || sending} aria-label="Send" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent disabled:opacity-40">
            {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <SendHorizonal className="h-5 w-5" />}
          </button>
        </form>
      </div>
      <Sheet open={showPeople} title="People" onClose={() => setShowPeople(false)}>
        {channel && <ChatParticipants channel={channel} me={me} onChanged={() => reload(true)} />}
      </Sheet>
    </div>
  );
}
