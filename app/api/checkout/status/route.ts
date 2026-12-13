import { NextRequest, NextResponse } from 'next/server';
import { createServiceRoleClient } from '@/utils/supabase/admin';
import {
  ensureRazorpayPaymentCaptured,
  fetchRazorpayOrderPayments,
} from '@/lib/razorpay';
import {
  fulfillPaidOrderAtomic,
  markOrderPaymentFailed,
} from '@/lib/order-fulfillment';

/**
 * Layer 2 UPI Dropout Recovery endpoint:
 * Called when a customer closes/returns from GPay/PhonePe or Razorpay modal dismisses/fails.
 * Directly verifies payment status with Razorpay API so dropped UPI sessions still confirm cleanly.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const orderId = String(body.orderId || '');
    const markFailedIfUnpaid = Boolean(body.markFailedIfUnpaid);

    if (!orderId) {
      return NextResponse.json({ error: 'Missing orderId' }, { status: 400 });
    }

    const supabaseAdmin = createServiceRoleClient();
    const { data: order } = await supabaseAdmin
      .from('orders')
      .select('id, order_number, payment_status, order_status, total_amount')
      .eq('id', orderId)
      .single();

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (order.payment_status === 'Paid') {
      return NextResponse.json({
        paid: true,
        status: 'Paid',
        orderId: order.id,
        orderNumber: order.order_number,
      });
    }

    // Look up Razorpay orders associated with this DB order
    const { data: paymentRows } = await supabaseAdmin
      .from('payments')
      .select('id, razorpay_order_id, status')
      .eq('order_id', order.id)
      .order('created_at', { ascending: false });

    let foundFailedAttempt = false;
    let latestFailedRzpOrderId = '';
    let latestFailedPaymentId = '';

    for (const pRow of paymentRows || []) {
      if (!pRow.razorpay_order_id) continue;
      try {
        const attempts = await fetchRazorpayOrderPayments(pRow.razorpay_order_id);
        const captured = attempts.find(
          (p) => p.status === 'captured' || p.status === 'authorized'
        );

        if (captured) {
          const finalized = await ensureRazorpayPaymentCaptured(captured);
          const result = await fulfillPaidOrderAtomic({
            orderId: order.id,
            razorpayOrderId: pRow.razorpay_order_id,
            razorpayPaymentId: finalized.id,
            paidAmountPaise: Number(finalized.amount),
            rawPayload: finalized as unknown as Record<string, unknown>,
            source: 'checkout_recovery',
          });

          if (result.fulfilled) {
            return NextResponse.json({
              paid: true,
              recovered: true,
              status: 'Paid',
              orderId: order.id,
              orderNumber: order.order_number,
            });
          }
        }

        const failed = attempts.find((p) => p.status === 'failed');
        if (failed) {
          foundFailedAttempt = true;
          latestFailedRzpOrderId = pRow.razorpay_order_id;
          latestFailedPaymentId = failed.id;
        }
      } catch {
        // Continue checking other payment attempts
      }
    }

    if (foundFailedAttempt || markFailedIfUnpaid) {
      await markOrderPaymentFailed({
        orderId: order.id,
        razorpayOrderId: latestFailedRzpOrderId || paymentRows?.[0]?.razorpay_order_id,
        razorpayPaymentId: latestFailedPaymentId || undefined,
      });

      return NextResponse.json({
        paid: false,
        status: 'Failed',
        orderId: order.id,
        orderNumber: order.order_number,
      });
    }

    return NextResponse.json({
      paid: false,
      status: order.payment_status,
      orderId: order.id,
      orderNumber: order.order_number,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Status check failed' },
      { status: 500 }
    );
  }
}
