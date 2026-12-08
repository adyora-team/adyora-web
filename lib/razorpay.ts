import crypto from 'crypto';

export interface RazorpayOrderResponse {
  id: string;
  entity: string;
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string;
  status: string;
  created_at: number;
}

export interface RazorpayPaymentEntity {
  id: string;
  entity: string;
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed' | string;
  order_id: string;
  method?: string;
  captured?: boolean;
  email?: string;
  contact?: string;
  error_code?: string | null;
  error_description?: string | null;
  acquirer_data?: Record<string, string | null>;
  created_at?: number;
}

function getRazorpayAuthHeader(): string {
  const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error(
      'Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured in environment variables.'
    );
  }

  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
}

/**
 * Creates a Razorpay order server-side via the official Razorpay Orders API.
 * Amount is passed in rupees and converted to paise (integer * 100).
 */
export async function createRazorpayOrder(params: {
  amountInRupees: number;
  currency?: string;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResponse> {
  const authHeader = getRazorpayAuthHeader();
  const amountInPaise = Math.round(params.amountInRupees * 100);

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountInPaise,
      currency: params.currency || 'INR',
      receipt: params.receipt,
      notes: params.notes || {},
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data?.error?.description || 'Failed to create Razorpay payment order.'
    );
  }

  return data as RazorpayOrderResponse;
}

/**
 * Fetches a single Razorpay payment directly from Razorpay API for server-side paise & status verification.
 */
export async function fetchRazorpayPayment(
  paymentId: string
): Promise<RazorpayPaymentEntity> {
  const authHeader = getRazorpayAuthHeader();
  const response = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      method: 'GET',
      headers: { Authorization: authHeader },
      cache: 'no-store',
    }
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data?.error?.description || 'Failed to fetch Razorpay payment details.'
    );
  }

  return data as RazorpayPaymentEntity;
}

/**
 * Fetches all payment attempts for a Razorpay Order ID (used for Layer 2 checkout return recovery & Layer 3 Admin Sync).
 */
export async function fetchRazorpayOrderPayments(
  razorpayOrderId: string
): Promise<RazorpayPaymentEntity[]> {
  const authHeader = getRazorpayAuthHeader();
  const response = await fetch(
    `https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpayOrderId)}/payments`,
    {
      method: 'GET',
      headers: { Authorization: authHeader },
      cache: 'no-store',
    }
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data?.error?.description || 'Failed to fetch Razorpay order payments.'
    );
  }

  return Array.isArray(data?.items) ? (data.items as RazorpayPaymentEntity[]) : [];
}

/**
 * Verifies the Razorpay checkout payment signature using HMAC-SHA256 and constant-time comparison.
 */
export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (
    !keySecret ||
    !params.razorpayOrderId ||
    !params.razorpayPaymentId ||
    !params.razorpaySignature
  ) {
    return false;
  }

  const payload = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
  const expectedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(payload)
    .digest('hex');

  const expBuf = Buffer.from(expectedSignature, 'utf8');
  const sigBuf = Buffer.from(params.razorpaySignature, 'utf8');

  if (expBuf.length !== sigBuf.length) {
    return false;
  }

  try {
    return crypto.timingSafeEqual(expBuf, sigBuf);
  } catch {
    return false;
  }
}

/**
 * Verifies incoming Razorpay webhook payloads using RAZORPAY_WEBHOOK_SECRET.
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret || !signatureHeader) return false;

  const expectedSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  const expBuf = Buffer.from(expectedSignature, 'utf8');
  const sigBuf = Buffer.from(signatureHeader, 'utf8');

  if (expBuf.length !== sigBuf.length) {
    return false;
  }

  try {
    return crypto.timingSafeEqual(expBuf, sigBuf);
  } catch {
    return false;
  }
}
