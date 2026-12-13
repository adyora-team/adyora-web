import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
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
 * Layer 3 UPI Recovery:
 * Admin "Sync Payments" (bulk) and per-order "Check Paid" direct Razorpay API verification.
 */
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

    const body = await req.json().catch(() => ({}));
    const singleOrderId = body.orderId ? String(body.orderId) : '';

    const supabaseAdmin = createServiceRoleClient();

    let ordersToCheck: Array<{
      id: string;
      order_number: string;
      payment_status: string;
      total_amount: number;
    }> = [];

    if (singleOrderId) {
      const { data: ord } = await supabaseAdmin
        .from('orders')
        .select('id, order_number, payment_status, total_amount')
        .eq('id', singleOrderId)
        .single();
      if (!ord) {
        return NextResponse.json({ error: 'Order not found' }, { status: 404 });
      }
      ordersToCheck = [ord];
    } else {
      const fourteenDaysAgo = new Date(
        Date.now() - 14 * 24 * 60 * 60 * 1000
      ).toISOString();
      const { data: pendingOrders } = await supabaseAdmin
        .from('orders')
        .select('id, order_number, payment_status, total_amount')
        .in('payment_status', ['Pending', 'Failed'])
        .gte('created_at', fourteenDaysAgo)
        .order('created_at', { ascending: false })
        .limit(50);

      ordersToCheck = pendingOrders || [];
    }

    let checked = 0;
    let recovered = 0;
    let markedFailed = 0;
    const details: Array<{
      orderId: string;
      orderNumber: string;
      outcome: 'already_paid' | 'recovered_paid' | 'marked_failed' | 'still_pending' | 'error';
      note?: string;
    }> = [];

    for (const ord of ordersToCheck) {
      checked++;
      if (ord.payment_status === 'Paid') {
        details.push({
          orderId: ord.id,
          orderNumber: ord.order_number,
          outcome: 'already_paid',
        });
        continue;
      }

      const { data: paymentRows } = await supabaseAdmin
        .from('payments')
        .select('id, razorpay_order_id, status')
        .eq('order_id', ord.id)
        .order('created_at', { ascending: false });

      if (!paymentRows || paymentRows.length === 0) {
        details.push({
          orderId: ord.id,
          orderNumber: ord.order_number,
          outcome: 'still_pending',
          note: 'No Razorpay payment attempt found',
        });
        continue;
      }

      let recoveredThisOrder = false;
      let sawFailedAttempt = false;
      let failedRzpOrderId = '';
      let failedRzpPaymentId = '';
      let lastErr = '';

      for (const pRow of paymentRows) {
        if (!pRow.razorpay_order_id) continue;
        try {
          const rzpPayments = await fetchRazorpayOrderPayments(
            pRow.razorpay_order_id
          );
          const captured = rzpPayments.find(
            (p) => p.status === 'captured' || p.status === 'authorized'
          );

          if (captured) {
            const finalized = await ensureRazorpayPaymentCaptured(captured);
            const res = await fulfillPaidOrderAtomic({
              orderId: ord.id,
              razorpayOrderId: pRow.razorpay_order_id,
              razorpayPaymentId: finalized.id,
              paidAmountPaise: Number(finalized.amount),
              rawPayload: finalized as unknown as Record<string, unknown>,
              source: 'admin_sync',
            });

            if (res.fulfilled) {
              recovered++;
              recoveredThisOrder = true;
              details.push({
                orderId: ord.id,
                orderNumber: ord.order_number,
                outcome: 'recovered_paid',
                note: `Verified Payment ID ${captured.id} via Razorpay API`,
              });
              break;
            } else {
              lastErr = res.error || 'Fulfillment rejected';
            }
          }

          const failed = rzpPayments.find((p) => p.status === 'failed');
          if (failed) {
            sawFailedAttempt = true;
            failedRzpOrderId = pRow.razorpay_order_id;
            failedRzpPaymentId = failed.id;
          }
        } catch (err) {
          lastErr = err instanceof Error ? err.message : 'Razorpay API error';
        }
      }

      if (!recoveredThisOrder) {
        if (sawFailedAttempt && ord.payment_status !== 'Failed') {
          await markOrderPaymentFailed({
            orderId: ord.id,
            razorpayOrderId: failedRzpOrderId,
            razorpayPaymentId: failedRzpPaymentId,
          });
          markedFailed++;
          details.push({
            orderId: ord.id,
            orderNumber: ord.order_number,
            outcome: 'marked_failed',
            note: 'Razorpay reported failed payment',
          });
        } else if (lastErr) {
          details.push({
            orderId: ord.id,
            orderNumber: ord.order_number,
            outcome: 'error',
            note: lastErr,
          });
        } else {
          details.push({
            orderId: ord.id,
            orderNumber: ord.order_number,
            outcome: 'still_pending',
            note: 'No captured payment found in Razorpay',
          });
        }
      }
    }

    return NextResponse.json({
      checked,
      recovered,
      markedFailed,
      details,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Payment sync failed' },
      { status: 500 }
    );
  }
}
