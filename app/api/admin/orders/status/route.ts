import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
import { createServiceRoleClient } from '@/utils/supabase/admin';
import { sendTransactionalEmail, type BrevoTemplateType } from '@/lib/brevo';

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: roleRow } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .single();

    if (roleRow?.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const orderId = String(body.orderId || '');
    if (!orderId) {
      return NextResponse.json({ error: 'Missing orderId' }, { status: 400 });
    }

    const supabaseAdmin = createServiceRoleClient();
    const { data: previousOrder } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single();

    if (!previousOrder) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const nextOrderStatus = body.order_status || previousOrder.order_status;
    let nextPaymentStatus = body.payment_status || previousOrder.payment_status;

    // If order is marked Refunded without explicit payment_status, sync payment_status to Refunded
    if (
      !body.payment_status &&
      nextOrderStatus === 'Refunded' &&
      previousOrder.order_status !== 'Refunded'
    ) {
      nextPaymentStatus = 'Refunded';
    }

    const nextShippingStatus =
      body.shipping_status ?? previousOrder.shipping_status;
    const nextTrackingNumber =
      body.tracking_number ?? previousOrder.tracking_number;
    const nextCourierName = body.courier_name ?? previousOrder.courier_name;
    const nextOrderNotes = body.order_notes ?? previousOrder.order_notes;
    const nextRefundStatus = body.refund_status ?? previousOrder.refund_status;

    const { data: updatedOrder, error: updateErr } = await supabaseAdmin
      .from('orders')
      .update({
        order_status: nextOrderStatus,
        payment_status: nextPaymentStatus,
        shipping_status: nextShippingStatus,
        tracking_number: nextTrackingNumber,
        courier_name: nextCourierName,
        order_notes: nextOrderNotes,
        refund_status: nextRefundStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', orderId)
      .select('*, order_items(*)')
      .single();

    if (updateErr || !updatedOrder) {
      throw new Error(updateErr?.message || 'Could not update order');
    }

    // Trigger Brevo transactional email based on which status actually changed
    const orderStatusChanged = nextOrderStatus !== previousOrder.order_status;
    const paymentStatusChanged =
      nextPaymentStatus !== previousOrder.payment_status;

    let templateType: BrevoTemplateType | null = null;
    if (orderStatusChanged) {
      if (nextOrderStatus === 'Confirmed') templateType = 'order_confirmation';
      else if (nextOrderStatus === 'Shipped') templateType = 'order_shipped';
      else if (nextOrderStatus === 'Delivered') templateType = 'order_delivered';
      else if (nextOrderStatus === 'Cancelled') templateType = 'order_cancelled';
      else if (nextOrderStatus === 'Refunded') templateType = 'refund_confirmation';
    } else if (paymentStatusChanged) {
      if (nextPaymentStatus === 'Paid') templateType = 'payment_confirmation';
      else if (nextPaymentStatus === 'Refunded') templateType = 'refund_confirmation';
    }

    if (templateType) {
      const formattedTotal = `₹${Number(updatedOrder.total_amount).toLocaleString('en-IN')}`;
      const emailPromises = [
        sendTransactionalEmail({
          toEmail: updatedOrder.customer_email,
          toName: updatedOrder.customer_name,
          templateType,
          orderId: updatedOrder.id,
          variables: {
            customerName: updatedOrder.customer_name,
            orderNumber: updatedOrder.order_number,
            totalAmount: formattedTotal,
            refundAmount: formattedTotal,
            trackingNumber: updatedOrder.tracking_number,
            courierName: updatedOrder.courier_name,
          },
        }),
      ];

      // If transitioned to Confirmed from non-confirmed, also notify admin inbox
      if (orderStatusChanged && nextOrderStatus === 'Confirmed') {
        const adminAlertEmail =
          process.env.ADMIN_ALERT_EMAIL || 'adyoraclothing.in@gmail.com';
        const shippingSummary = updatedOrder.shipping_address
          ? `${updatedOrder.shipping_address.city || ''}, ${updatedOrder.shipping_address.state || ''} - ${updatedOrder.shipping_address.postal_code || ''}`.trim()
          : '';

        emailPromises.push(
          sendTransactionalEmail({
            toEmail: adminAlertEmail,
            toName: 'ADYORA Admin',
            templateType: 'admin_new_order',
            orderId: updatedOrder.id,
            variables: {
              customerName: updatedOrder.customer_name,
              customerEmail: updatedOrder.customer_email,
              customerPhone: updatedOrder.customer_phone,
              orderNumber: updatedOrder.order_number,
              totalAmount: formattedTotal,
              shippingAddressSummary: shippingSummary,
            },
          })
        );
      }

      await Promise.allSettled(emailPromises);
    }

    return NextResponse.json({ order: updatedOrder, emailTriggered: templateType });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update order' },
      { status: 500 }
    );
  }
}
