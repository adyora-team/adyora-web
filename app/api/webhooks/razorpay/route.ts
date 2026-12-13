import { NextRequest, NextResponse } from 'next/server';
import { createServiceRoleClient } from '@/utils/supabase/admin';
import { verifyRazorpayWebhookSignature } from '@/lib/razorpay';
import {
  fulfillPaidOrderAtomic,
  markOrderPaymentFailed,
} from '@/lib/order-fulfillment';
import { sendTransactionalEmail } from '@/lib/brevo';

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-razorpay-signature');
    const eventId = req.headers.get('x-razorpay-event-id') || '';

    if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
      return NextResponse.json(
        { error: 'Invalid webhook signature' },
        { status: 400 }
      );
    }

    const payload = JSON.parse(rawBody);
    const eventType = String(payload.event || '');
    const paymentEntity = payload?.payload?.payment?.entity;
    const orderEntity = payload?.payload?.order?.entity;
    const refundEntity = payload?.payload?.refund?.entity;

    const razorpayOrderId: string =
      paymentEntity?.order_id || orderEntity?.id || '';
    const razorpayPaymentId: string =
      paymentEntity?.id || refundEntity?.payment_id || '';

    if (!razorpayOrderId && !razorpayPaymentId) {
      return NextResponse.json({ received: true });
    }

    const supabaseAdmin = createServiceRoleClient();

    // Prevent duplicate webhook event processing
    if (eventId) {
      const { data: existingEvent } = await supabaseAdmin
        .from('payments')
        .select('id')
        .eq('webhook_event_id', eventId)
        .maybeSingle();

      if (existingEvent) {
        return NextResponse.json({ received: true, duplicate: true });
      }
    }

    let paymentRow: { id: string; order_id: string; status: string; razorpay_order_id: string } | null = null;

    if (razorpayOrderId) {
      const { data } = await supabaseAdmin
        .from('payments')
        .select('id, order_id, status, razorpay_order_id')
        .eq('razorpay_order_id', razorpayOrderId)
        .maybeSingle();
      paymentRow = data;
    }

    if (!paymentRow && razorpayPaymentId) {
      const { data } = await supabaseAdmin
        .from('payments')
        .select('id, order_id, status, razorpay_order_id')
        .eq('razorpay_payment_id', razorpayPaymentId)
        .maybeSingle();
      paymentRow = data;
    }

    if (!paymentRow) {
      return NextResponse.json({ received: true });
    }

    const resolvedRzpOrderId = razorpayOrderId || paymentRow.razorpay_order_id;

    // Handle BOTH payment.captured AND order.paid for rock-solid UPI recovery
    if (eventType === 'payment.captured' || eventType === 'order.paid') {
      const paidAmountPaise = Number(
        paymentEntity?.amount ?? orderEntity?.amount_paid ?? 0
      );

      const result = await fulfillPaidOrderAtomic({
        orderId: paymentRow.order_id,
        razorpayOrderId: resolvedRzpOrderId,
        razorpayPaymentId,
        paidAmountPaise,
        webhookEventId: eventId || null,
        rawPayload: payload,
        source: 'webhook',
      });

      if (!result.fulfilled) {
        console.error('Webhook fulfillment rejected:', result.error);
        // Return 200 for amount mismatch only after logging? Wait: return 200 so Razorpay doesn't retry permanently on fraud mismatch
        return NextResponse.json({
          received: true,
          rejected: true,
          reason: result.error,
        });
      }

      return NextResponse.json({
        received: true,
        fulfilled: true,
        alreadyProcessed: Boolean(result.alreadyProcessed),
      });
    }

    if (eventType === 'payment.failed') {
      await markOrderPaymentFailed({
        orderId: paymentRow.order_id,
        razorpayOrderId: resolvedRzpOrderId,
        razorpayPaymentId,
        webhookEventId: eventId || null,
        rawPayload: payload,
      });

      return NextResponse.json({ received: true, status: 'failed' });
    }

    if (eventType === 'refund.processed') {
      await supabaseAdmin
        .from('payments')
        .update({
          status: 'refunded',
          webhook_event_id: eventId || null,
          raw_payload: payload,
          updated_at: new Date().toISOString(),
        })
        .eq('id', paymentRow.id);

      const { data: order } = await supabaseAdmin
        .from('orders')
        .update({
          payment_status: 'Refunded',
          order_status: 'Refunded',
          refund_status: 'Processed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', paymentRow.order_id)
        .neq('payment_status', 'Refunded')
        .select('*')
        .maybeSingle();

      if (order) {
        const refundedRupees = refundEntity?.amount
          ? Math.round((Number(refundEntity.amount) / 100) * 100) / 100
          : Number(order.total_amount);

        await sendTransactionalEmail({
          toEmail: order.customer_email,
          toName: order.customer_name,
          templateType: 'refund_confirmation',
          orderId: order.id,
          variables: {
            customerName: order.customer_name,
            orderNumber: order.order_number,
            refundAmount: `₹${refundedRupees.toLocaleString('en-IN')}`,
          },
        });
      }

      return NextResponse.json({ received: true, status: 'refunded' });
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Webhook processing error' },
      { status: 500 }
    );
  }
}
