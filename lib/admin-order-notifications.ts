'use client';

const READ_ORDERS_STORAGE_PREFIX = 'adyora_admin_read_order_ids_v1';
export const ADMIN_READ_ORDERS_EVENT = 'adyora:admin-read-orders-changed';

export interface OrderNotificationRow {
  id: string;
  payment_status: string;
  order_status: string;
  created_at?: string;
}

function getStorageKey(adminKey?: string): string {
  const suffix = (adminKey || 'default').trim().toLowerCase();
  return `${READ_ORDERS_STORAGE_PREFIX}:${suffix}`;
}

/**
 * Determines whether an order qualifies for the admin "new / unread inbox" counter.
 * Only real verified PAID orders that haven't been shipped/delivered/cancelled/refunded yet
 * count as actionable unread inbox orders (preventing abandoned Pending/Failed checkouts
 * or old Delivered orders from spamming the badge).
 */
export function isActionableInboxOrder(order: OrderNotificationRow): boolean {
  if (order.payment_status !== 'Paid') return false;
  if (
    order.order_status === 'Shipped' ||
    order.order_status === 'Delivered' ||
    order.order_status === 'Cancelled' ||
    order.order_status === 'Refunded'
  ) {
    return false;
  }
  return true;
}

export function getReadOrderIds(adminKey?: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(getStorageKey(adminKey));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((id): id is string => typeof id === 'string'));
    }
  } catch {
    // ignore storage errors
  }
  return new Set();
}

function persistReadOrderIds(ids: Set<string>, adminKey?: string): void {
  if (typeof window === 'undefined') return;
  try {
    // Cap stored IDs at 1000 most-recent entries to keep localStorage tiny
    const arr = Array.from(ids);
    const trimmed = arr.length > 1000 ? arr.slice(arr.length - 1000) : arr;
    window.localStorage.setItem(getStorageKey(adminKey), JSON.stringify(trimmed));
    window.dispatchEvent(new CustomEvent(ADMIN_READ_ORDERS_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function markOrderAsRead(orderId: string, adminKey?: string): Set<string> {
  const current = getReadOrderIds(adminKey);
  if (!orderId || current.has(orderId)) return current;
  current.add(orderId);
  persistReadOrderIds(current, adminKey);
  return current;
}

export function markOrdersAsRead(orderIds: string[], adminKey?: string): Set<string> {
  const current = getReadOrderIds(adminKey);
  let changed = false;
  for (const id of orderIds) {
    if (id && !current.has(id)) {
      current.add(id);
      changed = true;
    }
  }
  if (changed) {
    persistReadOrderIds(current, adminKey);
  }
  return current;
}

export function isOrderUnread(
  order: OrderNotificationRow,
  readIds: Set<string>
): boolean {
  return isActionableInboxOrder(order) && !readIds.has(order.id);
}

export function countUnreadOrders(
  orders: OrderNotificationRow[],
  readIds: Set<string>
): number {
  let count = 0;
  for (const order of orders) {
    if (isOrderUnread(order, readIds)) {
      count++;
    }
  }
  return count;
}
