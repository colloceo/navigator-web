import { asList, request } from './api';
import type { ChatChannel, Driver, Order } from '../types';

/**
 * Opens the chat between this driver and the order's customer, as the app does:
 * the order's own channel if it has one, else an existing two-person room, else a new one.
 */
export async function customerChannelId(token: string | null, order: Order, driver: Driver): Promise<string> {
  const fromMeta = (order.meta as { chat_channel_id?: string } | null)?.chat_channel_id;
  if (fromMeta) return fromMeta;

  const customer = order.customer;
  if (!customer?.id) throw new Error('This order has no customer to chat with.');
  let customerUser = customer.user ?? null;
  if (!customerUser) {
    // Customers are contacts underneath; the contact record carries the user to chat with.
    const contactId = customer.id.replace(/^customer_/, 'contact_');
    const contact = await request<{ user?: string | { id?: string } }>(`contacts/${contactId}`, { token });
    customerUser = typeof contact?.user === 'string' ? contact.user : contact?.user?.id ?? null;
  }
  if (!customerUser) throw new Error("This customer doesn't have an account to chat with.");
  if (!driver.user) throw new Error('Your account is missing its user id. Sign out and in again.');

  const channels = asList<ChatChannel>(await request('chat-channels', { token, query: { sort: '-created_at' } }));
  const existing = channels.find((c) => {
    const users = (c.participants ?? []).map((p) => p.user);
    return users.length === 2 && users.includes(customerUser!) && users.includes(driver.user!);
  });
  if (existing) return existing.id;

  const created = await request<ChatChannel>('chat-channels', {
    method: 'POST',
    token,
    body: { name: `${driver.name ?? 'Driver'} x Customer: ${customer.name ?? ''}`.trim(), participants: [customerUser, driver.user] },
  });
  return created.id;
}
