'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Printer, ArrowLeft, AlertTriangle, CheckCircle2, SlidersHorizontal } from 'lucide-react';
import type { Order, WebsiteSettings } from '@/types/database';
import { ShippingLabel } from './ShippingLabel';

interface ShippingLabelViewerProps {
  orders: Order[];
  settings?: WebsiteSettings | null;
}

export function ShippingLabelViewer({ orders, settings }: ShippingLabelViewerProps) {
  const [mode, setMode] = useState<'thermal' | 'a4'>('thermal');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [localOrders, setLocalOrders] = useState<Order[]>(orders);

  // Strictly block printing for unpaid, pending, cancelled, or refunded orders
  const isLabelBlocked = (o: Order) =>
    o.payment_status !== 'Paid' ||
    o.order_status === 'Pending' ||
    o.order_status === 'Cancelled' ||
    o.order_status === 'Refunded';

  const blockedOrders = localOrders.filter(isLabelBlocked);
  const hasBlockedOrder = blockedOrders.length > 0;

  const handleConfirmOrder = async (orderId: string) => {
    setConfirmingId(orderId);
    try {
      const res = await fetch('/api/admin/orders/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          order_status: 'Confirmed',
          payment_status: 'Paid',
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setLocalOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? { ...o, order_status: 'Confirmed', payment_status: 'Paid' }
              : o
          )
        );
      } else {
        alert(data.error || 'Failed to confirm order');
      }
    } catch {
      alert('Could not update order status');
    } finally {
      setConfirmingId(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="min-h-screen bg-neutral-100 text-[#080808] print:min-h-0 print:bg-white print:p-0 print:m-0">
      {/* Page Size & Print Setup */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media print {
              @page {
                size: ${mode === 'thermal' ? '4in 6in' : 'A4 portrait'};
                margin: ${mode === 'thermal' ? '0mm' : '8mm'};
              }
            }
          `,
        }}
      />

      {/* Control Header (Hidden when printing) */}
      <header
        data-print-hidden="true"
        className="print:hidden print-hidden sticky top-0 z-50 border-b border-neutral-300 bg-white shadow-sm"
      >
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/admin/orders"
              className="inline-flex items-center gap-1.5 border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-neutral-700 hover:bg-neutral-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Orders
            </Link>
            <div className="hidden sm:block h-5 w-[1px] bg-neutral-300" />
            <div>
              <h1 className="text-sm font-black uppercase tracking-tight text-[#080808]">
                Shipping & Box Packing Label
              </h1>
              <p className="text-[11px] text-neutral-500">
                {localOrders.length === 1
                  ? `Order #${localOrders[0].order_number}`
                  : `${localOrders.length} Orders Batch`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Format Switcher */}
            <div className="flex items-center border border-neutral-300 bg-neutral-50 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setMode('thermal')}
                className={`px-3 py-1 text-[11px] uppercase transition-colors ${
                  mode === 'thermal'
                    ? 'bg-black text-white'
                    : 'text-neutral-600 hover:text-black'
                }`}
              >
                Thermal (4x6" Sticker)
              </button>
              <button
                type="button"
                onClick={() => setMode('a4')}
                className={`px-3 py-1 text-[11px] uppercase transition-colors ${
                  mode === 'a4'
                    ? 'bg-black text-white'
                    : 'text-neutral-600 hover:text-black'
                }`}
              >
                Standard A4 (Paper)
              </button>
            </div>

            {/* Print Trigger */}
            <button
              type="button"
              onClick={handlePrint}
              disabled={hasBlockedOrder}
              className={`inline-flex items-center gap-2 px-5 py-2 text-xs font-black uppercase tracking-wider text-white shadow transition-colors ${
                hasBlockedOrder
                  ? 'cursor-not-allowed bg-neutral-400'
                  : 'bg-[#080808] hover:bg-[#0066FF]'
              }`}
            >
              <Printer className="h-4 w-4" />
              {hasBlockedOrder ? 'Paid & Confirmed Only' : 'Print Label'}
            </button>
          </div>
        </div>

        {/* Warning if any order is Unpaid, Pending, Cancelled, or Refunded */}
        {hasBlockedOrder && (
          <div className="border-t border-amber-300 bg-amber-50 px-4 py-2.5 sm:px-6">
            <div className="mx-auto flex max-w-5xl flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 flex-shrink-0 text-amber-600" />
                <span>
                  <strong>Label Generation Blocked:</strong> Labels can only be printed for{' '}
                  <strong>Verified PAID &amp; Confirmed</strong> orders. Unpaid, pending, cancelled, or refunded orders cannot be dispatched.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {blockedOrders
                  .filter(
                    (o) =>
                      o.order_status !== 'Cancelled' &&
                      o.order_status !== 'Refunded'
                  )
                  .map((blockedOrd) => (
                    <button
                      key={blockedOrd.id}
                      type="button"
                      disabled={confirmingId === blockedOrd.id}
                      onClick={() => handleConfirmOrder(blockedOrd.id)}
                      className="inline-flex items-center gap-1.5 bg-black px-3 py-1 text-[11px] font-bold uppercase text-white hover:bg-emerald-600"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {confirmingId === blockedOrd.id
                        ? 'Updating...'
                        : `Mark Paid & Confirm #${blockedOrd.order_number}`}
                    </button>
                  ))}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Label Preview Area */}
      <main className="mx-auto max-w-5xl px-4 py-8 print:p-0 print:m-0 print:max-w-none">
        <div className="space-y-8">
          {localOrders.map((ord, idx) => (
            <div key={ord.id || idx} className="label-page-container">
              <ShippingLabel order={ord} settings={settings} mode={mode} />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
