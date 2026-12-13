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

/**
 * Single canonical Razorpay Key ID accessor so server API auth and browser Checkout.js
 * NEVER use mismatched test/live keys.
 */
export function getRazorpayKeyId(): string {
  return (
    process.env.RAZORPAY_KEY_ID ||
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
    ''
  ).trim();
}

function getRazorpayKeySecret(): string {
  return (process.env.RAZORPAY_KEY_SECRET || '').trim();
}

function getRazorpayAuthHeader(): string {
  const keyId = getRazorpayKeyId();
  const keySecret = getRazorpayKeySecret();

  if (!keyId || !keySecret) {
    throw new Error(
      'Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured in environment variables.'
    );
  }

  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
}

async function parseRazorpayJson(response: Response): Promise<Record<string, unknown>> {
  const rawText = await response.text();
  if (!rawText) return {};
  try {
    return JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    throw new Error(
      `Razorpay gateway returned an unexpected response (HTTP ${response.status}). Please try again.`
    );
  }
}

function extractRazorpayError(data: Record<string, unknown>, fallback: string): string {
  const errObj = data?.error as { description?: string; reason?: string } | undefined;
  return errObj?.description || errObj?.reason || fallback;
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
  const amountInPaise = Math.round(Number(params.amountInRupees) * 100);

  if (!Number.isFinite(amountInPaise) || amountInPaise < 100) {
    throw new Error(
      'Payable order amount must be at least ₹1.00 to process via Razorpay.'
    );
  }

  // Razorpay strictly enforces a 40-character maximum on receipt
  const safeReceipt = String(params.receipt || `ADY-${Date.now()}`).slice(0, 40);

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountInPaise,
      currency: (params.currency || 'INR').toUpperCase(),
      receipt: safeReceipt,
      notes: params.notes || {},
    }),
    cache: 'no-store',
  });

  const data = await parseRazorpayJson(response);
  if (!response.ok) {
    throw new Error(
      extractRazorpayError(data, 'Failed to create Razorpay payment order.')
    );
  }

  return data as unknown as RazorpayOrderResponse;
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

  const data = await parseRazorpayJson(response);
  if (!response.ok) {
    throw new Error(
      extractRazorpayError(data, 'Failed to fetch Razorpay payment details.')
    );
  }

  return data as unknown as RazorpayPaymentEntity;
}

/**
 * Captures an authorized Razorpay payment so funds are settled immediately and never auto-refund after 5 days.
 * Safely returns the latest payment entity if already captured by Razorpay auto-capture.
 */
export async function ensureRazorpayPaymentCaptured(
  payment: RazorpayPaymentEntity
): Promise<RazorpayPaymentEntity> {
  if (payment.status === 'captured') {
    return payment;
  }

  if (payment.status !== 'authorized') {
    return payment;
  }

  try {
    const authHeader = getRazorpayAuthHeader();
    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(payment.id)}/capture`,
      {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Number(payment.amount),
          currency: (payment.currency || 'INR').toUpperCase(),
        }),
        cache: 'no-store',
      }
    );

    const data = await parseRazorpayJson(response);
    if (response.ok) {
      return data as unknown as RazorpayPaymentEntity;
    }

    // If Razorpay auto-capture beat us to it, re-fetch to confirm captured state
    const errMsg = extractRazorpayError(data, '').toLowerCase();
    if (errMsg.includes('already been captured')) {
      return await fetchRazorpayPayment(payment.id);
    }

    return payment;
  } catch {
    // Non-fatal: payment is still authorized; return original entity so valid payment isn't rejected
    return payment;
  }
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

  const data = await parseRazorpayJson(response);
  if (!response.ok) {
    throw new Error(
      extractRazorpayError(data, 'Failed to fetch Razorpay order payments.')
    );
  }

  const items = (data as { items?: unknown }).items;
  return Array.isArray(items) ? (items as RazorpayPaymentEntity[]) : [];
}

/**
 * Verifies the Razorpay checkout payment signature using HMAC-SHA256 and constant-time comparison.
 */
export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const keySecret = getRazorpayKeySecret();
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
  const sigBuf = Buffer.from(params.razorpaySignature.trim(), 'utf8');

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
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  if (!webhookSecret || !signatureHeader) return false;

  const expectedSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  const expBuf = Buffer.from(expectedSignature, 'utf8');
  const sigBuf = Buffer.from(signatureHeader.trim(), 'utf8');

  if (expBuf.length !== sigBuf.length) {
    return false;
  }

  try {
    return crypto.timingSafeEqual(expBuf, sigBuf);
  } catch {
    return false;
  }
}
