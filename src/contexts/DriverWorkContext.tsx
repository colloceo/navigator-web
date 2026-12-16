import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useApi, useAuth } from './AuthContext';
import { useChannel } from './RealtimeContext';
import { useDriverOrders } from '../hooks/useDriverOrders';
import { useResource } from '../hooks/useResource';
import { asList } from '../services/api';
import type { ChatChannel } from '../types';
import { groupOrders, type OrderGroups } from '../utils/orderGroups';

type DriverWork = {
  orders: ReturnType<typeof useDriverOrders>;
  /** Null until the first load. */
  groups: OrderGroups | null;
  /** Unread messages across all conversations. */
  chatUnread: number;
};

const DriverWorkContext = createContext<DriverWork | undefined>(undefined);

/**
 * Loads the driver's orders and conversations once for the whole standard interface, so the tab bar
 * counts, the dashboard and the Orders tab share one copy and one poll.
 */
export function DriverWorkProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const { driver } = useAuth();
  const { pathname } = useLocation();
  const orders = useDriverOrders({ includeRecent: true, pollMs: 30000 });

  const loadChats = useCallback(
    (signal: AbortSignal) => api('chat-channels', { query: { sort: '-created_at' }, signal }).then((r) => asList<ChatChannel>(r)),
    [api]
  );
  const chats = useResource(loadChats, [loadChats], { pollMs: 30000, enabled: !!driver?.id });
  useChannel(driver?.user ? `user.${driver.user}` : null, () => void chats.reload(true));
  // Reading a conversation clears its count: look again when the driver moves around Chat.
  useEffect(() => {
    if (pathname.startsWith('/chat')) void chats.reload(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const groups = useMemo(() => (orders.data ? groupOrders(orders.data) : null), [orders.data]);
  const chatUnread = useMemo(() => (chats.data ?? []).reduce((sum, c) => sum + (Number(c.unread_count) || 0), 0), [chats.data]);

  const value = useMemo(() => ({ orders, groups, chatUnread }), [orders, groups, chatUnread]);
  return <DriverWorkContext.Provider value={value}>{children}</DriverWorkContext.Provider>;
}

export function useDriverWork() {
  const ctx = useContext(DriverWorkContext);
  if (!ctx) throw new Error('useDriverWork must be used inside DriverWorkProvider');
  return ctx;
}
