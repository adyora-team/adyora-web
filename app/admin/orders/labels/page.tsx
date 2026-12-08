import React from 'react';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { getWebsiteSettings } from '@/lib/cms';
import type { Order } from '@/types/database';
import { ShippingLabelViewer } from '@/components/admin/ShippingLabelViewer';

export default async function AdminBatchOrdersLabelPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  const { ids } = await searchParams;
  if (!ids) {
    notFound();
  }

  const orderIds = ids
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (orderIds.length === 0) {
    notFound();
  }

  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=/admin/orders/labels?ids=${ids}`);
  }

  const { data: roleRow } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .single();

  if (roleRow?.role !== 'admin') {
    redirect('/');
  }

  const [{ data: orders }, settings] = await Promise.all([
    supabase
      .from('orders')
      .select('*, order_items(*)')
      .in('id', orderIds)
      .order('created_at', { ascending: true }), // Strictly Oldest -> Newest packing print order
    getWebsiteSettings(),
  ]);

  if (!orders || orders.length === 0) {
    notFound();
  }

  return <ShippingLabelViewer orders={orders as Order[]} settings={settings} />;
}
