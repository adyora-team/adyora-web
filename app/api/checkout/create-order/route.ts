import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
import { createServiceRoleClient } from '@/utils/supabase/admin';
import {
  createRazorpayOrder,
  ensureRazorpayPaymentCaptured,
  fetchRazorpayOrderPayments,
  getRazorpayKeyId,
} from '@/lib/razorpay';
import { getWebsiteSettings } from '@/lib/cms';
import { fulfillPaidOrderAtomic } from '@/lib/order-fulfillment';
import {
  isValidEmail,
  isValidIndianPincode,
  normalizeIndianPhone,
  normalizeIndianPincode,
  normalizeIndianState,
} from '@/lib/indian-states';

interface CheckoutCartItemInput {
  productId: string;
  variantId?: string | null;
  size?: string;
  colour?: string;
  imageUrl?: string;
  quantity: number;
}

interface ProductVariantRow {
  id: string;
  sku: string;
  size: string;
  colour_name: string;
  selling_price_override: number | null;
  stock_quantity: number;
  is_active: boolean;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const items: CheckoutCartItemInput[] = Array.isArray(body.items)
      ? body.items
      : [];
    const shippingAddress = body.shippingAddress || {};
    const couponCode = String(body.couponCode || '').trim().toUpperCase();
    const retryOrderId = body.retryOrderId ? String(body.retryOrderId).trim() : null;

    const keyId = getRazorpayKeyId();
    if (!keyId) {
      return NextResponse.json(
        { error: 'Payment gateway is temporarily unavailable. Please contact support.' },
        { status: 500 }
      );
    }

    const cookieStore = await cookies();
    const supabaseUserClient = createClient(cookieStore);
    const {
      data: { user },
    } = await supabaseUserClient.auth.getUser();

    const supabaseAdmin = createServiceRoleClient();
    const settings = await getWebsiteSettings();

    if (settings.store_open === false) {
      return NextResponse.json(
        { error: 'Our store is currently paused and not accepting new orders. Please try again later.' },
        { status: 400 }
      );
    }

    // Support retry payment on an existing unpaid order with strict double-charge protection
    if (retryOrderId) {
      const { data: existingOrder, error: orderErr } = await supabaseAdmin
        .from('orders')
        .select('*')
        .eq('id', retryOrderId)
        .single();

      if (orderErr || !existingOrder) {
        return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
      }

      // Ownership validation for retry
      const reqEmail = String(shippingAddress.email || '').trim().toLowerCase();
      if (existingOrder.user_id && user?.id && existingOrder.user_id !== user.id) {
        return NextResponse.json(
          { error: 'You do not have permission to retry this order.' },
          { status: 403 }
        );
      }
      if (
        !user?.id &&
        reqEmail &&
        existingOrder.customer_email &&
        reqEmail !== String(existingOrder.customer_email).toLowerCase()
      ) {
        return NextResponse.json(
          { error: 'Order email mismatch. Please start a fresh checkout.' },
          { status: 403 }
        );
      }

      if (existingOrder.payment_status === 'Paid') {
        return NextResponse.json({
          alreadyPaid: true,
          orderId: existingOrder.id,
          orderNumber: existingOrder.order_number,
        });
      }

      if (
        existingOrder.order_status === 'Cancelled' ||
        existingOrder.order_status === 'Refunded' ||
        existingOrder.payment_status === 'Refunded'
      ) {
        return NextResponse.json(
          { error: 'This order can no longer be paid. Please place a new order.' },
          { status: 400 }
        );
      }

      // Check Razorpay API first so delayed UPI/card payments NEVER cause a double charge
      const { data: priorPayments } = await supabaseAdmin
        .from('payments')
        .select('razorpay_order_id')
        .eq('order_id', existingOrder.id)
        .order('created_at', { ascending: false });

      for (const pRow of priorPayments || []) {
        if (!pRow.razorpay_order_id) continue;
        try {
          const attempts = await fetchRazorpayOrderPayments(pRow.razorpay_order_id);
          const paidAttempt = attempts.find(
            (p) => p.status === 'captured' || p.status === 'authorized'
          );
          if (paidAttempt) {
            const finalized = await ensureRazorpayPaymentCaptured(paidAttempt);
            const recovered = await fulfillPaidOrderAtomic({
              orderId: existingOrder.id,
              razorpayOrderId: pRow.razorpay_order_id,
              razorpayPaymentId: finalized.id,
              paidAmountPaise: Number(finalized.amount),
              rawPayload: finalized as unknown as Record<string, unknown>,
              source: 'checkout_recovery',
            });
            if (recovered.fulfilled) {
              return NextResponse.json({
                alreadyPaid: true,
                orderId: existingOrder.id,
                orderNumber: existingOrder.order_number,
              });
            }
          }
        } catch {
          // Continue to create a fresh Razorpay order if previous lookup fails
        }
      }

      const rzpOrder = await createRazorpayOrder({
        amountInRupees: Number(existingOrder.total_amount),
        currency: settings.currency_code || 'INR',
        receipt: existingOrder.order_number,
        notes: {
          order_id: existingOrder.id,
          order_number: existingOrder.order_number,
        },
      });

      const { error: retryPaymentInsertErr } = await supabaseAdmin
        .from('payments')
        .insert({
          order_id: existingOrder.id,
          razorpay_order_id: rzpOrder.id,
          amount: Number(existingOrder.total_amount),
          currency: rzpOrder.currency,
          status: 'created',
        });

      if (retryPaymentInsertErr) {
        throw new Error('Failed to record payment attempt. Please try again.');
      }

      return NextResponse.json({
        orderId: existingOrder.id,
        orderNumber: existingOrder.order_number,
        razorpayOrderId: rzpOrder.id,
        amountInPaise: rzpOrder.amount,
        currency: rzpOrder.currency,
        keyId,
      });
    }

    if (items.length === 0) {
      return NextResponse.json({ error: 'Your cart is empty.' }, { status: 400 });
    }

    // Strictly validate and normalize all Indian shipping fields
    const fullName = String(shippingAddress.full_name || '').trim();
    const email = String(shippingAddress.email || '').trim().toLowerCase();
    const normalizedPhone = normalizeIndianPhone(String(shippingAddress.phone || ''));
    const addressLine1 = String(shippingAddress.address_line1 || '').trim();
    const addressLine2 = String(shippingAddress.address_line2 || '').trim();
    const city = String(shippingAddress.city || '').trim();
    const canonicalState = normalizeIndianState(String(shippingAddress.state || ''));
    const normalizedPincode = normalizeIndianPincode(
      String(shippingAddress.postal_code || '')
    );

    if (fullName.length < 2) {
      return NextResponse.json(
        { error: 'Please enter a valid full name.' },
        { status: 400 }
      );
    }
    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }
    if (!normalizedPhone) {
      return NextResponse.json(
        { error: 'Please enter a valid 10-digit Indian mobile number.' },
        { status: 400 }
      );
    }
    if (addressLine1.length < 4) {
      return NextResponse.json(
        { error: 'Please enter your complete street/house address (Address Line 1).' },
        { status: 400 }
      );
    }
    if (city.length < 2) {
      return NextResponse.json(
        { error: 'Please enter a valid city / town name.' },
        { status: 400 }
      );
    }
    if (!canonicalState) {
      return NextResponse.json(
        { error: 'Please select a valid Indian State or Union Territory.' },
        { status: 400 }
      );
    }
    if (!isValidIndianPincode(normalizedPincode)) {
      return NextResponse.json(
        { error: 'Please enter a valid 6-digit Indian PIN code.' },
        { status: 400 }
      );
    }

    // 1. Validate product prices & stock strictly from Supabase
    const productIds = Array.from(new Set(items.map((i) => i.productId)));
    const { data: dbProducts, error: prodErr } = await supabaseAdmin
      .from('products')
      .select(
        'id, name, sku, selling_price, stock_quantity, is_published, product_images(image_url, display_order, variant_id, alt_text), product_variants(id, sku, size, colour_name, selling_price_override, stock_quantity, is_active)'
      )
      .in('id', productIds);

    if (prodErr || !dbProducts || dbProducts.length === 0) {
      return NextResponse.json(
        { error: 'Could not verify cart products from database.' },
        { status: 400 }
      );
    }

    let verifiedSubtotal = 0;
    const productRequestedQty = new Map<string, number>();
    const variantRequestedQty = new Map<string, number>();

    const verifiedOrderItems: Array<{
      product_id: string;
      variant_id: string | null;
      product_name: string;
      sku: string;
      size: string;
      colour: string;
      image_url: string;
      unit_price: number;
      quantity: number;
      line_total: number;
    }> = [];

    for (const item of items) {
      const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
      const product = dbProducts.find((p) => p.id === item.productId);
      if (!product || !product.is_published) {
        return NextResponse.json(
          { error: 'One or more products in your bag are no longer available.' },
          { status: 400 }
        );
      }

      const variants: ProductVariantRow[] = Array.isArray(product.product_variants)
        ? (product.product_variants as ProductVariantRow[])
        : [];

      let variant: ProductVariantRow | undefined = item.variantId
        ? variants.find((v) => v.id === item.variantId)
        : undefined;

      // Fallback match by (size, colour_name) if variantId was not present in cart
      if (!variant && variants.length > 0 && (item.size || item.colour)) {
        const sizeLower = (item.size || '').trim().toLowerCase();
        const colourLower = (item.colour || '').trim().toLowerCase();
        variant = variants.find(
          (v) =>
            v.is_active !== false &&
            (!sizeLower || (v.size || '').trim().toLowerCase() === sizeLower) &&
            (!colourLower || (v.colour_name || '').trim().toLowerCase() === colourLower)
        );
      }

      if (variant && variant.is_active === false) {
        return NextResponse.json(
          { error: `Selected option for "${product.name}" is currently unavailable.` },
          { status: 400 }
        );
      }

      if (variant) {
        const nextVarQty = (variantRequestedQty.get(variant.id) || 0) + qty;
        variantRequestedQty.set(variant.id, nextVarQty);
        if (Number(variant.stock_quantity) < nextVarQty) {
          return NextResponse.json(
            {
              error: `Insufficient stock for "${product.name}"${item.size ? ` (${item.size})` : ''}. Available: ${variant.stock_quantity}.`,
            },
            { status: 400 }
          );
        }
      }

      const nextProdQty = (productRequestedQty.get(product.id) || 0) + qty;
      productRequestedQty.set(product.id, nextProdQty);
      if (!variant && Number(product.stock_quantity) < nextProdQty) {
        return NextResponse.json(
          {
            error: `Insufficient stock for "${product.name}". Available: ${product.stock_quantity}.`,
          },
          { status: 400 }
        );
      }

      const unitPrice =
        variant?.selling_price_override !== null &&
        variant?.selling_price_override !== undefined
          ? Number(variant.selling_price_override)
          : Number(product.selling_price);

      const lineTotal = Math.round(unitPrice * qty * 100) / 100;
      verifiedSubtotal = Math.round((verifiedSubtotal + lineTotal) * 100) / 100;

      const sortedImages = Array.isArray(product.product_images)
        ? [...product.product_images].sort(
            (a, b) => (a.display_order || 0) - (b.display_order || 0)
          )
        : [];

      const itemColourLower = (item.colour || variant?.colour_name || '')
        .trim()
        .toLowerCase();

      const variantLinkedImage = variant?.id
        ? sortedImages.find((img) => img.variant_id === variant.id)
        : undefined;
      const clientMatchedImage = item.imageUrl
        ? sortedImages.find((img) => img.image_url === item.imageUrl)
        : undefined;
      const altMatchedImage = itemColourLower
        ? sortedImages.find((img) =>
            (img.alt_text || '').toLowerCase().includes(itemColourLower)
          )
        : undefined;

      const resolvedImageUrl =
        variantLinkedImage?.image_url ||
        clientMatchedImage?.image_url ||
        altMatchedImage?.image_url ||
        sortedImages[0]?.image_url ||
        '';

      verifiedOrderItems.push({
        product_id: product.id,
        variant_id: variant?.id || null,
        product_name: product.name,
        sku: variant?.sku || product.sku,
        size: item.size || variant?.size || '',
        colour: item.colour || variant?.colour_name || '',
        image_url: resolvedImageUrl,
        unit_price: unitPrice,
        quantity: qty,
        line_total: lineTotal,
      });
    }

    // 2. Validate Coupon Server-Side strictly (never silently drop a coupon and overcharge)
    let discountAmount = 0;
    let appliedCouponId: string | null = null;
    let appliedCouponCode = '';

    if (couponCode) {
      const { data: coupon } = await supabaseAdmin
        .from('coupons')
        .select('*')
        .eq('code', couponCode)
        .eq('is_active', true)
        .single();

      if (!coupon) {
        return NextResponse.json(
          { error: `Coupon "${couponCode}" is invalid or no longer active. Please remove it to continue.` },
          { status: 400 }
        );
      }

      const now = Date.now();
      if (coupon.start_date && new Date(coupon.start_date).getTime() > now) {
        return NextResponse.json(
          { error: `Coupon "${couponCode}" is not yet active.` },
          { status: 400 }
        );
      }
      if (coupon.expiry_date && new Date(coupon.expiry_date).getTime() < now) {
        return NextResponse.json(
          { error: `Coupon "${couponCode}" has expired. Please remove it to continue.` },
          { status: 400 }
        );
      }
      if (verifiedSubtotal < Number(coupon.minimum_order_value || 0)) {
        return NextResponse.json(
          {
            error: `Coupon "${couponCode}" requires a minimum order value of ₹${Number(
              coupon.minimum_order_value
            ).toLocaleString('en-IN')}.`,
          },
          { status: 400 }
        );
      }
      if (
        coupon.usage_limit !== null &&
        Number(coupon.used_count || 0) >= Number(coupon.usage_limit)
      ) {
        return NextResponse.json(
          { error: `Coupon "${couponCode}" has reached its maximum usage limit.` },
          { status: 400 }
        );
      }

      if (coupon.per_customer_limit) {
        let usageQuery = supabaseAdmin
          .from('coupon_usage')
          .select('id', { count: 'exact', head: true })
          .eq('coupon_id', coupon.id);

        if (user?.id) {
          usageQuery = usageQuery.or(
            `user_id.eq.${user.id},customer_email.eq.${email}`
          );
        } else {
          usageQuery = usageQuery.eq('customer_email', email);
        }

        const { count } = await usageQuery;
        if ((count || 0) >= Number(coupon.per_customer_limit)) {
          return NextResponse.json(
            {
              error: `You have already used coupon "${couponCode}" the maximum number of times.`,
            },
            { status: 400 }
          );
        }
      }

      if (coupon.discount_type === 'percentage') {
        discountAmount =
          (verifiedSubtotal * Number(coupon.discount_amount)) / 100;
        if (coupon.maximum_discount !== null) {
          discountAmount = Math.min(
            discountAmount,
            Number(coupon.maximum_discount)
          );
        }
      } else {
        discountAmount = Number(coupon.discount_amount);
      }
      discountAmount = Math.min(
        verifiedSubtotal,
        Math.round(discountAmount * 100) / 100
      );
      appliedCouponId = coupon.id;
      appliedCouponCode = coupon.code;
    }

    // 3. Calculate Tax & Shipping from Website Settings
    const taxableBase = Math.max(0, verifiedSubtotal - discountAmount);
    const taxAmount =
      Math.round(
        ((taxableBase * Number(settings.tax_percentage || 0)) / 100) * 100
      ) / 100;
    const freeThreshold = Number(settings.free_shipping_threshold ?? 1999);
    const shippingAmount =
      freeThreshold <= 0 || taxableBase >= freeThreshold
        ? 0
        : Number(settings.shipping_flat_rate ?? 0);
    const totalAmount =
      Math.round((taxableBase + taxAmount + shippingAmount) * 100) / 100;

    if (totalAmount < 1) {
      return NextResponse.json(
        {
          error:
            'Payable total must be at least ₹1.00 for online payment. Please adjust your cart or coupon.',
        },
        { status: 400 }
      );
    }

    // 4. Create Pending Order in Supabase
    const orderNumber = `ADY-${Date.now().toString().slice(-6)}-${Math.floor(
      100 + Math.random() * 900
    )}`;

    const { data: createdOrder, error: createOrderErr } = await supabaseAdmin
      .from('orders')
      .insert({
        order_number: orderNumber,
        user_id: user?.id || null,
        customer_name: fullName,
        customer_email: email,
        customer_phone: normalizedPhone,
        shipping_address: {
          full_name: fullName,
          phone: normalizedPhone,
          address_line1: addressLine1,
          address_line2: addressLine2,
          city,
          state: canonicalState,
          postal_code: normalizedPincode,
          country: 'India',
        },
        subtotal: verifiedSubtotal,
        discount_amount: discountAmount,
        tax_amount: taxAmount,
        shipping_amount: shippingAmount,
        total_amount: totalAmount,
        coupon_id: appliedCouponId,
        coupon_code: appliedCouponCode,
        payment_status: 'Pending',
        order_status: 'Pending',
        shipping_status: 'Not Shipped',
      })
      .select('*')
      .single();

    if (createOrderErr || !createdOrder) {
      throw new Error(createOrderErr?.message || 'Failed to create pending order.');
    }

    try {
      const orderItemsPayload = verifiedOrderItems.map((oi) => ({
        ...oi,
        order_id: createdOrder.id,
      }));
      const { error: itemsInsertErr } = await supabaseAdmin
        .from('order_items')
        .insert(orderItemsPayload);

      if (itemsInsertErr) {
        throw new Error(itemsInsertErr.message || 'Failed to save order items.');
      }

      // 5. Create Razorpay Order Server-Side
      const razorpayOrder = await createRazorpayOrder({
        amountInRupees: totalAmount,
        currency: settings.currency_code || 'INR',
        receipt: orderNumber,
        notes: {
          order_id: createdOrder.id,
          order_number: orderNumber,
          customer_email: createdOrder.customer_email,
        },
      });

      // 6. Store Payment Record in Supabase (MUST succeed before opening Razorpay)
      const { error: paymentInsertErr } = await supabaseAdmin
        .from('payments')
        .insert({
          order_id: createdOrder.id,
          razorpay_order_id: razorpayOrder.id,
          amount: totalAmount,
          currency: razorpayOrder.currency,
          status: 'created',
        });

      if (paymentInsertErr) {
        throw new Error(
          paymentInsertErr.message || 'Failed to initialize payment record.'
        );
      }

      return NextResponse.json({
        orderId: createdOrder.id,
        orderNumber: createdOrder.order_number,
        razorpayOrderId: razorpayOrder.id,
        amountInPaise: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        verifiedTotal: totalAmount,
        keyId,
      });
    } catch (initErr) {
      // Roll back the orphaned unpaid order if Razorpay or DB child insert failed
      await supabaseAdmin.from('orders').delete().eq('id', createdOrder.id);
      throw initErr;
    }
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Checkout order initialization failed.',
      },
      { status: 500 }
    );
  }
}
