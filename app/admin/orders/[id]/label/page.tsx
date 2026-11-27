import React from 'react';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { getWebsiteSettings } from '@/lib/cms';
import type { Order } from '@/types/database';
import { ShippingLabelViewer } from '@/components/admin/ShippingLabelViewer';

export default async function AdminSingleOrderLabelPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=/admin/orders/${id}/label`);
  }

  const { data: roleRow } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .single();

  if (roleRow?.role !== 'admin') {
    redirect('/');
  }

  const [{ data: order }, settings] = await Promise.all([
    supabase.from('orders').select('*, order_items(*)').eq('id', id).single(),
    getWebsiteSettings(),
  ]);

  if (!order) {
    notFound();
  }

  return <ShippingLabelViewer orders={[order as Order]} settings={settings} />;
}
