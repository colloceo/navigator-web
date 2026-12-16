import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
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
  /** When the orders on screen were last loaded, or null before the first load. */
  ordersUpdatedAt: Date | null;
  /** The driver's conversations, shared so Chat and the tab count use one copy. */
  chats: ReturnType<typeof useResource<ChatChannel[]>>;
  /** Unread messages across all conversations. */
  chatUnread: number;
};

const DriverWorkContext = createContext<DriverWork | undefined>(undefined);

/**
 * Loads the driver's orders and conversations once for the whole standard interface, so the tab bar
 * counts, the dashboard, the Orders tab and Chat share one copy and one poll.
 */
export function DriverWorkProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const { driver } = useAuth();
  const { pathname } = useLocation();
  const orders = useDriverOrders({ includeRecent: true, pollMs: 30000 });

  // The orders stay on screen when a reload fails; this says how old they are.
  const [ordersUpdatedAt, setOrdersUpdatedAt] = useState<Date | null>(null);
  useEffect(() => {
    if (orders.data) setOrdersUpdatedAt(new Date());
  }, [orders.data]);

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

  const value = useMemo(
    () => ({ orders, groups, ordersUpdatedAt, chats, chatUnread }),
    [orders, groups, ordersUpdatedAt, chats, chatUnread]
  );
  return <DriverWorkContext.Provider value={value}>{children}</DriverWorkContext.Provider>;
}

/**
 * What to tell the driver when the orders could not be loaded: with no signal it says so, and when
 * older orders are still on screen it says how old they are, so a gap never reads as "no work".
 */
export function ordersProblem(error: string | null, updatedAt: Date | null, online: boolean): string | null {
  if (!error) return null;
  const since = updatedAt ? updatedAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : null;
  if (!online) return since ? `No signal. Showing your orders from ${since}.` : "No signal. Your orders can't load until it returns.";
  return since ? `Couldn't refresh your orders. Showing them from ${since}.` : `Couldn't load your orders. ${error}`;
}

export function useDriverWork() {
  const ctx = useContext(DriverWorkContext);
  if (!ctx) throw new Error('useDriverWork must be used inside DriverWorkProvider');
  return ctx;
}
