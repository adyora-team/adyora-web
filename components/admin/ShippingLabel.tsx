'use client';

import React from 'react';
import type { Order, WebsiteSettings } from '@/types/database';
import { OFFICIAL_ADYORA_LOGO_URL } from '@/lib/cloudinary';

interface ShippingLabelProps {
  order: Order;
  settings?: WebsiteSettings | null;
  mode?: 'thermal' | 'a4';
}

/**
 * Generates pseudo-random deterministic bar patterns for barcode rendering from string.
 */
function generateBarcodeBars(text: string) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash << 5) - hash + text.charCodeAt(i);
    hash |= 0;
  }

  const bars: { width: number; isBlack: boolean }[] = [];
  // Standard start guard
  bars.push({ width: 3, isBlack: true });
  bars.push({ width: 2, isBlack: false });
  bars.push({ width: 3, isBlack: true });
  bars.push({ width: 2, isBlack: false });

  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const pattern = [
      (code % 3) + 1,
      ((code >> 2) % 3) + 1,
      ((code >> 4) % 3) + 1,
      ((code >> 1) % 3) + 1,
    ];
    pattern.forEach((w, idx) => {
      bars.push({ width: w, isBlack: idx % 2 === 0 });
    });
  }

  // Stop guard
  bars.push({ width: 3, isBlack: true });
  bars.push({ width: 2, isBlack: false });
  bars.push({ width: 4, isBlack: true });

  return bars;
}

export function ShippingLabel({ order, settings, mode = 'thermal' }: ShippingLabelProps) {
  const recipient = order.shipping_address || {
    full_name: order.customer_name,
    phone: order.customer_phone,
    address_line1: '',
    address_line2: '',
    city: '',
    state: '',
    postal_code: '',
    country: 'India',
  };

  const rawPincode = (recipient.postal_code || '').replace(/[^0-9]/g, '').slice(0, 6);
  const pincodeDigits = [0, 1, 2, 3, 4, 5].map((i) => rawPincode[i] || ' ');

  const storeAddress =
    settings?.store_address ||
    'NAS Complex, Main Road, Triprayar, Thrissur, Kerala - 680566';
  const contactPhone = settings?.contact_phone || '9037671877, 9846416522';
  const contactEmail = settings?.contact_email || 'adyoraclothing.in@gmail.com';

  const courierTag = (order.courier_name || 'EXPRESS PARCEL').toUpperCase();
  const orderDate = new Date(order.created_at).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const barcodeBars = generateBarcodeBars(order.order_number);
  const totalBarWidth = barcodeBars.reduce((acc, b) => acc + b.width, 0);

  const isThermal = mode === 'thermal';

  return (
    <div
      className={`shipping-label-card mx-auto bg-white text-black font-sans leading-tight border-2 border-black print:border-2 print:border-black ${
        isThermal
          ? 'w-[360px] max-w-full p-3.5 text-[11px]'
          : 'w-full max-w-[460px] p-5 text-[12px] shadow-sm'
      }`}
      style={{
        boxSizing: 'border-box',
        pageBreakInside: 'avoid',
        breakInside: 'avoid',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
    >
      {/* 1. Header Row: Official Brand Logo & Courier / Order Badge */}
      <div className="flex items-start justify-between border-b-2 border-black pb-2">
        <div className="flex flex-col max-w-[210px]">
          <div className="flex items-center">
            <img
              src={OFFICIAL_ADYORA_LOGO_URL}
              alt="ADYORA"
              className="h-8 w-auto max-w-[130px] object-contain object-left"
              onError={(e) => {
                const target = e.target as HTMLElement;
                target.style.display = 'none';
                if (target.nextElementSibling) {
                  (target.nextElementSibling as HTMLElement).style.display = 'inline-block';
                }
              }}
            />
            <span className="hidden text-xl font-black tracking-widest uppercase">
              ADYORA
            </span>
          </div>
          <span className="text-[9px] font-bold tracking-[0.2em] uppercase text-neutral-600 mt-1">
            Contemporary Streetwear
          </span>
        </div>

        <div className="text-right flex flex-col items-end flex-shrink-0">
          <div className="bg-black text-white px-2 py-0.5 text-[9px] font-black tracking-wider uppercase inline-block">
            {courierTag}
          </div>
          <div className="mt-1 font-black text-xs tracking-tight">
            #{order.order_number}
          </div>
          <div className="text-[9px] font-semibold text-neutral-600">
            {orderDate}
          </div>
        </div>
      </div>

      {/* 2. SENDER (FROM) Section */}
      <div className="py-2 border-b-2 border-black text-[10px]">
        <div className="flex items-center gap-1.5 mb-0.5">
          <span className="bg-black text-white text-[8px] font-black px-1.5 py-0.5 uppercase tracking-wider">
            FROM:
          </span>
          <span className="font-extrabold uppercase text-[11px] tracking-wide">
            ADYORA CLOTHING
          </span>
        </div>
        <p className="text-[10px] leading-snug text-neutral-800">
          {storeAddress}
        </p>
        <p className="mt-0.5 text-[9px] font-semibold text-neutral-800">
          Ph: {contactPhone} &bull; {contactEmail}
        </p>
      </div>

      {/* 3. RECIPIENT (DELIVER TO) Section */}
      <div className="py-2.5 border-b-2 border-black bg-neutral-50 p-2 my-1">
        <div className="inline-block bg-neutral-200 border border-neutral-400 text-black text-[8px] font-black px-2 py-0.5 uppercase tracking-wider mb-1">
          DELIVER TO (RECIPIENT):
        </div>

        {/* Customer Full Name */}
        <div className="text-sm font-black uppercase tracking-tight text-black">
          {recipient.full_name || order.customer_name || 'Valued Customer'}
        </div>

        {/* Street Address */}
        <div className="mt-1 text-[11px] leading-snug font-medium text-neutral-900">
          <p>{recipient.address_line1 || 'Address provided at checkout'}</p>
          {recipient.address_line2 && <p>{recipient.address_line2}</p>}
          <p className="font-bold">
            {[recipient.city, recipient.state].filter(Boolean).join(', ')}
            {recipient.country && recipient.country !== 'India'
              ? ` (${recipient.country})`
              : ''}
          </p>
        </div>

        {/* PINCODE & PHONE Row — Unified 12-column grid to completely prevent overflow */}
        <div className="mt-2 grid grid-cols-12 border-2 border-black bg-white overflow-hidden">
          <div className="col-span-7 flex items-center gap-1.5 border-r-2 border-black px-2 py-1">
            <span className="text-[9px] font-black uppercase tracking-wider text-black flex-shrink-0">
              PIN:
            </span>
            <div className="flex items-center gap-0.5">
              {pincodeDigits.map((digit, idx) => (
                <span
                  key={idx}
                  className="inline-block w-4 h-5 border border-black text-center text-xs font-black leading-5 bg-neutral-50"
                >
                  {digit}
                </span>
              ))}
            </div>
          </div>

          <div className="col-span-5 flex items-center justify-end px-2 py-1 text-right overflow-hidden">
            <span className="text-[9px] font-bold text-neutral-600 mr-1 flex-shrink-0">
              Ph:
            </span>
            <span className="text-xs font-black tracking-tight truncate">
              {recipient.phone || order.customer_phone || '-'}
            </span>
          </div>
        </div>
      </div>

      {/* 4. PACKED ITEMS (VERIFY CONTENTS) - STRICTLY NO PRICES */}
      <div className="py-2 border-b-2 border-black">
        <div className="flex items-center justify-between text-[9px] font-black uppercase tracking-wider pb-1 text-neutral-700">
          <span>PACKED ITEMS (VERIFY CONTENTS):</span>
          <span className="text-[8px] bg-neutral-100 border border-neutral-300 px-1 text-neutral-600 font-bold">
            BOX CONTENTS &bull; PRICES HIDDEN
          </span>
        </div>

        <table className="w-full text-left text-[10px] mt-1 border border-black/20">
          <thead>
            <tr className="bg-neutral-100 border-b border-black/20 text-[9px] font-black uppercase tracking-wider text-black">
              <th className="py-1 px-1.5 w-8 text-center">QTY</th>
              <th className="py-1 px-1.5">ITEM &amp; SKU</th>
              <th className="py-1 px-1.5 text-center w-14">SIZE</th>
              <th className="py-1 px-1.5 text-center w-16">COLOUR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/10">
            {(!order.order_items || order.order_items.length === 0) ? (
              <tr className="leading-snug">
                <td className="py-1 px-1.5 text-center font-black text-xs">1x</td>
                <td className="py-1 px-1.5 font-bold">
                  <div>ADYORA Contemporary Streetwear Item</div>
                  <div className="text-[8px] font-normal text-neutral-500 uppercase">
                    Order Ref #{order.order_number}
                  </div>
                </td>
                <td className="py-1 px-1.5 text-center font-bold uppercase">Std</td>
                <td className="py-1 px-1.5 text-center text-[9px] font-semibold uppercase">Official</td>
              </tr>
            ) : (
              order.order_items.map((item, idx) => (
                <tr key={item.id || idx} className="leading-snug">
                  <td className="py-1 px-1.5 text-center font-black text-xs">
                    {item.quantity}x
                  </td>
                  <td className="py-1 px-1.5 font-bold">
                    <div>{item.product_name}</div>
                    {item.sku && (
                      <div className="text-[8px] font-normal text-neutral-500 uppercase">
                        SKU: {item.sku}
                      </div>
                    )}
                  </td>
                  <td className="py-1 px-1.5 text-center font-bold uppercase">
                    {item.size || '-'}
                  </td>
                  <td className="py-1 px-1.5 text-center text-[9px] font-semibold uppercase">
                    {item.colour || '-'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* 5. Barcode & Order Verification Footer */}
      <div className="pt-2 flex flex-col items-center justify-center text-center">
        {/* Deterministic SVG Barcode */}
        <div className="w-full flex justify-center py-0.5">
          <svg
            className="h-8 w-auto max-w-[260px]"
            viewBox={`0 0 ${totalBarWidth} 32`}
            preserveAspectRatio="none"
          >
            {(() => {
              let currentX = 0;
              return barcodeBars.map((bar, idx) => {
                const x = currentX;
                currentX += bar.width;
                if (!bar.isBlack) return null;
                return (
                  <rect
                    key={idx}
                    x={x}
                    y={0}
                    width={bar.width}
                    height={32}
                    fill="#000000"
                  />
                );
              });
            })()}
          </svg>
        </div>
        <div className="text-[10px] font-mono font-bold tracking-widest mt-0.5 uppercase">
          *{order.order_number}*
        </div>

        {/* Security / Dispatch Seal */}
        <div className="mt-1 flex items-center justify-between w-full text-[8px] text-neutral-500 uppercase tracking-wider pt-1 border-t border-dashed border-neutral-300">
          <span>DO NOT ACCEPT IF SEAL BROKEN</span>
          <span>DISPATCH VERIFIED</span>
        </div>
      </div>
    </div>
  );
}
