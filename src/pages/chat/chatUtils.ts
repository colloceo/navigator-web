import type { ChatChannel, ChatMessage, ChatParticipant, Driver } from '../../types';

export function senderOf(message: ChatMessage): ChatParticipant | null {
  return message.sender && typeof message.sender === 'object' ? message.sender : null;
}

export function senderId(message: ChatMessage): string | null {
  return typeof message.sender === 'string' ? message.sender : message.sender?.id ?? null;
}

/** The driver's own participant record: people are matched by user, messages are sent by participant. */
export function myParticipant(channel: ChatChannel | null | undefined, driver: Driver | null): ChatParticipant | null {
  if (!channel || !driver?.user) return null;
  return channel.participants?.find((p) => p.user === driver.user) ?? null;
}

export function channelTitle(channel: ChatChannel, me: ChatParticipant | null): string {
  if (channel.title) return channel.title;
  if (channel.name) return channel.name;
  const others = (channel.participants ?? []).filter((p) => p.id !== me?.id).map((p) => p.name).filter(Boolean);
  return others.length ? others.join(', ') : 'Conversation';
}

/** Channels carry either `messages` or a `feed` that mixes messages with system logs. */
export function channelMessages(channel: ChatChannel & { feed?: { type: string; data: any; created_at: string }[] }): ChatMessage[] {
  if (Array.isArray(channel.feed)) {
    return channel.feed
      .map((item) =>
        item.type === 'message'
          ? (item.data as ChatMessage)
          : { id: `log-${item.data?.id ?? item.created_at}`, content: item.data?.resolved_content ?? '', created_at: item.created_at, sender: 'system' }
      )
      .filter((m) => m && m.content);
  }
  return Array.isArray(channel.messages) ? channel.messages : [];
}
