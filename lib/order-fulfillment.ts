import { revalidateTag } from 'next/cache';
import { createServiceRoleClient } from '@/utils/supabase/admin';
import { sendTransactionalEmail } from '@/lib/brevo';

export interface FulfillPaidOrderParams {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  paidAmountPaise: number;
  razorpaySignature?: string;
  webhookEventId?: string | null;
  rawPayload?: Record<string, unknown>;
  source: 'verify' | 'webhook' | 'checkout_recovery' | 'admin_sync';
}

export interface FulfillPaidOrderResult {
  fulfilled: boolean;
  alreadyProcessed?: boolean;
  orderId?: string;
  orderNumber?: string;
  error?: string;
}

/**
 * Atomically transitions an unpaid order to Paid + Confirmed with:
 * 1. Strict paise amount validation against DB order total.
 * 2. PostgreSQL row-level compare-and-swap (`WHERE id = $1 AND payment_status != 'Paid'`)
 *    so verify + webhook + admin sync NEVER double-deduct stock or send duplicate emails.
 * 3. Single inventory deduction, coupon usage increment, cache revalidation, and Brevo notifications.
 */
export async function fulfillPaidOrderAtomic(
  params: FulfillPaidOrderParams
): Promise<FulfillPaidOrderResult> {
  const supabaseAdmin = createServiceRoleClient();
  const now = new Date().toISOString();

  // 1. Read order to validate existence and exact amount in paise
  const { data: existingOrder, error: fetchErr } = await supabaseAdmin
    .from('orders')
    .select('id, order_number, total_amount, payment_status, order_status')
    .eq('id', params.orderId)
    .single();

  if (fetchErr || !existingOrder) {
    return { fulfilled: false, error: 'Order not found.' };
  }

  // Verify razorpayOrderId strictly belongs to this order in payments table
  if (params.razorpayOrderId) {
    const { data: linkedPayment } = await supabaseAdmin
      .from('payments')
      .select('id, order_id')
      .eq('razorpay_order_id', params.razorpayOrderId)
      .maybeSingle();

    if (linkedPayment && linkedPayment.order_id !== params.orderId) {
      return {
        fulfilled: false,
        error: 'Payment order does not belong to this order.',
      };
    }
  }

  const expectedPaise = Math.round(Number(existingOrder.total_amount) * 100);
  if (
    !Number.isFinite(params.paidAmountPaise) ||
    params.paidAmountPaise !== expectedPaise
  ) {
    return {
      fulfilled: false,
      error: `Payment amount mismatch (paid ${params.paidAmountPaise} paise, expected ${expectedPaise} paise).`,
    };
  }

  // If already Paid, update payment metadata idempotently and return early
  if (existingOrder.payment_status === 'Paid') {
    if (params.webhookEventId || params.rawPayload) {
      await supabaseAdmin
        .from('payments')
        .update({
          razorpay_payment_id: params.razorpayPaymentId || undefined,
          status: 'captured',
          ...(params.webhookEventId
            ? { webhook_event_id: params.webhookEventId }
            : {}),
          ...(params.rawPayload ? { raw_payload: params.rawPayload } : {}),
          updated_at: now,
        })
        .eq('razorpay_order_id', params.razorpayOrderId);
    }

    return {
      fulfilled: true,
      alreadyProcessed: true,
      orderId: existingOrder.id,
      orderNumber: existingOrder.order_number,
    };
  }

  // 2. Atomic compare-and-swap lock: ONLY ONE concurrent caller can claim payment_status != 'Paid'
  const { data: claimedOrder, error: claimErr } = await supabaseAdmin
    .from('orders')
    .update({
      payment_status: 'Paid',
      order_status: 'Confirmed',
      updated_at: now,
    })
    .eq('id', params.orderId)
    .neq('payment_status', 'Paid')
    .select('*, order_items(*)')
    .maybeSingle();

  if (claimErr) {
    return { fulfilled: false, error: claimErr.message };
  }

  // Another concurrent process (e.g. webhook or verify) won the atomic lock
  if (!claimedOrder) {
    return {
      fulfilled: true,
      alreadyProcessed: true,
      orderId: existingOrder.id,
      orderNumber: existingOrder.order_number,
    };
  }

  // 3. Persist captured payment record
  await supabaseAdmin
    .from('payments')
    .update({
      razorpay_payment_id: params.razorpayPaymentId,
      ...(params.razorpaySignature
        ? { razorpay_signature: params.razorpaySignature }
        : {}),
      status: 'captured',
      ...(params.webhookEventId ? { webhook_event_id: params.webhookEventId } : {}),
      ...(params.rawPayload ? { raw_payload: params.rawPayload } : {}),
      updated_at: now,
    })
    .eq('razorpay_order_id', params.razorpayOrderId);

  // 4. Deduct inventory stock ONCE (both product and variant levels)
  const items = Array.isArray(claimedOrder.order_items)
    ? claimedOrder.order_items
    : [];

  for (const item of items) {
    if (item.product_id) {
      const { data: prod } = await supabaseAdmin
        .from('products')
        .select('stock_quantity')
        .eq('id', item.product_id)
        .single();

      if (prod) {
        const nextStock = Math.max(
          0,
          Number(prod.stock_quantity) - Number(item.quantity)
        );
        await supabaseAdmin
          .from('products')
          .update({ stock_quantity: nextStock, updated_at: now })
          .eq('id', item.product_id);
      }
    }

    if (item.variant_id) {
      const { data: variant } = await supabaseAdmin
        .from('product_variants')
        .select('stock_quantity')
        .eq('id', item.variant_id)
        .single();

      if (variant) {
        const nextVarStock = Math.max(
          0,
          Number(variant.stock_quantity) - Number(item.quantity)
        );
        await supabaseAdmin
          .from('product_variants')
          .update({ stock_quantity: nextVarStock, updated_at: now })
          .eq('id', item.variant_id);
      }
    }
  }

  // 5. Record coupon usage ONCE if applied
  if (claimedOrder.coupon_id) {
    await supabaseAdmin.from('coupon_usage').insert({
      coupon_id: claimedOrder.coupon_id,
      user_id: claimedOrder.user_id,
      customer_email: claimedOrder.customer_email,
      order_id: claimedOrder.id,
    });

    const { data: c } = await supabaseAdmin
      .from('coupons')
      .select('used_count')
      .eq('id', claimedOrder.coupon_id)
      .single();

    if (c) {
      await supabaseAdmin
        .from('coupons')
        .update({ used_count: Number(c.used_count || 0) + 1 })
        .eq('id', claimedOrder.coupon_id);
    }
  }

  try {
    revalidateTag('products');
  } catch {
    // non-fatal outside request context
  }

  // 6. Send single Customer Order Confirmation + single Admin New Order Alert via Brevo
  const formattedTotal = `₹${Number(claimedOrder.total_amount).toLocaleString('en-IN')}`;
  const adminAlertEmail =
    process.env.ADMIN_ALERT_EMAIL || 'adyoraclothing.in@gmail.com';
  const shippingSummary = claimedOrder.shipping_address
    ? `${claimedOrder.shipping_address.city || ''}, ${claimedOrder.shipping_address.state || ''} - ${claimedOrder.shipping_address.postal_code || ''}`.trim()
    : '';

  await Promise.allSettled([
    sendTransactionalEmail({
      toEmail: claimedOrder.customer_email,
      toName: claimedOrder.customer_name,
      templateType: 'order_confirmation',
      orderId: claimedOrder.id,
      variables: {
        customerName: claimedOrder.customer_name,
        orderNumber: claimedOrder.order_number,
        totalAmount: formattedTotal,
      },
    }),
    sendTransactionalEmail({
      toEmail: adminAlertEmail,
      toName: 'ADYORA Admin',
      templateType: 'admin_new_order',
      orderId: claimedOrder.id,
      variables: {
        customerName: claimedOrder.customer_name,
        customerEmail: claimedOrder.customer_email,
        customerPhone: claimedOrder.customer_phone,
        orderNumber: claimedOrder.order_number,
        totalAmount: formattedTotal,
        shippingAddressSummary: shippingSummary,
      },
    }),
  ]);

  return {
    fulfilled: true,
    alreadyProcessed: false,
    orderId: claimedOrder.id,
    orderNumber: claimedOrder.order_number,
  };
}

/**
 * Safely persists a Failed payment state without ever overwriting an already Paid/Captured order.
 */
export async function markOrderPaymentFailed(params: {
  orderId: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  webhookEventId?: string | null;
  rawPayload?: Record<string, unknown>;
}) {
  const supabaseAdmin = createServiceRoleClient();
  const now = new Date().toISOString();

  if (params.razorpayOrderId) {
    await supabaseAdmin
      .from('payments')
      .update({
        ...(params.razorpayPaymentId
          ? { razorpay_payment_id: params.razorpayPaymentId }
          : {}),
        status: 'failed',
        ...(params.webhookEventId
          ? { webhook_event_id: params.webhookEventId }
          : {}),
        ...(params.rawPayload ? { raw_payload: params.rawPayload } : {}),
        updated_at: now,
      })
      .eq('razorpay_order_id', params.razorpayOrderId)
      .neq('status', 'captured');
  }

  await supabaseAdmin
    .from('orders')
    .update({
      payment_status: 'Failed',
      updated_at: now,
    })
    .eq('id', params.orderId)
    .neq('payment_status', 'Paid');
}
