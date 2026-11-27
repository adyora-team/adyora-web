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

  // Check if any order is unconfirmed
  const hasPendingOrder = localOrders.some((o) => o.order_status === 'Pending');

  const handleConfirmOrder = async (orderId: string) => {
    setConfirmingId(orderId);
    try {
      const res = await fetch('/api/admin/orders/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          order_status: 'Confirmed',
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setLocalOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, order_status: 'Confirmed' } : o))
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
    <div className="min-h-screen bg-neutral-100 text-[#080808]">
      {/* Dynamic Print CSS for chosen format */}
      <style jsx global>{`
        @media print {
          *, *::before, *::after {
            box-sizing: border-box !important;
          }
          html, body {
            background-color: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            height: auto !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          nav, header, aside, .print-hidden, .print\\:hidden {
            display: none !important;
          }
          @page {
            size: ${mode === 'thermal' ? '4in 6in' : 'A4 portrait'};
            margin: ${mode === 'thermal' ? '0mm' : '8mm'};
          }
          .label-page-container {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: always !important;
            break-after: page !important;
            margin: 0 auto !important;
            padding: ${mode === 'thermal' ? '3mm 0' : '0'} !important;
            display: flex !important;
            justify-content: center !important;
            align-items: flex-start !important;
            width: 100% !important;
          }
          .label-page-container:last-child {
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
        }
      `}</style>

      {/* Control Header (Hidden when printing) */}
      <header className="print-hidden sticky top-0 z-50 border-b border-neutral-300 bg-white shadow-sm">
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
              disabled={hasPendingOrder}
              className={`inline-flex items-center gap-2 px-5 py-2 text-xs font-black uppercase tracking-wider text-white shadow transition-colors ${
                hasPendingOrder
                  ? 'cursor-not-allowed bg-neutral-400'
                  : 'bg-[#080808] hover:bg-[#0066FF]'
              }`}
            >
              <Printer className="h-4 w-4" />
              {hasPendingOrder ? 'Order Must Be Confirmed' : 'Print Label'}
            </button>
          </div>
        </div>

        {/* Warning if order is Pending */}
        {hasPendingOrder && (
          <div className="border-t border-amber-300 bg-amber-50 px-4 py-2.5 sm:px-6">
            <div className="mx-auto flex max-w-5xl flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 flex-shrink-0 text-amber-600" />
                <span>
                  <strong>Generation Blocked:</strong> Labels can only be printed for{' '}
                  <strong>Confirmed, Processing, Shipped, or Delivered</strong> orders. Pending orders
                  must be confirmed first.
                </span>
              </div>
              <div className="flex items-center gap-2">
                {localOrders
                  .filter((o) => o.order_status === 'Pending')
                  .map((pendingOrd) => (
                    <button
                      key={pendingOrd.id}
                      type="button"
                      disabled={confirmingId === pendingOrd.id}
                      onClick={() => handleConfirmOrder(pendingOrd.id)}
                      className="inline-flex items-center gap-1.5 bg-black px-3 py-1 text-[11px] font-bold uppercase text-white hover:bg-emerald-600"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {confirmingId === pendingOrd.id
                        ? 'Confirming...'
                        : `Confirm #${pendingOrd.order_number}`}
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
