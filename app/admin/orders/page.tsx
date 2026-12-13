'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  FileText,
  Check,
  CheckCheck,
  X,
  Printer,
  Calendar,
  RefreshCw,
  Download,
  ShieldCheck,
} from 'lucide-react';
import { createClient } from '@/utils/supabase/client';
import { getOptimizedCloudinaryUrl } from '@/lib/cloudinary';
import {
  formatDateIst,
  isLast7DaysIst,
  isTodayIst,
  isYesterdayIst,
} from '@/lib/date-ist';
import {
  ADMIN_READ_ORDERS_EVENT,
  countUnreadOrders,
  getReadOrderIds,
  isOrderUnread,
  markOrderAsRead,
  markOrdersAsRead,
} from '@/lib/admin-order-notifications';
import type { Order, OrderStatus, PaymentStatus } from '@/types/database';

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
  'Refunded',
];

const PAYMENT_STATUSES: PaymentStatus[] = [
  'Pending',
  'Paid',
  'Failed',
  'Refunded',
];

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<'ALL' | 'UNREAD' | 'TODAY' | 'YESTERDAY' | 'LAST_7_DAYS'>('ALL');
  const [readOrderIds, setReadOrderIds] = useState<Set<string>>(new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [saving, setSaving] = useState(false);
  const [updatingRowId, setUpdatingRowId] = useState<string | null>(null);
  const [syncingPayments, setSyncingPayments] = useState(false);
  const [checkingOrderId, setCheckingOrderId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  const getPaymentBadgeClasses = (status: PaymentStatus) => {
    switch (status) {
      case 'Paid':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'Failed':
        return 'bg-red-100 text-red-800 border-red-300';
      case 'Refunded':
        return 'bg-neutral-200 text-neutral-800 border-neutral-300';
      default:
        return 'bg-amber-100 text-amber-800 border-amber-300';
    }
  };

  const getOrderStatusClasses = (status: OrderStatus) => {
    switch (status) {
      case 'Confirmed':
        return 'bg-blue-50 text-blue-800 border-blue-300';
      case 'Processing':
        return 'bg-indigo-50 text-indigo-800 border-indigo-300';
      case 'Shipped':
        return 'bg-purple-50 text-purple-800 border-purple-300';
      case 'Delivered':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'Cancelled':
        return 'bg-red-100 text-red-800 border-red-300';
      case 'Refunded':
        return 'bg-neutral-200 text-neutral-800 border-neutral-300';
      default:
        return 'bg-amber-50 text-amber-800 border-amber-300';
    }
  };

  const handleMarkOrderRead = useCallback((orderId: string) => {
    const next = markOrderAsRead(orderId);
    setReadOrderIds(new Set(next));
  }, []);

  const handleOpenOrder = useCallback(
    (order: Order) => {
      handleMarkOrderRead(order.id);
      setSelectedOrder({ ...order });
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [handleMarkOrderRead]
  );

  const handleMarkAllUnreadAsRead = () => {
    const unreadIds = orders
      .filter((o) => isOrderUnread(o, readOrderIds))
      .map((o) => o.id);
    if (unreadIds.length === 0) return;
    const next = markOrdersAsRead(unreadIds);
    setReadOrderIds(new Set(next));
  };

  const handleInlineUpdate = async (
    order: Order,
    patch: { order_status?: OrderStatus; payment_status?: PaymentStatus }
  ) => {
    handleMarkOrderRead(order.id);
    setUpdatingRowId(order.id);
    setStatusMsg('');

    try {
      const res = await fetch('/api/admin/orders/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          ...patch,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed');

      const updated: Order = data.order;
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? { ...o, ...updated, order_items: updated.order_items ?? o.order_items }
            : o
        )
      );
      if (selectedOrder?.id === order.id) {
        setSelectedOrder((prev) =>
          prev
            ? { ...prev, ...updated, order_items: updated.order_items ?? prev.order_items }
            : null
        );
      }

      setStatusMsg(
        data.emailTriggered
          ? `Order #${order.order_number} updated & Brevo "${data.emailTriggered}" email sent.`
          : `Order #${order.order_number} updated.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setUpdatingRowId(null);
    }
  };

  const fetchOrders = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const supabase = createClient();
    const { data } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .order('created_at', { ascending: false });
    setOrders((data as Order[]) || []);
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => {
    setReadOrderIds(getReadOrderIds());
    fetchOrders();

    // Live instant incoming orders sync (Instagram/Facebook inbox style)
    const supabase = createClient();
    const channel = supabase
      .channel('admin-orders-page-live')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
        },
        () => {
          fetchOrders(true);
        }
      )
      .subscribe();

    const syncReadState = () => {
      setReadOrderIds(getReadOrderIds());
    };

    window.addEventListener(ADMIN_READ_ORDERS_EVENT, syncReadState);
    window.addEventListener('storage', syncReadState);

    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener(ADMIN_READ_ORDERS_EVENT, syncReadState);
      window.removeEventListener('storage', syncReadState);
    };
  }, [fetchOrders]);

  const unreadOrdersCount = countUnreadOrders(orders, readOrderIds);

  // Strict IST (Asia/Kolkata) calendar day filters — never UTC server midnight
  const countToday = orders.filter((o) => isTodayIst(o.created_at)).length;
  const countYesterday = orders.filter((o) => isYesterdayIst(o.created_at)).length;
  const countLast7Days = orders.filter((o) => isLast7DaysIst(o.created_at)).length;

  // All-Time Verified Paid & Non-Cancelled Totals (1-to-1 exact match with Admin Dashboard)
  const verifiedPaidOrders = orders.filter(
    (o) =>
      o.payment_status === 'Paid' &&
      o.order_status !== 'Cancelled' &&
      o.order_status !== 'Refunded'
  );
  const verifiedPaidRevenue = verifiedPaidOrders.reduce(
    (sum, o) => sum + Number(o.total_amount || 0),
    0
  );

  const isEligibleForLabel = (o: Order) =>
    o.payment_status === 'Paid' &&
    o.order_status !== 'Pending' &&
    o.order_status !== 'Cancelled' &&
    o.order_status !== 'Refunded';

  // Layer 3 UPI Recovery: Bulk "Sync Payments" & per-order "Check Paid"
  const handleSyncPayments = async (orderId?: string) => {
    if (orderId) setCheckingOrderId(orderId);
    else setSyncingPayments(true);
    setStatusMsg('');

    try {
      const res = await fetch('/api/admin/orders/sync-payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderId ? { orderId } : {}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Payment sync failed');

      if (orderId) {
        const detail = data.details?.[0];
        if (detail?.outcome === 'recovered_paid') {
          setStatusMsg(
            `✓ Order #${detail.orderNumber} verified PAID via Razorpay (${detail.note}) & confirmed!`
          );
        } else if (detail?.outcome === 'marked_failed') {
          setStatusMsg(
            `Order #${detail.orderNumber} marked Payment Failed per Razorpay.`
          );
        } else {
          setStatusMsg(
            `Order #${detail?.orderNumber || ''}: ${detail?.note || 'No captured payment found in Razorpay yet.'}`
          );
        }
      } else {
        setStatusMsg(
          `Payment Sync complete: checked ${data.checked} order(s), recovered ${data.recovered} paid UPI/online order(s), marked ${data.markedFailed} failed.`
        );
      }

      await fetchOrders();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Payment sync failed');
    } finally {
      setSyncingPayments(false);
      setCheckingOrderId(null);
    }
  };

  // 1-Click CSV Dispatch Manifest Export (Oldest -> Newest, strictly Paid & Confirmed)
  const handleExportDispatchCsv = () => {
    const sourceList =
      selectedIds.size > 0
        ? orders.filter((o) => selectedIds.has(o.id) && isEligibleForLabel(o))
        : filteredOrders.filter(isEligibleForLabel);

    if (sourceList.length === 0) {
      setStatusMsg(
        'No verified PAID & confirmed orders available to export in the dispatch manifest.'
      );
      return;
    }

    const sortedOldestFirst = [...sourceList].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );

    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '').replace(/\r?\n/g, ' ');
      return `"${s.replace(/"/g, '""')}"`;
    };

    const headers = [
      'Order Number',
      'Order Date (IST)',
      'Customer Name',
      'Phone',
      'Email',
      'Address Line 1',
      'Address Line 2',
      'City',
      'State',
      'Pincode',
      'Items (Qty x Name [Size / Color])',
      'Courier',
      'Tracking / AWB',
      'Payment Status',
      'Order Status',
    ];

    const rows = sortedOldestFirst.map((o) => {
      const addr = o.shipping_address;
      const itemsText = (o.order_items || [])
        .map(
          (it) =>
            `${it.quantity}x ${it.product_name}${it.size || it.colour ? ` [${[it.size, it.colour].filter(Boolean).join(' / ')}]` : ''}`
        )
        .join('; ');

      return [
        o.order_number,
        formatDateIst(o.created_at),
        addr?.full_name || o.customer_name,
        addr?.phone || o.customer_phone,
        o.customer_email,
        addr?.address_line1 || '',
        addr?.address_line2 || '',
        addr?.city || '',
        addr?.state || '',
        addr?.postal_code || '',
        itemsText,
        o.courier_name || '',
        o.tracking_number || '',
        o.payment_status,
        o.order_status,
      ]
        .map(escapeCsv)
        .join(',');
    });

    const csv = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `adyora-dispatch-manifest-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg(
      `Exported ${sortedOldestFirst.length} verified paid order(s) to CSV dispatch manifest.`
    );
  };

  const filteredOrders = orders.filter((o) => {
    const matchesStatus =
      statusFilter === 'ALL' || o.order_status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      o.order_number.toLowerCase().includes(q) ||
      o.customer_name.toLowerCase().includes(q) ||
      o.customer_email.toLowerCase().includes(q) ||
      o.customer_phone.toLowerCase().includes(q);

    let matchesDate = true;
    if (dateFilter === 'UNREAD') matchesDate = isOrderUnread(o, readOrderIds);
    else if (dateFilter === 'TODAY') matchesDate = isTodayIst(o.created_at);
    else if (dateFilter === 'YESTERDAY') matchesDate = isYesterdayIst(o.created_at);
    else if (dateFilter === 'LAST_7_DAYS') matchesDate = isLast7DaysIst(o.created_at);

    return matchesStatus && matchesSearch && matchesDate;
  });

  // Bulk Selection Helpers
  const toggleSelectOrder = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllInView = () => {
    if (selectedIds.size === filteredOrders.length && filteredOrders.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredOrders.map((o) => o.id)));
    }
  };

  const selectTodayConfirmed = () => {
    const ids = orders
      .filter((o) => isTodayIst(o.created_at) && isEligibleForLabel(o))
      .map((o) => o.id);
    setSelectedIds(new Set(ids));
  };

  const selectConfirmedInView = () => {
    const ids = filteredOrders.filter(isEligibleForLabel).map((o) => o.id);
    setSelectedIds(new Set(ids));
  };

  const selectedOrdersList = orders.filter((o) => selectedIds.has(o.id));
  const confirmedSelectedIds = selectedOrdersList
    .filter(isEligibleForLabel)
    .map((o) => o.id);
  const pendingSelectedCount = selectedOrdersList.filter(
    (o) => !isEligibleForLabel(o)
  ).length;

  const handleUpdateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setSaving(true);
    setStatusMsg('');

    try {
      const res = await fetch('/api/admin/orders/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: selectedOrder.id,
          order_status: selectedOrder.order_status,
          payment_status: selectedOrder.payment_status,
          shipping_status: selectedOrder.shipping_status,
          tracking_number: selectedOrder.tracking_number,
          courier_name: selectedOrder.courier_name,
          order_notes: selectedOrder.order_notes,
          refund_status: selectedOrder.refund_status,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed');

      setStatusMsg(
        data.emailTriggered
          ? `Order #${selectedOrder.order_number} updated & Brevo "${data.emailTriggered}" email sent.`
          : `Order #${selectedOrder.order_number} updated.`
      );
      await fetchOrders();
      setSelectedOrder(null);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end justify-between">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[0.25em] text-[#0066FF]">
            FULFILLMENT, UPI RECOVERY &amp; DISPATCH (IST)
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-black uppercase tracking-tight">
              Order Management
            </h1>
            {unreadOrdersCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF2D2D] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-white shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                {unreadOrdersCount} Unread
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-neutral-600">
            Verified Paid (All Time):{' '}
            <strong className="text-[#080808]">
              ₹{verifiedPaidRevenue.toLocaleString('en-IN')}
            </strong>{' '}
            across{' '}
            <strong className="text-[#080808]">
              {verifiedPaidOrders.length} paid order{verifiedPaidOrders.length === 1 ? '' : 's'}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unreadOrdersCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllUnreadAsRead}
              className="inline-flex items-center gap-1.5 border border-red-300 bg-red-50 px-3.5 py-2 text-[11px] font-extrabold uppercase tracking-wider text-red-700 hover:bg-red-600 hover:text-white transition-colors"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Mark All Read ({unreadOrdersCount})</span>
            </button>
          )}
          <button
            type="button"
            disabled={syncingPayments}
            onClick={() => handleSyncPayments()}
            className="inline-flex items-center gap-1.5 border border-[#0066FF] bg-[#0066FF]/10 px-3.5 py-2 text-[11px] font-extrabold uppercase tracking-wider text-[#0066FF] hover:bg-[#0066FF] hover:text-white transition-colors disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${syncingPayments ? 'animate-spin' : ''}`}
            />
            <span>{syncingPayments ? 'Syncing Razorpay...' : 'Sync Payments'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportDispatchCsv}
            className="inline-flex items-center gap-1.5 border border-[#080808] bg-white px-3.5 py-2 text-[11px] font-extrabold uppercase tracking-wider text-[#080808] hover:bg-[#080808] hover:text-white transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV Manifest</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="border border-[#0066FF]/30 bg-[#0066FF]/10 px-4 py-3 text-xs font-bold">
          {statusMsg}
        </div>
      )}

      {/* Date & Quick Filters Bar (matching reference workflow) */}
      <div className="border border-[#E5E5E5] bg-white p-4 space-y-3">
        {/* Date Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="flex items-center gap-1 font-bold uppercase tracking-wider text-neutral-500 text-[11px] mr-1">
            <Calendar className="h-3.5 w-3.5 text-[#0066FF]" /> Date:
          </span>
          <button
            type="button"
            onClick={() => setDateFilter('ALL')}
            className={`px-3 py-1 text-[11px] font-bold rounded-full border transition-colors ${
              dateFilter === 'ALL'
                ? 'bg-black text-white border-black'
                : 'bg-neutral-50 text-neutral-700 border-neutral-300 hover:bg-neutral-100'
            }`}
          >
            All Dates ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setDateFilter('UNREAD')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold rounded-full border transition-colors ${
              dateFilter === 'UNREAD'
                ? 'bg-[#FF2D2D] text-white border-[#FF2D2D]'
                : unreadOrdersCount > 0
                ? 'bg-red-50 text-red-700 border-red-300 hover:bg-red-100'
                : 'bg-neutral-50 text-neutral-500 border-neutral-300 hover:bg-neutral-100'
            }`}
          >
            {unreadOrdersCount > 0 && (
              <span
                className={`h-2 w-2 rounded-full ${
                  dateFilter === 'UNREAD' ? 'bg-white' : 'bg-[#FF2D2D]'
                }`}
              />
            )}
            Unread ({unreadOrdersCount})
          </button>
          <button
            type="button"
            onClick={() => setDateFilter('TODAY')}
            className={`px-3 py-1 text-[11px] font-bold rounded-full border transition-colors ${
              dateFilter === 'TODAY'
                ? 'bg-black text-white border-black'
                : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
            }`}
          >
            ⚡ Today ({countToday})
          </button>
          <button
            type="button"
            onClick={() => setDateFilter('YESTERDAY')}
            className={`px-3 py-1 text-[11px] font-bold rounded-full border transition-colors ${
              dateFilter === 'YESTERDAY'
                ? 'bg-black text-white border-black'
                : 'bg-neutral-50 text-neutral-700 border-neutral-300 hover:bg-neutral-100'
            }`}
          >
            Yesterday ({countYesterday})
          </button>
          <button
            type="button"
            onClick={() => setDateFilter('LAST_7_DAYS')}
            className={`px-3 py-1 text-[11px] font-bold rounded-full border transition-colors ${
              dateFilter === 'LAST_7_DAYS'
                ? 'bg-black text-white border-black'
                : 'bg-neutral-50 text-neutral-700 border-neutral-300 hover:bg-neutral-100'
            }`}
          >
            Last 7 Days ({countLast7Days})
          </button>
        </div>

        {/* Quick Select Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-neutral-100 text-xs">
          <span className="font-bold uppercase tracking-wider text-neutral-500 text-[10px] mr-1">
            Quick Select:
          </span>
          <button
            type="button"
            onClick={selectTodayConfirmed}
            className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider border border-emerald-300 bg-emerald-50 text-emerald-800 rounded hover:bg-emerald-100"
          >
            ⚡ Today's Confirmed
          </button>
          <button
            type="button"
            onClick={selectConfirmedInView}
            className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider border border-neutral-300 bg-neutral-50 text-neutral-800 rounded hover:bg-neutral-100"
          >
            ✓ Confirmed In View
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds(new Set(filteredOrders.map((o) => o.id)))}
            className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider border border-neutral-300 bg-white text-neutral-700 rounded hover:bg-neutral-50"
          >
            All In View ({filteredOrders.length})
          </button>
          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-red-600 hover:underline"
            >
              Clear Selection
            </button>
          )}
        </div>
      </div>

      {/* Floating / Sticky Bulk Label Action Banner */}
      {selectedIds.size > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-2 border-black bg-neutral-900 p-4 text-white shadow-lg">
          <div className="flex items-center gap-3">
            <span className="bg-white text-black text-xs font-black px-2.5 py-1 uppercase">
              {selectedIds.size} Selected
            </span>
            <div className="text-xs">
              <span className="font-bold">
                {confirmedSelectedIds.length} Ready for Shipping Label
              </span>
              {pendingSelectedCount > 0 && (
                <span className="text-amber-300 ml-2 text-[11px]">
                  ({pendingSelectedCount} pending order(s) excluded)
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {confirmedSelectedIds.length > 0 ? (
              <Link
                href={`/admin/orders/labels?ids=${confirmedSelectedIds.join(',')}`}
                target="_blank"
                className="inline-flex items-center gap-2 bg-[#0066FF] px-4 py-2 text-xs font-black uppercase tracking-wider text-white hover:bg-blue-600 shadow"
              >
                <Printer className="h-4 w-4" />
                Print Selected Labels ({confirmedSelectedIds.length})
              </Link>
            ) : (
              <span className="text-xs text-neutral-400 italic">
                No confirmed orders in selection (pending orders cannot print labels)
              </span>
            )}
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="border border-white/30 px-3 py-2 text-xs font-bold uppercase hover:bg-white/10"
            >
              Deselect All
            </button>
          </div>
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center justify-between border border-[#E5E5E5] bg-white p-4">
        <div className="flex flex-1 items-center gap-2 border border-[#E5E5E5] px-3 py-2">
          <Search className="h-4 w-4 text-neutral-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Order #, customer name, email, phone..."
            className="w-full text-xs focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['ALL', ...ORDER_STATUSES].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider border ${
                statusFilter === st
                  ? 'border-[#080808] bg-[#080808] text-white'
                  : 'border-[#E5E5E5] bg-white text-[#080808]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Order Detail Drawer / Editor */}
      {selectedOrder && (
        <form
          onSubmit={handleUpdateOrder}
          className="border border-[#E5E5E5] bg-white p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-4">
            <div>
              <h2 className="text-sm font-black uppercase">
                Manage Order #{selectedOrder.order_number}
              </h2>
              <p className="text-xs text-neutral-500">
                Customer: {selectedOrder.customer_name} (
                {selectedOrder.customer_email} | {selectedOrder.customer_phone})
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={`/orders/${selectedOrder.id}/invoice`}
                target="_blank"
                className="inline-flex items-center gap-1 border border-[#080808] px-3 py-1.5 text-xs font-bold uppercase"
              >
                <FileText className="h-3.5 w-3.5" /> Printable Invoice
              </Link>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1 text-neutral-400 hover:text-[#080808]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Inspect Ordered Items with Color-Matched Images & Exact Price Breakdown */}
          {Array.isArray(selectedOrder.order_items) &&
            selectedOrder.order_items.length > 0 && (
              <div className="border border-[#E5E5E5] bg-[#FAFAFA] p-4 space-y-3">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500">
                  Ordered Items &amp; Variant Inspection
                </p>
                <div className="divide-y divide-[#E5E5E5]">
                  {selectedOrder.order_items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {item.image_url ? (
                          <img
                            src={getOptimizedCloudinaryUrl(item.image_url, {
                              width: 400,
                            })}
                            alt={item.product_name}
                            className="h-12 w-10 flex-shrink-0 object-cover border border-[#E5E5E5] bg-white"
                          />
                        ) : (
                          <div className="flex h-12 w-10 flex-shrink-0 items-center justify-center border border-[#E5E5E5] bg-white text-[8px] font-bold text-neutral-400">
                            ADY
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-extrabold uppercase truncate">
                            {item.product_name}
                          </p>
                          <p className="text-[11px] text-neutral-600">
                            Qty: <strong>{item.quantity}</strong>
                            {item.size ? ` • Size: ${item.size}` : ''}
                            {item.colour ? ` • Color: ${item.colour}` : ''}
                            {item.sku ? ` • SKU: ${item.sku}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="font-extrabold flex-shrink-0">
                        ₹{Number(item.line_total).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-4 border-t border-[#E5E5E5] pt-2 text-[11px] text-neutral-600">
                  <span>
                    Items Subtotal:{' '}
                    <strong className="text-[#080808]">
                      ₹{Number(selectedOrder.subtotal || 0).toLocaleString('en-IN')}
                    </strong>
                  </span>
                  {Number(selectedOrder.discount_amount || 0) > 0 && (
                    <span className="text-emerald-700">
                      Discount:{' '}
                      <strong>
                        -₹{Number(selectedOrder.discount_amount).toLocaleString('en-IN')}
                      </strong>
                    </span>
                  )}
                  <span>
                    Shipping:{' '}
                    <strong className="text-[#080808]">
                      {Number(selectedOrder.shipping_amount || 0) === 0
                        ? 'FREE'
                        : `₹${Number(selectedOrder.shipping_amount).toLocaleString('en-IN')}`}
                    </strong>
                  </span>
                  <span>
                    Total:{' '}
                    <strong className="text-[#080808]">
                      ₹{Number(selectedOrder.total_amount || 0).toLocaleString('en-IN')}
                    </strong>
                  </span>
                </div>
              </div>
            )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-neutral-600">
                Order Status (Triggers Brevo Email)
              </label>
              <select
                value={selectedOrder.order_status}
                onChange={(e) =>
                  setSelectedOrder({
                    ...selectedOrder,
                    order_status: e.target.value as OrderStatus,
                  })
                }
                className="mt-1 w-full border border-[#E5E5E5] bg-white px-3 py-2 text-xs font-bold"
              >
                {ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-neutral-600">
                Payment Status
              </label>
              <select
                value={selectedOrder.payment_status}
                onChange={(e) =>
                  setSelectedOrder({
                    ...selectedOrder,
                    payment_status: e.target.value as PaymentStatus,
                  })
                }
                className="mt-1 w-full border border-[#E5E5E5] bg-white px-3 py-2 text-xs font-bold"
              >
                {PAYMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-neutral-600">
                Shipping Status
              </label>
              <input
                type="text"
                value={selectedOrder.shipping_status}
                onChange={(e) =>
                  setSelectedOrder({
                    ...selectedOrder,
                    shipping_status: e.target.value,
                  })
                }
                className="mt-1 w-full border border-[#E5E5E5] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-neutral-600">
                Courier Partner Name
              </label>
              <input
                type="text"
                placeholder="BlueDart, Delhivery, DTDC..."
                value={selectedOrder.courier_name}
                onChange={(e) =>
                  setSelectedOrder({
                    ...selectedOrder,
                    courier_name: e.target.value,
                  })
                }
                className="mt-1 w-full border border-[#E5E5E5] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-neutral-600">
                Tracking Number / AWB
              </label>
              <input
                type="text"
                value={selectedOrder.tracking_number}
                onChange={(e) =>
                  setSelectedOrder({
                    ...selectedOrder,
                    tracking_number: e.target.value,
                  })
                }
                className="mt-1 w-full border border-[#E5E5E5] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-neutral-600">
                Refund Status
              </label>
              <input
                type="text"
                value={selectedOrder.refund_status}
                onChange={(e) =>
                  setSelectedOrder({
                    ...selectedOrder,
                    refund_status: e.target.value,
                  })
                }
                className="mt-1 w-full border border-[#E5E5E5] px-3 py-2 text-xs"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-[11px] font-bold uppercase text-neutral-600">
                Admin Order Notes
              </label>
              <textarea
                rows={2}
                value={selectedOrder.order_notes}
                onChange={(e) =>
                  setSelectedOrder({
                    ...selectedOrder,
                    order_notes: e.target.value,
                  })
                }
                className="mt-1 w-full border border-[#E5E5E5] px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E5E5E5] pt-4">
            <button
              type="button"
              onClick={() => setSelectedOrder(null)}
              className="border border-[#E5E5E5] px-4 py-2 text-xs font-bold uppercase"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 bg-[#080808] px-6 py-2 text-xs font-extrabold uppercase text-white hover:bg-[#0066FF]"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{saving ? 'Updating...' : 'Update Order & Notify Customer'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Orders Table */}
      <div className="border border-[#E5E5E5] bg-white">
        {loading ? (
          <p className="p-8 text-center text-xs text-neutral-500">
            Loading orders...
          </p>
        ) : filteredOrders.length === 0 ? (
          <p className="p-8 text-center text-xs text-neutral-500">
            No matching orders found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#F4F4F4] text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                  <th className="px-3 py-3 w-8 text-center">
                    <input
                      type="checkbox"
                      aria-label="Select all orders in view"
                      checked={
                        filteredOrders.length > 0 &&
                        selectedIds.size === filteredOrders.length
                      }
                      onChange={toggleSelectAllInView}
                      className="h-3.5 w-3.5 cursor-pointer accent-[#080808]"
                    />
                  </th>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Order Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {filteredOrders.map((order) => {
                  const isSelected = selectedIds.has(order.id);
                  const unread = isOrderUnread(order, readOrderIds);
                  const canPrintLabel = isEligibleForLabel(order);
                  const needsPaymentCheck =
                    order.payment_status === 'Pending' ||
                    order.payment_status === 'Failed';

                  return (
                    <tr
                      key={order.id}
                      className={`transition-colors ${
                        unread
                          ? 'bg-red-50/50 hover:bg-red-50 border-l-4 border-l-[#FF2D2D]'
                          : isSelected
                          ? 'bg-neutral-50 hover:bg-[#F4F4F4]/50'
                          : 'hover:bg-[#F4F4F4]/50'
                      }`}
                    >
                      <td className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Select order ${order.order_number}`}
                          checked={isSelected}
                          onChange={() => toggleSelectOrder(order.id)}
                          className="h-3.5 w-3.5 cursor-pointer accent-[#080808]"
                        />
                      </td>
                      <td className="px-4 py-3 font-extrabold">
                        <button
                          type="button"
                          onClick={() => handleOpenOrder(order)}
                          className="inline-flex items-center gap-2 text-left hover:text-[#0066FF] transition-colors"
                          title={unread ? 'Unread order — click to open & mark as read' : 'Open order details'}
                        >
                          {unread && (
                            <span
                              aria-label="Unread order"
                              className="inline-block h-2.5 w-2.5 flex-shrink-0 rounded-full bg-[#FF2D2D] shadow-sm"
                            />
                          )}
                          <span>{order.order_number}</span>
                          {unread && (
                            <span className="rounded-full bg-[#FF2D2D] px-1.5 py-0.5 text-[9px] font-black uppercase leading-none tracking-wider text-white">
                              NEW
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold">{order.customer_name}</p>
                        <p className="text-[11px] text-neutral-500">
                          {order.customer_email}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {(order.order_items || []).length} items
                      </td>
                      <td className="px-4 py-3 font-extrabold">
                        ₹{Number(order.total_amount).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Payment status for order ${order.order_number}`}
                          value={order.payment_status}
                          disabled={updatingRowId === order.id}
                          onChange={(e) =>
                            handleInlineUpdate(order, {
                              payment_status: e.target.value as PaymentStatus,
                            })
                          }
                          className={`cursor-pointer border px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider focus:outline-none disabled:opacity-50 ${getPaymentBadgeClasses(
                            order.payment_status
                          )}`}
                        >
                          {PAYMENT_STATUSES.map((st) => (
                            <option
                              key={st}
                              value={st}
                              className="bg-white text-[#080808]"
                            >
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <select
                            aria-label={`Order status for order ${order.order_number}`}
                            value={order.order_status}
                            disabled={updatingRowId === order.id}
                            onChange={(e) =>
                              handleInlineUpdate(order, {
                                order_status: e.target.value as OrderStatus,
                              })
                            }
                            className={`cursor-pointer border px-2.5 py-1 text-[11px] font-extrabold focus:outline-none disabled:opacity-50 ${getOrderStatusClasses(
                              order.order_status
                            )}`}
                          >
                            {ORDER_STATUSES.map((st) => (
                              <option
                                key={st}
                                value={st}
                                className="bg-white text-[#080808]"
                              >
                                {st}
                              </option>
                            ))}
                          </select>
                          {updatingRowId === order.id ? (
                            <span className="text-[10px] font-semibold text-[#0066FF]">
                              Updating...
                            </span>
                          ) : order.courier_name || order.tracking_number ? (
                            <span className="text-[10px] text-neutral-500">
                              {[order.courier_name, order.tracking_number]
                                .filter(Boolean)
                                .join(' • ')}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-neutral-500">
                        {formatDateIst(order.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        {needsPaymentCheck && (
                          <button
                            type="button"
                            disabled={checkingOrderId === order.id}
                            onClick={() => handleSyncPayments(order.id)}
                            title="Verify directly with Razorpay API whether customer completed UPI/online payment"
                            className="inline-flex items-center gap-1 border border-[#0066FF] bg-[#0066FF]/10 px-2 py-1 text-[10px] font-extrabold uppercase text-[#0066FF] hover:bg-[#0066FF] hover:text-white transition-colors disabled:opacity-50"
                          >
                            <ShieldCheck className="h-3 w-3" />
                            {checkingOrderId === order.id ? 'Checking...' : 'Check Paid'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenOrder(order)}
                          className={`border px-2.5 py-1 text-[11px] font-bold uppercase text-white transition-colors ${
                            unread
                              ? 'border-[#FF2D2D] bg-[#FF2D2D] hover:bg-[#080808] hover:border-[#080808]'
                              : 'border-[#080808] bg-[#080808] hover:bg-[#0066FF] hover:border-[#0066FF]'
                          }`}
                        >
                          {unread ? 'Open' : 'Manage'}
                        </button>
                        <Link
                          href={`/orders/${order.id}/invoice`}
                          target="_blank"
                          onClick={() => handleMarkOrderRead(order.id)}
                          className="inline-block border border-[#E5E5E5] px-2 py-1 text-[11px] font-bold uppercase hover:bg-neutral-50"
                        >
                          Invoice
                        </Link>
                        {!canPrintLabel ? (
                          <span
                            title="Only verified PAID & confirmed orders can generate shipping labels"
                            className="inline-flex items-center gap-1 border border-neutral-200 bg-neutral-100 px-2 py-1 text-[10px] font-bold uppercase text-neutral-400 cursor-not-allowed"
                          >
                            <Printer className="h-3 w-3 opacity-50" />
                            Unpaid
                          </span>
                        ) : (
                          <Link
                            href={`/admin/orders/${order.id}/label`}
                            target="_blank"
                            onClick={() => handleMarkOrderRead(order.id)}
                            title="Print Packing & Shipping Label (Thermal 4x6 / A4)"
                            className="inline-flex items-center gap-1 border border-black bg-white px-2 py-1 text-[11px] font-bold uppercase text-black hover:bg-black hover:text-white transition-colors"
                          >
                            <Printer className="h-3 w-3" />
                            Print Label
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

