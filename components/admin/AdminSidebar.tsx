'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  ShoppingBag,
  FolderKanban,
  Home,
  Compass,
  PanelBottom,
  Settings,
  ClipboardList,
  Users,
  TicketPercent,
  FileText,
  ExternalLink,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { createClient } from '@/utils/supabase/client';
import { OFFICIAL_ADYORA_LOGO_URL } from '@/lib/cloudinary';
import {
  ADMIN_READ_ORDERS_EVENT,
  countUnreadOrders,
  getReadOrderIds,
  type OrderNotificationRow,
} from '@/lib/admin-order-notifications';

const ADMIN_NAV = [
  { label: 'Dashboard', href: '/admin', icon: LayoutDashboard },
  { label: 'Products', href: '/admin/products', icon: ShoppingBag },
  { label: 'Categories', href: '/admin/categories', icon: FolderKanban },
  { label: 'Homepage CMS', href: '/admin/homepage', icon: Home },
  { label: 'Navigation', href: '/admin/navigation', icon: Compass },
  { label: 'Footer CMS', href: '/admin/footer', icon: PanelBottom },
  { label: 'Website Settings', href: '/admin/settings', icon: Settings },
  { label: 'Orders', href: '/admin/orders', icon: ClipboardList },
  { label: 'Customers', href: '/admin/customers', icon: Users },
  { label: 'Coupons', href: '/admin/coupons', icon: TicketPercent },
  { label: 'Pages & Policies', href: '/admin/pages', icon: FileText },
];

export function AdminSidebar({ adminEmail }: { adminEmail: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const [actionableOrders, setActionableOrders] = useState<OrderNotificationRow[]>(
    []
  );
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [badgePulse, setBadgePulse] = useState(false);
  const prevUnreadRef = useRef<number>(0);
  const ordersRef = useRef<OrderNotificationRow[]>([]);

  const recomputeUnread = useCallback((rows?: OrderNotificationRow[]) => {
    const source = rows ?? ordersRef.current;
    const readIds = getReadOrderIds();
    const nextCount = countUnreadOrders(source, readIds);
    if (nextCount > prevUnreadRef.current && prevUnreadRef.current >= 0) {
      setBadgePulse(true);
      window.setTimeout(() => setBadgePulse(false), 3000);
    }
    prevUnreadRef.current = nextCount;
    setUnreadCount(nextCount);
  }, []);

  const fetchActionableOrders = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('orders')
        .select('id, payment_status, order_status, created_at')
        .eq('payment_status', 'Paid')
        .in('order_status', ['Pending', 'Confirmed', 'Processing'])
        .order('created_at', { ascending: false })
        .limit(200);

      if (!error && Array.isArray(data)) {
        const rows = data as OrderNotificationRow[];
        ordersRef.current = rows;
        setActionableOrders(rows);
        recomputeUnread(rows);
      }
    } catch {
      // non-fatal
    }
  }, [recomputeUnread]);

  useEffect(() => {
    fetchActionableOrders();

    const supabase = createClient();
    const channel = supabase
      .channel('admin-sidebar-unread-orders')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
        },
        () => {
          fetchActionableOrders();
        }
      )
      .subscribe();

    const handleReadSync = () => {
      recomputeUnread();
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        fetchActionableOrders();
      }
    };

    // Fallback polling every 25s in case Realtime websocket drops silently
    const pollInterval = window.setInterval(fetchActionableOrders, 25000);

    window.addEventListener(ADMIN_READ_ORDERS_EVENT, handleReadSync);
    window.addEventListener('storage', handleReadSync);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(pollInterval);
      supabase.removeChannel(channel);
      window.removeEventListener(ADMIN_READ_ORDERS_EVENT, handleReadSync);
      window.removeEventListener('storage', handleReadSync);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [fetchActionableOrders, recomputeUnread]);

  // Keep state synchronized when actionableOrders updates
  useEffect(() => {
    recomputeUnread(actionableOrders);
  }, [actionableOrders, recomputeUnread]);

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  const unreadLabel = unreadCount > 99 ? '99+' : String(unreadCount);

  const navContent = (
    <div className="flex h-full flex-col bg-[#080808] text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
        <div>
          <img
            src={OFFICIAL_ADYORA_LOGO_URL}
            alt="ADYORA"
            className="h-8 w-auto object-contain"
          />
          <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-400">
            ADMIN CMS
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-neutral-400 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === '/admin'
              ? pathname === '/admin'
              : pathname.startsWith(item.href);
          const isOrdersTab = item.href === '/admin/orders';

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider transition ${
                isActive
                  ? 'bg-[#0066FF] text-white'
                  : 'text-neutral-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-4 w-4 flex-shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>

              {isOrdersTab && unreadCount > 0 && (
                <span
                  title={`${unreadCount} unread order${unreadCount === 1 ? '' : 's'}`}
                  aria-label={`${unreadCount} unread order${unreadCount === 1 ? '' : 's'}`}
                  className={`relative ml-auto inline-flex h-5 min-w-[20px] flex-shrink-0 items-center justify-center rounded-full bg-[#FF2D2D] px-1.5 text-[10px] font-black leading-none text-white shadow-sm ring-2 ${
                    isActive ? 'ring-white/90' : 'ring-[#080808]'
                  }`}
                >
                  {badgePulse && (
                    <span className="absolute inset-0 rounded-full bg-[#FF2D2D] animate-ping opacity-75" />
                  )}
                  <span className="relative">{unreadLabel}</span>
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4 space-y-2">
        <p className="truncate text-[11px] text-neutral-400">{adminEmail}</p>
        <Link
          href="/"
          target="_blank"
          className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-300 hover:text-[#0066FF]"
        >
          <ExternalLink className="h-3.5 w-3.5" /> View Live Storefront
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2 pt-1 text-xs font-bold uppercase tracking-wider text-red-400 hover:text-red-300"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Header Bar */}
      <div className="flex items-center justify-between bg-[#080808] px-4 py-3 text-white lg:hidden print:hidden">
        <img
          src={OFFICIAL_ADYORA_LOGO_URL}
          alt="ADYORA ADMIN"
          className="h-7 w-auto object-contain"
        />
        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <Link
              href="/admin/orders"
              title={`${unreadCount} unread order${unreadCount === 1 ? '' : 's'}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#FF2D2D] px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white shadow-sm"
            >
              <ClipboardList className="h-3 w-3" />
              <span>{unreadLabel}</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="relative p-1 text-white"
            aria-label="Open admin menu"
          >
            <Menu className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF2D2D] px-1 text-[9px] font-black leading-none text-white ring-2 ring-[#080808]">
                {unreadLabel}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 print:hidden">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64">{navContent}</div>
        </div>
      )}
    </>
  );
}
