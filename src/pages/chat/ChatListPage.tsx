import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { MessagesSquare, Plus } from 'lucide-react';
import { PageHeader } from '../../components/layout/AppShell';
import { Avatar } from '../../components/ui/Avatar';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { useChannel } from '../../contexts/RealtimeContext';
import { useResource } from '../../hooks/useResource';
import { asList } from '../../services/api';
import type { ChatChannel } from '../../types';
import { parseDate } from '../../utils/format';
import { channelTitle, myParticipant, senderOf } from './chatUtils';
import { format, isToday, isYesterday } from 'date-fns';

function stamp(value?: string): string {
  const date = parseDate(value);
  if (!date) return '';
  if (isToday(date)) return format(date, 'HH:mm');
  if (isYesterday(date)) return 'Yesterday';
  return format(date, 'dd/MM/yy');
}

export function ChatListPage() {
  const api = useApi();
  const { driver } = useAuth();
  const load = useCallback((signal: AbortSignal) => api('chat-channels', { query: { sort: '-created_at' }, signal }).then((r) => asList<ChatChannel>(r)), [api]);
  const { data, error, loading, reload } = useResource(load, [load], { pollMs: 15000 });
  useChannel(driver?.user ? `user.${driver.user}` : null, () => void reload(true));

  const channels = [...(data ?? [])].sort((a, b) => {
    const ta = parseDate(a.last_message?.created_at ?? a.updated_at ?? a.created_at)?.getTime() ?? 0;
    const tb = parseDate(b.last_message?.created_at ?? b.updated_at ?? b.created_at)?.getTime() ?? 0;
    return tb - ta;
  });

  return (
    <div>
      <PageHeader
        title="Chat"
        action={
          <Link to="/chat/new" className="btn-primary">
            <Plus className="h-4 w-4" /> New
          </Link>
        }
      />
      <div className="px-4 lg:px-8">
        {error && <ErrorNote message={error} onRetry={() => reload()} />}
        {loading && !data ? (
          <LoadingSpinner label="Loading conversations…" />
        ) : channels.length === 0 && !error ? (
          <EmptyState
            icon={<MessagesSquare className="h-6 w-6" />}
            title="No conversations yet"
            description="Chats with dispatch and customers about your orders appear here."
            action={
              <Link to="/chat/new" className="btn-quiet">
                <Plus className="h-4 w-4" /> Start one
              </Link>
            }
          />
        ) : (
          <ul className="panel divide-y divide-line overflow-hidden">
            {channels.map((channel) => {
              const me = myParticipant(channel, driver);
              const other = (channel.participants ?? []).find((p) => p.id !== me?.id);
              const last = channel.last_message;
              const lastSender = last ? senderOf(last) : null;
              const mine = !!me && lastSender?.id === me.id;
              const unread = (channel.unread_count ?? 0) > 0;
              return (
                <li key={channel.id}>
                  <Link to={`/chat/${channel.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-card/60">
                    <Avatar name={channelTitle(channel, me)} src={other?.avatar_url} online={other?.is_online} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className={`truncate text-[15px] ${unread ? 'font-bold' : 'font-semibold'} text-ink`}>{channelTitle(channel, me)}</p>
                        <span className={`shrink-0 text-xs ${unread ? 'font-semibold text-accent' : 'text-muted'}`}>{stamp(last?.created_at ?? channel.created_at)}</span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p className={`truncate text-sm ${unread ? 'text-ink' : 'text-ink2'}`}>
                          {last ? (
                            <>
                              {mine ? 'You: ' : lastSender?.name ? `${lastSender.name.split(' ')[0]}: ` : ''}
                              {last.content.replace(/\s*\n\s*/g, ' ')}
                            </>
                          ) : (
                            <span className="italic text-muted">No messages yet</span>
                          )}
                        </p>
                        {unread && (
                          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-bad px-1.5 text-xs font-bold text-on-bad">
                            <span aria-hidden="true">{channel.unread_count}</span>
                            <span className="sr-only">{channel.unread_count === 1 ? '1 unread message' : `${channel.unread_count} unread messages`}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
