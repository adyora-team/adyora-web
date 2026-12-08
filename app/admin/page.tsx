import React from 'react';
import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  ShoppingBag,
  ClipboardList,
  Users,
  AlertTriangle,
  IndianRupee,
  Clock,
  ArrowRight,
  PackageCheck,
  Repeat,
} from 'lucide-react';
import { createClient } from '@/utils/supabase/server';
import { createServiceRoleClient } from '@/utils/supabase/admin';
import { formatDateIst, isTodayIst } from '@/lib/date-ist';
import type { Order, Product } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const supabaseAdmin = createServiceRoleClient();

  // Fetch ALL orders (no 100-row cap) so All-Time Revenue & Order Counts match Admin -> Orders to the exact rupee
  const [
    { data: orders },
    { count: totalCustomers },
    { data: products },
  ] = await Promise.all([
    supabaseAdmin
      .from('orders')
      .select(
        'id, order_number, customer_name, customer_email, total_amount, payment_status, order_status, created_at, order_items(product_name, quantity, line_total)'
      )
      .order('created_at', { ascending: false }),
    supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }),
    supabaseAdmin
      .from('products')
      .select('id, name, sku, selling_price, stock_quantity, is_published')
      .order('stock_quantity', { ascending: true }),
  ]);

  void user;

  const allOrders = (orders as Order[]) || [];
  const allProducts = (products as Product[]) || [];

  // STRICT ANALYTICS INTEGRITY:
  // Count ONLY verified PAID & non-cancelled / non-refunded orders across Revenue, Orders, Units Sold, Top Products, and Repeat Buyers
  const verifiedPaidOrders = allOrders.filter(
    (o) =>
      o.payment_status === 'Paid' &&
      o.order_status !== 'Cancelled' &&
      o.order_status !== 'Refunded'
  );

  const totalRevenue = verifiedPaidOrders.reduce(
    (sum, o) => sum + Number(o.total_amount || 0),
    0
  );
  const todayPaidOrders = verifiedPaidOrders.filter((o) =>
    isTodayIst(o.created_at)
  );
  const todayRevenue = todayPaidOrders.reduce(
    (sum, o) => sum + Number(o.total_amount || 0),
    0
  );

  const unitsSold = verifiedPaidOrders.reduce(
    (sum, o) =>
      sum +
      (o.order_items || []).reduce((acc, it) => acc + Number(it.quantity || 0), 0),
    0
  );

  // Repeat Buyers strictly from verified paid orders
  const buyerCounts = verifiedPaidOrders.reduce<Record<string, number>>((acc, o) => {
    const key = (o.customer_email || '').trim().toLowerCase();
    if (key) acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  const repeatBuyersCount = Object.values(buyerCounts).filter((c) => c >= 2).length;

  // Top Products strictly from verified paid orders
  const productSalesMap = new Map<string, { name: string; units: number; revenue: number }>();
  for (const ord of verifiedPaidOrders) {
    for (const item of ord.order_items || []) {
      const name = item.product_name || 'Item';
      const existing = productSalesMap.get(name) || { name, units: 0, revenue: 0 };
      existing.units += Number(item.quantity || 0);
      existing.revenue += Number(item.line_total || 0);
      productSalesMap.set(name, existing);
    }
  }
  const topProducts = Array.from(productSalesMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  const pendingFulfillmentCount = verifiedPaidOrders.filter(
    (o) => o.order_status === 'Confirmed' || o.order_status === 'Processing'
  ).length;
  const unpaidOrFailedCount = allOrders.filter(
    (o) => o.payment_status === 'Pending' || o.payment_status === 'Failed'
  ).length;

  const lowStockProducts = allProducts.filter(
    (p) => Number(p.stock_quantity) <= 5
  );

  // Group all orders by status for operational queue overview
  const statusCounts = allOrders.reduce<Record<string, number>>((acc, o) => {
    acc[o.order_status] = (acc[o.order_status] || 0) + 1;
    return acc;
  }, {});

  const getPaymentBadgeClass = (paymentStatus: string) => {
    switch (paymentStatus) {
      case 'Paid':
        return 'bg-emerald-100 text-emerald-800';
      case 'Failed':
        return 'bg-red-100 text-red-800';
      case 'Refunded':
        return 'bg-neutral-200 text-neutral-800';
      default:
        return 'bg-amber-100 text-amber-800';
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[0.25em] text-[#0066FF]">
            OVERVIEW &amp; VERIFIED ANALYTICS (IST)
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-black uppercase tracking-tight text-[#080808]">
            ADYORA Admin Dashboard
          </h1>
        </div>
        <p className="text-[11px] font-semibold text-neutral-500">
          Today (IST): <strong className="text-[#080808]">₹{todayRevenue.toLocaleString('en-IN')}</strong> ({todayPaidOrders.length} paid orders)
        </p>
      </div>

      {/* KPI Metric Cards — Strictly Verified Paid & Non-Cancelled */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between text-neutral-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Verified Revenue
            </span>
            <IndianRupee className="h-4 w-4 text-[#0066FF]" />
          </div>
          <p className="mt-3 text-xl font-black text-[#080808]">
            ₹{totalRevenue.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            Paid &amp; non-cancelled (All time)
          </p>
        </div>

        <div className="border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between text-neutral-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Paid Orders
            </span>
            <ClipboardList className="h-4 w-4 text-[#080808]" />
          </div>
          <p className="mt-3 text-xl font-black text-[#080808]">
            {verifiedPaidOrders.length}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            {unitsSold} units sold ({unpaidOrFailedCount} unpaid/failed)
          </p>
        </div>

        <div className="border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between text-neutral-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Ready to Dispatch
            </span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-3 text-xl font-black text-[#080808]">
            {pendingFulfillmentCount}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            Paid &amp; awaiting shipment
          </p>
        </div>

        <div className="border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between text-neutral-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Customers
            </span>
            <Users className="h-4 w-4 text-[#080808]" />
          </div>
          <p className="mt-3 text-xl font-black text-[#080808]">
            {totalCustomers || 0}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500 flex items-center gap-1">
            <Repeat className="h-3 w-3 text-[#0066FF]" />
            {repeatBuyersCount} repeat buyers
          </p>
        </div>

        <div className="border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between text-neutral-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Total Products
            </span>
            <ShoppingBag className="h-4 w-4 text-[#080808]" />
          </div>
          <p className="mt-3 text-xl font-black text-[#080808]">
            {allProducts.length}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            {allProducts.filter((p) => p.is_published).length} published
          </p>
        </div>

        <div className="border border-[#E5E5E5] bg-white p-5">
          <div className="flex items-center justify-between text-neutral-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Low-Stock Items
            </span>
            <AlertTriangle className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-3 text-xl font-black text-red-600">
            {lowStockProducts.length}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">&le; 5 units remaining</p>
        </div>
      </div>

      {/* Sales Overview & Low Stock Alert Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Recent Orders Table (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          <div className="border border-[#E5E5E5] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-4">
              <h2 className="text-sm font-black uppercase tracking-wider text-[#080808]">
                Recent Orders
              </h2>
              <Link
                href="/admin/orders"
                className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#0066FF] hover:underline"
              >
                Manage All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {allOrders.length === 0 ? (
              <p className="py-10 text-center text-xs text-neutral-500">
                No orders recorded yet.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E5E5] text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                      <th className="py-2.5">Order #</th>
                      <th className="py-2.5">Customer</th>
                      <th className="py-2.5">Total</th>
                      <th className="py-2.5">Payment</th>
                      <th className="py-2.5">Status</th>
                      <th className="py-2.5">Date (IST)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E5E5]">
                    {allOrders.slice(0, 10).map((order) => (
                      <tr key={order.id}>
                        <td className="py-3 font-extrabold">
                          {order.order_number}
                        </td>
                        <td className="py-3">
                          <p className="font-semibold">{order.customer_name}</p>
                          <p className="text-[11px] text-neutral-400">
                            {order.customer_email}
                          </p>
                        </td>
                        <td className="py-3 font-bold">
                          ₹{Number(order.total_amount).toLocaleString('en-IN')}
                        </td>
                        <td className="py-3">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold uppercase ${getPaymentBadgeClass(
                              order.payment_status
                            )}`}
                          >
                            {order.payment_status}
                          </span>
                        </td>
                        <td className="py-3 font-semibold">{order.order_status}</td>
                        <td className="py-3 text-neutral-500">
                          {formatDateIst(order.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Top Performing Products (Strictly Verified Paid Orders) */}
          {topProducts.length > 0 && (
            <div className="border border-[#E5E5E5] bg-white p-6">
              <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-3">
                <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-[#080808]">
                  <PackageCheck className="h-4 w-4 text-[#0066FF]" />
                  Top Products (Verified Paid Sales)
                </h2>
              </div>
              <div className="mt-3 divide-y divide-[#E5E5E5] text-xs">
                {topProducts.map((tp, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <span className="mr-2 font-black text-neutral-400">
                        #{idx + 1}
                      </span>
                      <span className="font-bold uppercase text-[#080808]">
                        {tp.name}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-black text-[#080808]">
                        ₹{tp.revenue.toLocaleString('en-IN')}
                      </span>
                      <span className="ml-2 text-[11px] text-neutral-500">
                        ({tp.units} sold)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Low Stock & Sales Status Breakdown (4 cols) */}
        <div className="lg:col-span-4 space-y-6">
          <div className="border border-[#E5E5E5] bg-white p-6">
            <h2 className="text-sm font-black uppercase tracking-wider text-[#080808]">
              Order Queue Breakdown
            </h2>
            <div className="mt-4 space-y-2.5 text-xs">
              {[
                'Pending',
                'Confirmed',
                'Processing',
                'Shipped',
                'Delivered',
                'Cancelled',
                'Refunded',
              ].map((st) => (
                <div
                  key={st}
                  className="flex items-center justify-between border-b border-[#E5E5E5]/60 pb-2"
                >
                  <span className="font-semibold text-neutral-600">{st}</span>
                  <span className="font-extrabold text-[#080808]">
                    {statusCounts[st] || 0}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[#E5E5E5] bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-wider text-[#080808]">
                Low-Stock Alerts
              </h2>
              <Link
                href="/admin/products"
                className="text-[11px] font-bold uppercase text-[#0066FF]"
              >
                Restock &rarr;
              </Link>
            </div>
            {lowStockProducts.length === 0 ? (
              <p className="mt-4 text-xs text-neutral-500">
                All products are well stocked.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5 text-xs">
                {lowStockProducts.slice(0, 8).map((prod) => (
                  <div
                    key={prod.id}
                    className="flex items-center justify-between border-b border-[#E5E5E5]/60 pb-2"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate font-bold text-[#080808]">
                        {prod.name}
                      </p>
                      <p className="text-[10px] text-neutral-400">
                        SKU: {prod.sku}
                      </p>
                    </div>
                    <span
                      className={`flex-shrink-0 px-2 py-0.5 text-[10px] font-black uppercase ${
                        prod.stock_quantity === 0
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {prod.stock_quantity === 0
                        ? 'OUT OF STOCK'
                        : `${prod.stock_quantity} left`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
