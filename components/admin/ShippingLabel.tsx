'use client';

import React from 'react';
import type { Order, WebsiteSettings } from '@/types/database';
import { OFFICIAL_ADYORA_LOGO_URL } from '@/lib/cloudinary';
import { encodeCode128B } from '@/lib/code128';
import { formatDateIst } from '@/lib/date-ist';

interface ShippingLabelProps {
  order: Order;
  settings?: WebsiteSettings | null;
  mode?: 'thermal' | 'a4';
}

/**
 * Strips delivery date/ETA brackets like "(3-5 days)" or "(Est. 12 Nov)" from courier badges.
 */
function cleanCourierBadge(rawCourier?: string | null): string {
  const cleaned = (rawCourier || 'EXPRESS PARCEL')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s*\[[^\]]*\]/g, '')
    .trim();
  return (cleaned || 'EXPRESS PARCEL').toUpperCase();
}

export function ShippingLabel({
  order,
  settings,
  mode = 'thermal',
}: ShippingLabelProps) {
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

  const rawPincode = (recipient.postal_code || '')
    .replace(/[^0-9]/g, '')
    .slice(0, 6);
  const pincodeDigits = [0, 1, 2, 3, 4, 5].map((i) => rawPincode[i] || ' ');

  const storeAddress =
    settings?.store_address ||
    'NAS Complex, Main Road, Triprayar, Thrissur, Kerala - 680566';
  const contactPhone = settings?.contact_phone || '9037671877, 9846416522';
  const contactEmail = settings?.contact_email || 'adyoraclothing.in@gmail.com';

  const courierTag = cleanCourierBadge(order.courier_name);
  const orderDate = formatDateIst(order.created_at);

  // Real scanner-grade ISO CODE128-B barcode (203 DPI: integer module width 2, quiet zone 14 modules, tall height 54px)
  const barcodeValue = (order.tracking_number || order.order_number || '').trim();
  const barcode = encodeCode128B(barcodeValue, {
    moduleWidth: 2,
    quietZoneModules: 14,
  });

  const isThermal = mode === 'thermal';

  return (
    <div
      className={`shipping-label-card mx-auto bg-white text-black font-sans leading-tight border-2 border-black print:border-2 print:border-black ${
        isThermal
          ? 'w-[368px] max-w-full p-3 text-[11px]'
          : 'w-full max-w-[480px] p-5 text-[12px] shadow-sm'
      }`}
      style={{
        boxSizing: 'border-box',
        pageBreakInside: 'avoid',
        breakInside: 'avoid',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
    >
      {/* 1. Header Row: Official Brand Logo & Courier / Order Badge (no pagination clutter) */}
      <div className="flex items-start justify-between border-b-2 border-black pb-2">
        <div className="flex flex-col max-w-[205px]">
          <div className="flex items-center">
            <img
              src={OFFICIAL_ADYORA_LOGO_URL}
              alt="ADYORA"
              className="h-8 w-auto max-w-[130px] object-contain object-left"
              onError={(e) => {
                const target = e.target as HTMLElement;
                target.style.display = 'none';
                if (target.nextElementSibling) {
                  (target.nextElementSibling as HTMLElement).style.display =
                    'inline-block';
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

        <div className="text-sm font-black uppercase tracking-tight text-black">
          {recipient.full_name || order.customer_name || 'Valued Customer'}
        </div>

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

        {/* Bordered PINCODE & PHONE Unified Grid (zero overflow) */}
        <div className="mt-2 grid grid-cols-12 border-2 border-black bg-white overflow-hidden">
          <div className="col-span-7 flex items-center gap-1.5 border-r-2 border-black px-2 py-1">
            <span className="text-[9px] font-black uppercase tracking-wider text-black flex-shrink-0">
              PINCODE:
            </span>
            <div className="flex items-center gap-0.5">
              {pincodeDigits.map((digit, idx) => (
                <span
                  key={idx}
                  className="inline-block w-3.5 h-5 border border-black text-center text-[11px] font-black leading-5 bg-white"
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
            <span className="text-[11px] font-black tracking-tight truncate">
              {recipient.phone || order.customer_phone || '-'}
            </span>
          </div>
        </div>
      </div>

      {/* 4. PACKED ITEMS (Clean text only — no dark garment photos, strictly no prices) */}
      <div className="py-2 border-b-2 border-black">
        <div className="flex items-center justify-between text-[9px] font-black uppercase tracking-wider pb-1 text-neutral-700">
          <span>PACKED ITEMS (VERIFY CONTENTS):</span>
          <span className="text-[8px] bg-neutral-100 border border-neutral-300 px-1 text-neutral-600 font-bold">
            PRICES HIDDEN
          </span>
        </div>

        <table className="w-full text-left text-[10px] mt-1 border border-black/30">
          <thead>
            <tr className="bg-neutral-100 border-b border-black/30 text-[9px] font-black uppercase tracking-wider text-black">
              <th className="py-1 px-1.5">ITEM &amp; CODE</th>
              <th className="py-1 px-1 text-center w-12">SIZE</th>
              <th className="py-1 px-1 text-center w-16">COLOR</th>
              <th className="py-1 px-1 text-center w-9">QTY</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/15">
            {!order.order_items || order.order_items.length === 0 ? (
              <tr className="leading-snug">
                <td className="py-1 px-1.5 font-bold">
                  <div>ADYORA Apparel Item</div>
                  <div className="text-[8px] font-normal text-neutral-500 uppercase">
                    REF #{order.order_number}
                  </div>
                </td>
                <td className="py-1 px-1 text-center font-bold uppercase">-</td>
                <td className="py-1 px-1 text-center text-[9px] font-semibold uppercase">
                  -
                </td>
                <td className="py-1 px-1 text-center font-black text-xs">1</td>
              </tr>
            ) : (
              order.order_items.map((item, idx) => (
                <tr key={item.id || idx} className="leading-snug">
                  <td className="py-1 px-1.5 font-bold">
                    <div>{item.product_name}</div>
                    {item.sku && (
                      <div className="text-[8px] font-normal text-neutral-500 uppercase">
                        SKU: {item.sku}
                      </div>
                    )}
                  </td>
                  <td className="py-1 px-1 text-center font-black uppercase">
                    {item.size || '-'}
                  </td>
                  <td className="py-1 px-1 text-center text-[9px] font-bold uppercase">
                    {item.colour || '-'}
                  </td>
                  <td className="py-1 px-1 text-center font-black text-xs">
                    {item.quantity}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* 5. Scanner-Grade Thermal CODE128-B Barcode (203 DPI crispEdges, solid #FFFFFF bg, no CSS squashing) */}
      <div className="pt-2.5 flex flex-col items-center justify-center text-center bg-white">
        <div className="w-full flex justify-center bg-white overflow-hidden py-0.5">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width={barcode.totalWidth}
            height={54}
            viewBox={`0 0 ${barcode.totalWidth} 54`}
            shapeRendering="crispEdges"
            style={{
              display: 'block',
              maxWidth: '100%',
              height: '54px',
              backgroundColor: '#FFFFFF',
            }}
            role="img"
            aria-label={`CODE128 barcode ${barcode.encodedText}`}
          >
            <rect x={0} y={0} width={barcode.totalWidth} height={54} fill="#FFFFFF" />
            {barcode.bars.map((bar, idx) => (
              <rect
                key={idx}
                x={bar.x}
                y={0}
                width={bar.width}
                height={54}
                fill="#000000"
              />
            ))}
          </svg>
        </div>
        <div className="text-[11px] font-mono font-black tracking-[0.14em] mt-1 uppercase text-black">
          {barcode.encodedText}
        </div>

        {/* Security / Dispatch Seal */}
        <div className="mt-1.5 flex items-center justify-between w-full text-[8px] font-bold text-neutral-600 uppercase tracking-wider pt-1 border-t border-dashed border-neutral-400">
          <span>DO NOT ACCEPT IF SEAL BROKEN</span>
          <span>PREPAID &bull; DISPATCH VERIFIED</span>
        </div>
      </div>
    </div>
  );
}
