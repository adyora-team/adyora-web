import { createServiceRoleClient } from '@/utils/supabase/admin';
import { OFFICIAL_ADYORA_LOGO_URL } from '@/lib/cloudinary';

export type BrevoTemplateType =
  | 'welcome'
  | 'email_verification'
  | 'password_reset'
  | 'order_confirmation'
  | 'payment_confirmation'
  | 'order_shipped'
  | 'order_delivered'
  | 'order_cancelled'
  | 'refund_confirmation'
  | 'admin_new_order';

export interface EmailOrderItem {
  name: string;
  size?: string;
  colour?: string;
  quantity: number;
  price?: string | number;
  imageUrl?: string;
}

export interface SendBrevoEmailParams {
  toEmail: string;
  toName?: string;
  templateType: BrevoTemplateType;
  orderId?: string | null;
  variables?: {
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    orderNumber?: string;
    totalAmount?: string;
    subtotal?: string;
    discountAmount?: string;
    shippingAmount?: string;
    paymentMethod?: string;
    paymentStatus?: string;
    orderStatus?: string;
    orderDate?: string;
    trackingNumber?: string;
    courierName?: string;
    actionUrl?: string;
    itemsSummaryHtml?: string;
    shippingAddressSummary?: string;
    shippingAddress?: {
      full_name?: string;
      phone?: string;
      address_line1?: string;
      address_line2?: string;
      city?: string;
      state?: string;
      postal_code?: string;
      country?: string;
    };
    items?: EmailOrderItem[];
    refundAmount?: string;
  };
}

/**
 * Builds the visual 4-step progress tracker for order lifecycle emails (Zara / Amazon style).
 */
function renderOrderProgressTracker(activeStep: 1 | 2 | 3 | 4) {
  const steps = [
    { num: 1, label: 'CONFIRMED' },
    { num: 2, label: 'PROCESSING' },
    { num: 3, label: 'DISPATCHED' },
    { num: 4, label: 'DELIVERED' },
  ];

  return `
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 28px 0;">
      <tr>
        <td align="center">
          <table cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:520px;">
            <tr>
              ${steps
                .map((step, idx) => {
                  const isCompleted = step.num < activeStep;
                  const isCurrent = step.num === activeStep;
                  const isPending = step.num > activeStep;

                  const circleBg = isCompleted || isCurrent ? '#080808' : '#F3F4F6';
                  const circleColor = isCompleted || isCurrent ? '#FFFFFF' : '#9CA3AF';
                  const circleBorder = isPending ? '1px solid #D1D5DB' : 'none';
                  const labelColor = isCompleted || isCurrent ? '#080808' : '#9CA3AF';
                  const labelWeight = isCurrent ? '800' : isCompleted ? '700' : '600';
                  const symbol = isCompleted ? '&#10003;' : `${step.num}`;

                  const nodeHtml = `
                    <td align="center" style="vertical-align:top;width:22%;">
                      <div style="width:28px;height:28px;border-radius:50%;background-color:${circleBg};color:${circleColor};border:${circleBorder};font-size:11px;font-weight:800;line-height:28px;text-align:center;margin:0 auto 6px auto;">
                        ${symbol}
                      </div>
                      <div style="font-size:10px;font-weight:${labelWeight};letter-spacing:0.1em;text-transform:uppercase;color:${labelColor};">
                        ${step.label}
                      </div>
                    </td>
                  `;

                  const lineHtml =
                    idx < steps.length - 1
                      ? `
                    <td style="vertical-align:top;padding-top:13px;width:4%;">
                      <div style="height:2px;background-color:${step.num < activeStep ? '#080808' : '#E5E7EB'};min-width:24px;"></div>
                    </td>
                  `
                      : '';

                  return nodeHtml + lineHtml;
                })
                .join('')}
            </tr>
          </table>
        </td>
      </tr>
    </table>
  `;
}

/**
 * Parses raw items summary or items array into standard Zara/Amazon-style item cards.
 */
function renderOrderItemsTable(
  items: EmailOrderItem[] | undefined,
  fallbackHtml: string | undefined,
  subtotal: string,
  total: string,
  shipping: string = 'FREE'
) {
  let itemRows = '';

  if (items && items.length > 0) {
    itemRows = items
      .map(
        (it) => `
        <tr>
          <td style="padding:14px 16px;border-bottom:1px solid #EEEEEE;vertical-align:middle;">
            <table cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr>
                ${
                  it.imageUrl
                    ? `
                  <td width="64" style="vertical-align:top;padding-right:14px;">
                    <img src="${it.imageUrl}" alt="${it.name}" width="60" height="60" style="display:block;width:60px;height:60px;object-fit:cover;border:1px solid #E5E5E5;border-radius:3px;" />
                  </td>
                `
                    : `
                  <td width="64" style="vertical-align:top;padding-right:14px;">
                    <div style="width:60px;height:60px;background-color:#F5F5F5;border:1px solid #E5E5E5;border-radius:3px;text-align:center;line-height:60px;font-size:9px;font-weight:800;color:#888888;letter-spacing:0.05em;">
                      ADYORA
                    </div>
                  </td>
                `
                }
                <td style="vertical-align:top;">
                  <div style="font-size:13px;font-weight:800;color:#080808;text-transform:uppercase;letter-spacing:0.03em;margin-bottom:4px;">
                    ${it.name}
                  </div>
                  <div style="font-size:11px;color:#555555;margin-bottom:4px;">
                    ${it.size ? `<span style="background-color:#F3F4F6;color:#374151;font-weight:700;padding:2px 6px;border-radius:3px;margin-right:6px;display:inline-block;">SIZE: ${it.size}</span>` : ''}
                    ${it.colour ? `<span style="background-color:#F3F4F6;color:#374151;font-weight:700;padding:2px 6px;border-radius:3px;display:inline-block;">COLOUR: ${it.colour}</span>` : ''}
                  </div>
                  <div style="font-size:11px;color:#888888;">
                    Qty: <strong>${it.quantity}</strong>
                  </div>
                </td>
              </tr>
            </table>
          </td>
          <td align="center" style="padding:14px 12px;border-bottom:1px solid #EEEEEE;vertical-align:middle;font-size:12px;font-weight:700;color:#080808;width:50px;">
            ${it.quantity}
          </td>
          <td align="right" style="padding:14px 16px;border-bottom:1px solid #EEEEEE;vertical-align:middle;font-size:13px;font-weight:800;color:#080808;width:90px;">
            ${it.price || total}
          </td>
        </tr>
      `
      )
      .join('');
  } else if (fallbackHtml) {
    // If raw fallback string like "Item: 1x ADYORA Midnight Varsity Jacket (Size: L, Colour: Jet Black)"
    const cleanText = fallbackHtml.replace(/^Item:\s*/i, '').trim();
    itemRows = `
      <tr>
        <td style="padding:14px 16px;border-bottom:1px solid #EEEEEE;vertical-align:middle;">
          <table cellpadding="0" cellspacing="0" border="0" width="100%">
            <tr>
              <td width="64" style="vertical-align:top;padding-right:14px;">
                <div style="width:60px;height:60px;background-color:#F5F5F5;border:1px solid #E5E5E5;border-radius:3px;text-align:center;line-height:60px;font-size:9px;font-weight:800;color:#888888;letter-spacing:0.05em;">
                  ADYORA
                </div>
              </td>
              <td style="vertical-align:top;">
                <div style="font-size:13px;font-weight:800;color:#080808;text-transform:uppercase;letter-spacing:0.03em;margin-bottom:4px;">
                  ${cleanText}
                </div>
                <div style="font-size:11px;color:#888888;">
                  Contemporary Streetwear Edition
                </div>
              </td>
            </tr>
          </table>
        </td>
        <td align="center" style="padding:14px 12px;border-bottom:1px solid #EEEEEE;vertical-align:middle;font-size:12px;font-weight:700;color:#080808;width:50px;">
          1
        </td>
        <td align="right" style="padding:14px 16px;border-bottom:1px solid #EEEEEE;vertical-align:middle;font-size:13px;font-weight:800;color:#080808;width:90px;">
          ${total}
        </td>
      </tr>
    `;
  }

  if (!itemRows) return '';

  return `
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 20px 0;border:1px solid #EAEAEA;border-radius:4px;overflow:hidden;background-color:#FFFFFF;">
      <thead>
        <tr style="background-color:#080808;color:#FFFFFF;">
          <th align="left" style="padding:10px 16px;font-size:10px;font-weight:800;letter-spacing:0.15em;text-transform:uppercase;">ORDERED ITEMS</th>
          <th align="center" style="padding:10px 12px;font-size:10px;font-weight:800;letter-spacing:0.15em;text-transform:uppercase;width:50px;">QTY</th>
          <th align="right" style="padding:10px 16px;font-size:10px;font-weight:800;letter-spacing:0.15em;text-transform:uppercase;width:90px;">AMOUNT</th>
        </tr>
      </thead>
      <tbody>
        ${itemRows}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="3" style="background-color:#FAFAFA;padding:16px 20px;">
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:12px;color:#555555;">
              <tr>
                <td align="right" style="padding-bottom:5px;">Subtotal:</td>
                <td align="right" style="padding-bottom:5px;font-weight:700;color:#080808;width:100px;">${subtotal || total}</td>
              </tr>
              <tr>
                <td align="right" style="padding-bottom:6px;">Shipping / Delivery:</td>
                <td align="right" style="padding-bottom:6px;font-weight:700;color:#10B981;width:100px;">${shipping}</td>
              </tr>
              <tr>
                <td align="right" style="padding-top:8px;border-top:1px solid #E5E5E5;font-size:13px;font-weight:900;color:#080808;text-transform:uppercase;letter-spacing:0.05em;">Total Paid:</td>
                <td align="right" style="padding-top:8px;border-top:1px solid #E5E5E5;font-size:16px;font-weight:900;color:#080808;width:100px;">${total}</td>
              </tr>
            </table>
          </td>
        </tr>
      </tfoot>
    </table>
  `;
}

/**
 * Builds the responsive two-column customer delivery destination and order summary cards.
 */
function renderDeliveryAndSummaryCards(vars: {
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  orderNumber?: string;
  totalAmount?: string;
  orderDate?: string;
  paymentStatus?: string;
  shippingAddressSummary?: string;
  shippingAddress?: SendBrevoEmailParams['variables'] extends undefined
    ? never
    : NonNullable<SendBrevoEmailParams['variables']>['shippingAddress'];
}) {
  const name = vars.shippingAddress?.full_name || vars.customerName || 'Valued Customer';
  const phone = vars.shippingAddress?.phone || vars.customerPhone || 'Not provided';
  const addressLine = [
    vars.shippingAddress?.address_line1,
    vars.shippingAddress?.address_line2,
  ]
    .filter(Boolean)
    .join(', ');

  const locationLine = [
    vars.shippingAddress?.city,
    vars.shippingAddress?.state,
    vars.shippingAddress?.postal_code,
  ]
    .filter(Boolean)
    .join(', ');

  const fullAddressDisplay =
    addressLine || locationLine
      ? `${addressLine ? `${addressLine}<br/>` : ''}${locationLine}`
      : vars.shippingAddressSummary || 'Provided at checkout';

  const orderDate =
    vars.orderDate ||
    new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  return `
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;">
      <tr>
        <td style="padding-bottom:12px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <!-- Delivery Destination Card -->
              <td width="48%" style="vertical-align:top;background-color:#FAFAFA;border:1px solid #EAEAEA;border-radius:4px;padding:16px;">
                <div style="font-size:10px;font-weight:800;letter-spacing:0.18em;text-transform:uppercase;color:#888888;margin-bottom:8px;">
                  DELIVERY DESTINATION
                </div>
                <div style="font-size:13px;font-weight:800;color:#080808;margin-bottom:4px;">
                  ${name}
                </div>
                <div style="font-size:12px;color:#555555;line-height:1.5;margin-bottom:6px;">
                  ${fullAddressDisplay}
                </div>
                <div style="font-size:11px;color:#666666;">
                  <strong>Phone:</strong> ${phone}
                </div>
              </td>
              <td width="4%">&nbsp;</td>
              <!-- Order Details Card -->
              <td width="48%" style="vertical-align:top;background-color:#FAFAFA;border:1px solid #EAEAEA;border-radius:4px;padding:16px;">
                <div style="font-size:10px;font-weight:800;letter-spacing:0.18em;text-transform:uppercase;color:#888888;margin-bottom:8px;">
                  ORDER &amp; PAYMENT
                </div>
                <div style="font-size:12px;color:#555555;line-height:1.6;">
                  <strong>Order ID:</strong> #${vars.orderNumber || '-'}<br/>
                  <strong>Order Date:</strong> ${orderDate}<br/>
                  <strong>Payment Mode:</strong> Razorpay (Verified)<br/>
                  <strong>Status:</strong> <span style="background-color:#E6F4EA;color:#137333;padding:2px 7px;border-radius:3px;font-size:10px;font-weight:800;">PAID &amp; CONFIRMED</span><br/>
                  <strong>Total:</strong> <span style="font-size:14px;font-weight:900;color:#080808;">${vars.totalAmount || '-'}</span>
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  `;
}

/**
 * Renders high-fashion luxury streetwear email HTML conforming to Zara / Amazon standards.
 */
function renderAdyoraEmailTemplate(
  templateType: BrevoTemplateType,
  vars: NonNullable<SendBrevoEmailParams['variables']>
): { subject: string; htmlContent: string } {
  const name = vars.customerName || 'Valued Customer';
  const orderNo = vars.orderNumber || '';
  const total = vars.totalAmount || '';
  const subtotal = vars.subtotal || total;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.adyoraclothing.in';

  let subject = 'Notification from ADYORA';
  let badgeText = 'CONTEMPORARY STREETWEAR';
  let badgeBg = '#080808';
  let headline = 'WEAR YOUR IDENTITY.';
  let mainBodyHtml = '';
  let progressStep: 1 | 2 | 3 | 4 | null = null;
  let showCards = false;
  let ctaText = 'VISIT ADYORA';
  let ctaUrl = siteUrl;

  switch (templateType) {
    case 'welcome':
      subject = 'Welcome to ADYORA — Contemporary Streetwear';
      badgeText = '★ WELCOME TO THE CLUB';
      headline = 'WELCOME TO ADYORA.';
      mainBodyHtml = `
        <p style="margin:0 0 14px 0;font-size:14px;color:#333333;line-height:1.65;">Hi <strong>${name}</strong>,</p>
        <p style="margin:0 0 14px 0;font-size:14px;color:#333333;line-height:1.65;">
          Your ADYORA account is now officially active. You have entered the world of elevated contemporary streetwear — crafted with heavyweight fabrics, precision tailoring, and an unapologetic attitude.
        </p>
        <p style="margin:0 0 14px 0;font-size:14px;color:#333333;line-height:1.65;">
          Explore our exclusive drops, enjoy tracked priority shipping across India, and manage your wardrobe from your personal account dashboard.
        </p>
      `;
      ctaText = 'EXPLORE THE COLLECTION';
      ctaUrl = `${siteUrl}/shop`;
      break;

    case 'email_verification':
      subject = 'Verify your ADYORA email address';
      badgeText = '🔐 ACCOUNT VERIFICATION';
      headline = 'VERIFY YOUR EMAIL.';
      mainBodyHtml = `
        <p style="margin:0 0 14px 0;font-size:14px;color:#333333;line-height:1.65;">Hi <strong>${name}</strong>,</p>
        <p style="margin:0 0 14px 0;font-size:14px;color:#333333;line-height:1.65;">
          Please confirm your email address to complete your ADYORA registration and protect your account.
        </p>
      `;
      ctaText = 'CONFIRM EMAIL ADDRESS';
      ctaUrl = vars.actionUrl || `${siteUrl}/account`;
      break;

    case 'password_reset':
      subject = 'Reset your ADYORA account password';
      badgeText = '🔐 SECURITY ALERT';
      headline = 'PASSWORD RESET REQUEST.';
      mainBodyHtml = `
        <p style="margin:0 0 14px 0;font-size:14px;color:#333333;line-height:1.65;">Hi <strong>${name}</strong>,</p>
        <p style="margin:0 0 14px 0;font-size:14px;color:#333333;line-height:1.65;">
          We received a request to reset the password for your ADYORA account. If you made this request, please click the secure link below to set a new password.
        </p>
        <p style="margin:0 0 14px 0;font-size:12px;color:#777777;line-height:1.5;">
          If you did not request a password reset, you can safely ignore this email. Your account remains protected.
        </p>
      `;
      ctaText = 'RESET PASSWORD';
      ctaUrl = vars.actionUrl || `${siteUrl}/login`;
      break;

    case 'order_confirmation':
      subject = `Order Confirmed — #${orderNo} | ADYORA`;
      badgeText = '✓ ORDER CONFIRMED';
      headline = `ORDER #${orderNo} CONFIRMED.`;
      progressStep = 1;
      showCards = true;
      mainBodyHtml = `
        <p style="margin:0 0 12px 0;font-size:14px;color:#333333;line-height:1.65;">Hi <strong>${name}</strong>,</p>
        <p style="margin:0 0 16px 0;font-size:14px;color:#333333;line-height:1.65;">
          Thank you for choosing ADYORA. Your order <strong>#${orderNo}</strong> totaling <strong>${total}</strong> has been confirmed and is now queued for precision quality check and packing at our fulfillment hub.
        </p>
      `;
      ctaText = 'TRACK ORDER IN ACCOUNT';
      ctaUrl = `${siteUrl}/account`;
      break;

    case 'payment_confirmation':
      subject = `Payment Verified for Order #${orderNo} | ADYORA`;
      badgeText = '✓ PAYMENT VERIFIED';
      headline = 'PAYMENT RECEIVED.';
      progressStep = 1;
      showCards = true;
      mainBodyHtml = `
        <p style="margin:0 0 12px 0;font-size:14px;color:#333333;line-height:1.65;">Hi <strong>${name}</strong>,</p>
        <p style="margin:0 0 16px 0;font-size:14px;color:#333333;line-height:1.65;">
          Your payment of <strong>${total}</strong> for order <strong>#${orderNo}</strong> has been verified successfully via Razorpay. Your order is secured and being prepared for dispatch.
        </p>
      `;
      ctaText = 'VIEW ORDER STATUS';
      ctaUrl = `${siteUrl}/account`;
      break;

    case 'order_shipped':
      subject = `Your ADYORA Order #${orderNo} Has Shipped`;
      badgeText = '🚚 DISPATCHED &amp; IN TRANSIT';
      badgeBg = '#0066FF';
      headline = 'YOUR ORDER IS ON THE WAY.';
      progressStep = 3;
      showCards = true;
      mainBodyHtml = `
        <p style="margin:0 0 12px 0;font-size:14px;color:#333333;line-height:1.65;">Hi <strong>${name}</strong>,</p>
        <p style="margin:0 0 16px 0;font-size:14px;color:#333333;line-height:1.65;">
          Your ADYORA pieces for order <strong>#${orderNo}</strong> have cleared quality inspection and have been handed over to our courier partner for express delivery.
        </p>
        <div style="background-color:#FAFAFA;border:1px solid #EAEAEA;border-left:4px solid #0066FF;padding:16px 20px;border-radius:4px;margin:20px 0;">
          <div style="font-size:10px;font-weight:800;letter-spacing:0.18em;text-transform:uppercase;color:#888888;margin-bottom:6px;">
            SHIPMENT DETAILS
          </div>
          <div style="font-size:13px;color:#222222;line-height:1.6;">
            <strong>Courier Partner:</strong> ${vars.courierName || 'Express Parcel'}<br/>
            <strong>AWB / Tracking Number:</strong> <span style="font-family:monospace;font-size:14px;font-weight:800;color:#080808;background:#EEEEEE;padding:2px 8px;border-radius:3px;">${vars.trackingNumber || 'Available in Account'}</span><br/>
            <strong>Expected Delivery:</strong> Kerala 2–5 days | Other states 4–8 days
          </div>
        </div>
      `;
      ctaText = 'TRACK YOUR SHIPMENT';
      ctaUrl = `${siteUrl}/account`;
      break;

    case 'order_delivered':
      subject = `Order #${orderNo} Delivered | ADYORA`;
      badgeText = '★ SUCCESSFULLY DELIVERED';
      badgeBg = '#10B981';
      headline = 'DELIVERED.';
      progressStep = 4;
      showCards = true;
      mainBodyHtml = `
        <p style="margin:0 0 12px 0;font-size:14px;color:#333333;line-height:1.65;">Hi <strong>${name}</strong>,</p>
        <p style="margin:0 0 16px 0;font-size:14px;color:#333333;line-height:1.65;">
          Your ADYORA package for order <strong>#${orderNo}</strong> has been delivered. We hope your new fits elevate your everyday rotation.
        </p>
        <p style="margin:0 0 14px 0;font-size:13px;color:#555555;line-height:1.6;">
          If you have any questions or require support regarding your delivery, reach out to our team within 48 hours at <a href="mailto:adyoraclothing.in@gmail.com" style="color:#080808;font-weight:700;">adyoraclothing.in@gmail.com</a>.
        </p>
      `;
      ctaText = 'SHOP LATEST DROPS';
      ctaUrl = `${siteUrl}/shop`;
      break;

    case 'order_cancelled':
      subject = `Order #${orderNo} Cancelled | ADYORA`;
      badgeText = '✕ ORDER CANCELLED';
      badgeBg = '#EF4444';
      headline = `ORDER #${orderNo} CANCELLED.`;
      showCards = true;
      mainBodyHtml = `
        <p style="margin:0 0 12px 0;font-size:14px;color:#333333;line-height:1.65;">Hi <strong>${name}</strong>,</p>
        <p style="margin:0 0 16px 0;font-size:14px;color:#333333;line-height:1.65;">
          Your order <strong>#${orderNo}</strong> has been cancelled. If a payment was captured, an automatic refund will be credited to your original payment method within 5–7 business days.
        </p>
      `;
      ctaText = 'CONTACT SUPPORT';
      ctaUrl = `${siteUrl}/pages/contact-us`;
      break;

    case 'refund_confirmation':
      subject = `Refund Processed for Order #${orderNo} | ADYORA`;
      badgeText = '↺ REFUND PROCESSED';
      badgeBg = '#10B981';
      headline = 'REFUND COMPLETED.';
      showCards = true;
      mainBodyHtml = `
        <p style="margin:0 0 12px 0;font-size:14px;color:#333333;line-height:1.65;">Hi <strong>${name}</strong>,</p>
        <p style="margin:0 0 16px 0;font-size:14px;color:#333333;line-height:1.65;">
          A refund of <strong>${vars.refundAmount || total}</strong> for order <strong>#${orderNo}</strong> has been processed successfully. Please allow 5–7 business days for the funds to reflect on your bank/card statement.
        </p>
      `;
      ctaText = 'VIEW MY ACCOUNT';
      ctaUrl = `${siteUrl}/account`;
      break;

    case 'admin_new_order':
      subject = `🚨 New Order Received — #${orderNo} (${total}) | ADYORA Admin`;
      badgeText = '⚡ NEW ORDER ALERT';
      badgeBg = '#0066FF';
      headline = `NEW ORDER #${orderNo} RECEIVED.`;
      progressStep = 1;
      showCards = true;
      mainBodyHtml = `
        <p style="margin:0 0 12px 0;font-size:14px;color:#333333;line-height:1.65;">
          A new customer order has been placed and payment verified on the ADYORA online store.
        </p>
      `;
      ctaText = 'MANAGE ORDER IN ADMIN';
      ctaUrl = `${siteUrl}/admin/orders`;
      break;
  }

  const trackerHtml = progressStep ? renderOrderProgressTracker(progressStep) : '';
  const cardsHtml = showCards ? renderDeliveryAndSummaryCards(vars) : '';
  const itemsTableHtml = renderOrderItemsTable(
    vars.items,
    vars.itemsSummaryHtml,
    subtotal,
    total,
    vars.shippingAmount || 'FREE'
  );

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>${subject}</title>
    </head>
    <body style="margin:0;padding:0;background-color:#F2F2F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;color:#080808;">
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F2F2F2;padding:36px 16px;">
        <tr>
          <td align="center">
            <!-- Main Content Container -->
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:620px;background-color:#FFFFFF;border:1px solid #E5E5E5;box-shadow:0 4px 24px rgba(0,0,0,0.06);border-radius:4px;overflow:hidden;">
              
              <!-- 1. Luxury Black Header with Authentic Brand Logo -->
              <tr>
                <td style="background-color:#080808;padding:30px 24px 24px 24px;text-align:center;">
                  <a href="${siteUrl}" target="_blank" style="text-decoration:none;display:inline-block;">
                    <img
                      src="${OFFICIAL_ADYORA_LOGO_URL}"
                      alt="ADYORA"
                      width="150"
                      style="display:block;margin:0 auto;height:auto;max-height:46px;border:0;outline:none;text-decoration:none;"
                    />
                  </a>
                  <div style="font-size:10px;font-weight:700;letter-spacing:0.28em;color:#9E9E9E;text-transform:uppercase;margin-top:10px;">
                    CONTEMPORARY STREETWEAR
                  </div>
                </td>
              </tr>

              <!-- 2. Main Email Body -->
              <tr>
                <td style="padding:36px 32px 32px 32px;">
                  
                  <!-- Status Pill Badge -->
                  <div style="margin-bottom:18px;">
                    <span style="display:inline-block;background-color:${badgeBg};color:#FFFFFF;padding:6px 14px;border-radius:20px;font-size:10px;font-weight:800;letter-spacing:0.16em;text-transform:uppercase;">
                      ${badgeText}
                    </span>
                  </div>

                  <!-- Headline -->
                  <h1 style="margin:0 0 14px 0;font-size:22px;font-weight:900;letter-spacing:0.03em;color:#080808;text-transform:uppercase;line-height:1.2;">
                    ${headline}
                  </h1>

                  <!-- Introduction Copy -->
                  <div style="font-size:14px;line-height:1.65;color:#333333;">
                    ${mainBodyHtml}
                  </div>

                  <!-- 4-Step Visual Progress Tracker (Zara / Amazon style) -->
                  ${trackerHtml}

                  <!-- Two-Column Destination & Order Details Grid -->
                  ${cardsHtml}

                  <!-- Itemized Products Table -->
                  ${itemsTableHtml}

                  <!-- Primary Action CTA Button -->
                  <div style="margin:32px 0 24px 0;text-align:center;">
                    <a
                      href="${ctaUrl}"
                      target="_blank"
                      style="display:inline-block;background-color:#080808;color:#FFFFFF;padding:16px 38px;font-size:12px;font-weight:800;letter-spacing:0.18em;text-transform:uppercase;text-decoration:none;border-radius:2px;box-shadow:0 4px 14px rgba(0,0,0,0.18);"
                    >
                      ${ctaText} &rarr;
                    </a>
                  </div>

                  <!-- Reassurance / Trust Bar -->
                  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#080808;color:#FFFFFF;margin-top:32px;padding:18px 12px;border-radius:4px;text-align:center;">
                    <tr>
                      <td width="33%" style="padding:0 6px;vertical-align:top;">
                        <div style="font-size:14px;margin-bottom:3px;">🛡️</div>
                        <div style="font-size:9px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;">100% ORIGINAL</div>
                        <div style="font-size:9px;color:#999999;margin-top:2px;">Engineered Heavyweight</div>
                      </td>
                      <td width="33%" style="padding:0 6px;border-left:1px solid #222222;border-right:1px solid #222222;vertical-align:top;">
                        <div style="font-size:14px;margin-bottom:3px;">🚚</div>
                        <div style="font-size:9px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;">ALL-INDIA SHIPPING</div>
                        <div style="font-size:9px;color:#999999;margin-top:2px;">Kerala 2–5d • India 4–8d</div>
                      </td>
                      <td width="33%" style="padding:0 6px;vertical-align:top;">
                        <div style="font-size:14px;margin-bottom:3px;">💬</div>
                        <div style="font-size:9px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;">DIRECT SUPPORT</div>
                        <div style="font-size:9px;color:#999999;margin-top:2px;">WhatsApp &amp; Email Help</div>
                      </td>
                    </tr>
                  </table>

                </td>
              </tr>

              <!-- 3. High-End Streetwear Footer -->
              <tr>
                <td style="background-color:#080808;color:#FFFFFF;padding:36px 32px 30px 32px;border-top:1px solid #222222;text-align:center;">
                  <img
                    src="${OFFICIAL_ADYORA_LOGO_URL}"
                    alt="ADYORA"
                    width="110"
                    style="display:block;margin:0 auto 12px auto;height:auto;max-height:34px;border:0;outline:none;"
                  />
                  <div style="font-size:10px;font-weight:700;letter-spacing:0.25em;color:#888888;text-transform:uppercase;margin-bottom:18px;">
                    CONTEMPORARY STREETWEAR &bull; WEAR YOUR IDENTITY
                  </div>

                  <!-- Store & Support Contact Details -->
                  <div style="font-size:11px;color:#AAAAAA;line-height:1.7;margin-bottom:18px;">
                    <strong>Email:</strong> <a href="mailto:adyoraclothing.in@gmail.com" style="color:#FFFFFF;text-decoration:none;">adyoraclothing.in@gmail.com</a> &nbsp;|&nbsp;
                    <strong>Phone / WhatsApp:</strong> <a href="tel:+919037671877" style="color:#FFFFFF;text-decoration:none;">+91 9037671877</a>, <a href="tel:+919846416522" style="color:#FFFFFF;text-decoration:none;">+91 9846416522</a><br/>
                    <strong>Dispatch Hub:</strong> Kerala, India &nbsp;|&nbsp; <strong>Website:</strong> <a href="${siteUrl}" style="color:#0066FF;text-decoration:none;">adyoraclothing.in</a>
                  </div>

                  <!-- Quick Store Links -->
                  <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;margin-bottom:18px;">
                    <a href="${siteUrl}/shop" style="color:#CCCCCC;text-decoration:none;margin:0 8px;">SHOP</a> &bull;
                    <a href="${siteUrl}/account" style="color:#CCCCCC;text-decoration:none;margin:0 8px;">MY ACCOUNT</a> &bull;
                    <a href="${siteUrl}/pages/shipping-policy" style="color:#CCCCCC;text-decoration:none;margin:0 8px;">SHIPPING POLICY</a> &bull;
                    <a href="${siteUrl}/pages/return-policy" style="color:#CCCCCC;text-decoration:none;margin:0 8px;">RETURNS</a> &bull;
                    <a href="${siteUrl}/pages/contact-us" style="color:#CCCCCC;text-decoration:none;margin:0 8px;">CONTACT</a>
                  </div>

                  <!-- Shipping Policy Note -->
                  <div style="font-size:10px;color:#777777;line-height:1.6;margin-bottom:14px;max-width:480px;margin-left:auto;margin-right:auto;">
                    Orders are processed within 1–3 business days. Delivery: Kerala approx. 2–5 business days, other parts of India approx. 4–8 business days.
                  </div>

                  <!-- Legal & Copyright -->
                  <div style="border-top:1px solid #1A1A1A;padding-top:16px;font-size:10px;color:#555555;">
                    &copy; ${new Date().getFullYear()} ADYORA Clothing. All rights reserved.
                  </div>
                </td>
              </tr>

            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  return { subject, htmlContent };
}

/**
 * Sends a transactional email through Brevo REST API with automatic retry handling,
 * auto-populates full order items and customer data from Supabase if orderId is provided,
 * and persists the delivery log in `public.email_logs`.
 */
export async function sendTransactionalEmail(
  params: SendBrevoEmailParams
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL || 'adyoraclothing.in@gmail.com';
  const senderName = process.env.BREVO_SENDER_NAME || 'ADYORA';

  const vars = { ...(params.variables || {}) };

  // If orderId is provided, automatically enrich with full order details and order items from DB
  if (params.orderId) {
    try {
      const supabaseAdmin = createServiceRoleClient();
      const { data: dbOrder } = await supabaseAdmin
        .from('orders')
        .select('*, order_items(*)')
        .eq('id', params.orderId)
        .single();

      if (dbOrder) {
        vars.orderNumber = vars.orderNumber || dbOrder.order_number;
        vars.customerName = vars.customerName || dbOrder.customer_name;
        vars.customerEmail = vars.customerEmail || dbOrder.customer_email;
        vars.customerPhone = vars.customerPhone || dbOrder.customer_phone;
        vars.totalAmount =
          vars.totalAmount || `₹${Number(dbOrder.total_amount).toLocaleString('en-IN')}`;
        vars.subtotal =
          vars.subtotal ||
          `₹${Number(dbOrder.subtotal || dbOrder.total_amount).toLocaleString('en-IN')}`;
        vars.shippingAmount =
          vars.shippingAmount ||
          (dbOrder.shipping_amount
            ? `₹${Number(dbOrder.shipping_amount).toLocaleString('en-IN')}`
            : 'FREE');
        vars.paymentStatus = vars.paymentStatus || dbOrder.payment_status;
        vars.orderStatus = vars.orderStatus || dbOrder.order_status;
        vars.trackingNumber = vars.trackingNumber || dbOrder.tracking_number;
        vars.courierName = vars.courierName || dbOrder.courier_name;
        vars.orderDate =
          vars.orderDate ||
          new Date(dbOrder.created_at).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          });
        vars.shippingAddress = vars.shippingAddress || dbOrder.shipping_address;

        if (
          !vars.items &&
          Array.isArray(dbOrder.order_items) &&
          dbOrder.order_items.length > 0
        ) {
          vars.items = dbOrder.order_items.map((it: {
            product_name: string;
            size?: string;
            colour?: string;
            quantity: number;
            line_total?: number;
            unit_price?: number;
            image_url?: string;
          }) => ({
            name: it.product_name,
            size: it.size,
            colour: it.colour,
            quantity: it.quantity,
            price: `₹${Number(it.line_total || (it.unit_price || 0) * it.quantity).toLocaleString('en-IN')}`,
            imageUrl: it.image_url,
          }));
        }
      }
    } catch {
      // Fallback silently to passed variables
    }
  }

  const { subject, htmlContent } = renderAdyoraEmailTemplate(
    params.templateType,
    vars
  );

  let status: 'sent' | 'failed' = 'failed';
  let messageId = '';
  let lastError = '';
  let attempts = 0;

  if (!apiKey) {
    lastError = 'BREVO_API_KEY not configured; email logged in dry-run state.';
  } else {
    const maxAttempts = 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      attempts = attempt;
      try {
        const res = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            accept: 'application/json',
            'api-key': apiKey,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            sender: { name: senderName, email: senderEmail },
            to: [{ email: params.toEmail, name: params.toName || params.toEmail }],
            subject,
            htmlContent,
          }),
        });

        const data = await res.json();
        if (res.ok) {
          status = 'sent';
          messageId = data.messageId || '';
          lastError = '';
          break;
        } else {
          lastError = data?.message || `HTTP ${res.status}`;
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Network error';
      }
    }
  }

  // Record in Supabase email_logs table
  try {
    const supabaseAdmin = createServiceRoleClient();
    await supabaseAdmin.from('email_logs').insert({
      recipient_email: params.toEmail,
      template_type: params.templateType,
      subject,
      order_id: params.orderId || null,
      brevo_message_id: messageId,
      status,
      attempts: Math.max(attempts, 1),
      error_message: lastError,
    });
  } catch {
    // Do not throw if email_logs table is not yet migrated
  }

  return {
    success: status === 'sent',
    messageId,
    error: lastError || undefined,
  };
}
