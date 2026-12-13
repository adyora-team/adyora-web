import { NextRequest, NextResponse } from 'next/server';
import { createServiceRoleClient } from '@/utils/supabase/admin';
import {
  ensureRazorpayPaymentCaptured,
  fetchRazorpayPayment,
  verifyRazorpayPaymentSignature,
} from '@/lib/razorpay';
import {
  fulfillPaidOrderAtomic,
  markOrderPaymentFailed,
} from '@/lib/order-fulfillment';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const orderId = String(body.orderId || '').trim();
    const razorpayOrderId = String(body.razorpay_order_id || '').trim();
    const razorpayPaymentId = String(body.razorpay_payment_id || '').trim();
    const razorpaySignature = String(body.razorpay_signature || '').trim();

    if (!orderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return NextResponse.json(
        { error: 'Missing required payment verification parameters.' },
        { status: 400 }
      );
    }

    // 0. Verify razorpayOrderId is strictly bound to this DB orderId before doing anything else
    const supabaseAdmin = createServiceRoleClient();
    const { data: paymentRow } = await supabaseAdmin
      .from('payments')
      .select('id, order_id, status')
      .eq('razorpay_order_id', razorpayOrderId)
      .eq('order_id', orderId)
      .maybeSingle();

    if (!paymentRow) {
      return NextResponse.json(
        { error: 'Payment record does not match this order.' },
        { status: 400 }
      );
    }

    // 1. Cryptographically verify Razorpay HMAC signature server-side
    const isValid = verifyRazorpayPaymentSignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    if (!isValid) {
      await markOrderPaymentFailed({
        orderId,
        razorpayOrderId,
        razorpayPaymentId,
      });

      return NextResponse.json(
        { error: 'Invalid payment signature verification.' },
        { status: 400 }
      );
    }

    // 2. Fetch payment directly from Razorpay API to strictly verify paise amount & status
    let rzpPayment = await fetchRazorpayPayment(razorpayPaymentId);

    if (rzpPayment.order_id !== razorpayOrderId) {
      await markOrderPaymentFailed({
        orderId,
        razorpayOrderId,
        razorpayPaymentId,
      });
      return NextResponse.json(
        { error: 'Payment does not match this Razorpay order.' },
        { status: 400 }
      );
    }

    // If Razorpay returned 'authorized' (e.g. manual capture / test mode), capture immediately
    if (rzpPayment.status === 'authorized') {
      rzpPayment = await ensureRazorpayPaymentCaptured(rzpPayment);
    }

    if (rzpPayment.status !== 'captured' && rzpPayment.status !== 'authorized') {
      await markOrderPaymentFailed({
        orderId,
        razorpayOrderId,
        razorpayPaymentId,
        rawPayload: rzpPayment as unknown as Record<string, unknown>,
      });
      return NextResponse.json(
        {
          error:
            rzpPayment.error_description ||
            `Payment not captured (status: ${rzpPayment.status}).`,
        },
        { status: 400 }
      );
    }

    // 3. Atomic fulfillment with exact paise check & compare-and-swap idempotency
    const result = await fulfillPaidOrderAtomic({
      orderId,
      razorpayOrderId,
      razorpayPaymentId,
      paidAmountPaise: Number(rzpPayment.amount),
      razorpaySignature,
      rawPayload: rzpPayment as unknown as Record<string, unknown>,
      source: 'verify',
    });

    if (!result.fulfilled) {
      return NextResponse.json(
        { error: result.error || 'Payment verification failed.' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      verified: true,
      alreadyProcessed: Boolean(result.alreadyProcessed),
      orderId: result.orderId,
      orderNumber: result.orderNumber,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Payment verification failed.',
      },
      { status: 500 }
    );
  }
}
