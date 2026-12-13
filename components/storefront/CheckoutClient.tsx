'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Script from 'next/script';
import Link from 'next/link';
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Tag,
  RefreshCw,
  ChevronDown,
  X,
  Truck,
  Check,
  MapPin,
} from 'lucide-react';
import { useStore } from './StoreContext';
import { createClient } from '@/utils/supabase/client';
import {
  INDIAN_STATES,
  INDIAN_UNION_TERRITORIES,
  getEstimatedDeliveryByState,
  isValidEmail,
  isValidIndianPincode,
  isValidIndianPhone,
  isValidIndianState,
  normalizeIndianPhone,
  normalizeIndianPincode,
  normalizeIndianState,
} from '@/lib/indian-states';
import type { CustomerAddress, WebsiteSettings } from '@/types/database';

declare global {
  interface Window {
    Razorpay: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, callback: (response: unknown) => void) => void;
    };
  }
}

interface ShippingFormState {
  full_name: string;
  email: string;
  phone: string;
  address_line1: string;
  address_line2: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
}

type FieldErrorMap = Partial<Record<keyof ShippingFormState, string>>;

const PENDING_ORDER_STORAGE_KEY = 'adyora_pending_checkout_order';

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(false);
    if (window.Razorpay) return resolve(true);

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existingScript) {
      if (window.Razorpay) return resolve(true);
      const timeout = window.setTimeout(() => resolve(Boolean(window.Razorpay)), 8000);
      existingScript.addEventListener(
        'load',
        () => {
          window.clearTimeout(timeout);
          resolve(Boolean(window.Razorpay));
        },
        { once: true }
      );
      existingScript.addEventListener(
        'error',
        () => {
          window.clearTimeout(timeout);
          resolve(false);
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    const timeout = window.setTimeout(() => resolve(Boolean(window.Razorpay)), 10000);
    script.onload = () => {
      window.clearTimeout(timeout);
      resolve(Boolean(window.Razorpay));
    };
    script.onerror = () => {
      window.clearTimeout(timeout);
      resolve(false);
    };
    document.body.appendChild(script);
  });
}

export function CheckoutClient({ settings }: { settings: WebsiteSettings }) {
  const { cart, cartSubtotal, clearCart } = useStore();
  const currencySymbol = settings.currency_symbol || '₹';

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [saveAddressForFuture, setSaveAddressForFuture] = useState(true);

  const [form, setForm] = useState<ShippingFormState>({
    full_name: '',
    email: '',
    phone: '',
    address_line1: '',
    address_line2: '',
    city: '',
    state: '',
    postal_code: '',
    country: 'India',
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap>({});

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
  } | null>(null);
  const [couponError, setCouponError] = useState('');
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [pendingRetryOrderId, setPendingRetryOrderId] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<{
    orderId: string;
    orderNumber: string;
  } | null>(null);

  // Refs to prevent handler vs ondismiss vs focus race conditions
  const paymentHandledRef = useRef(false);
  const recoveryInFlightRef = useRef(false);
  const prevCartSigRef = useRef<string | null>(null);

  // If cart items/quantities change while on checkout (e.g. via CartDrawer), reset stale coupon & retry order
  const cartSignature = cart
    .map((item) => `${item.key}:${item.quantity}:${item.price}`)
    .join('|');

  useEffect(() => {
    if (prevCartSigRef.current === null) {
      prevCartSigRef.current = cartSignature;
      return;
    }
    if (prevCartSigRef.current !== cartSignature) {
      prevCartSigRef.current = cartSignature;
      setPendingRetryOrderId(null);
      setAppliedCoupon(null);
      setCouponError('');
    }
  }, [cartSignature]);

  // Pre-fill user details & saved addresses if authenticated
  useEffect(() => {
    const loadUser = async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;
        setCurrentUserId(user.id);

        const [{ data: profile }, { data: addresses }] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', user.id).single(),
          supabase
            .from('addresses')
            .select('*')
            .eq('user_id', user.id)
            .order('is_default', { ascending: false }),
        ]);

        if (addresses && addresses.length > 0) {
          const typedAddresses = addresses as CustomerAddress[];
          setSavedAddresses(typedAddresses);
          const def = typedAddresses[0];
          setSelectedAddressId(def.id);
          setSaveAddressForFuture(false);
          setForm({
            full_name: def.full_name || profile?.full_name || '',
            email: user.email || profile?.email || '',
            phone: normalizeIndianPhone(def.phone || profile?.phone || '') || def.phone || profile?.phone || '',
            address_line1: def.address_line1 || '',
            address_line2: def.address_line2 || '',
            city: def.city || '',
            state: normalizeIndianState(def.state) || '',
            postal_code: normalizeIndianPincode(def.postal_code || ''),
            country: 'India',
          });
        } else if (profile) {
          setForm((prev) => ({
            ...prev,
            full_name: profile.full_name || '',
            email: user.email || profile.email || '',
            phone: normalizeIndianPhone(profile.phone || '') || profile.phone || '',
          }));
        } else if (user.email) {
          setForm((prev) => ({ ...prev, email: user.email || '' }));
        }
      } catch {
        // ignore
      }
    };
    loadUser();
  }, []);

  const finalizeOrderSuccess = useCallback(
    (orderId: string, orderNumber: string) => {
      paymentHandledRef.current = true;
      try {
        sessionStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
      } catch {
        // ignore
      }
      clearCart();
      setPendingRetryOrderId(null);
      setErrorMessage('');
      setCompletedOrder({ orderId, orderNumber });
      setProcessing(false);
      setCheckingStatus(false);
    },
    [clearCart]
  );

  const checkPendingOrderRecovery = useCallback(
    async (orderId: string, markFailedIfUnpaid = false): Promise<boolean> => {
      if (!orderId || recoveryInFlightRef.current) return false;
      recoveryInFlightRef.current = true;
      try {
        const res = await fetch('/api/checkout/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId, markFailedIfUnpaid }),
        });
        const data = await res.json();
        if (res.ok && data.paid) {
          finalizeOrderSuccess(data.orderId || orderId, data.orderNumber || '');
          return true;
        }
        return false;
      } catch {
        return false;
      } finally {
        recoveryInFlightRef.current = false;
      }
    },
    [finalizeOrderSuccess]
  );

  // Layer 2 UPI Dropout Recovery: check pending payment on mount (mobile tab reload) + return/focus from GPay/PhonePe
  useEffect(() => {
    let activeOrderId = pendingRetryOrderId;
    if (!activeOrderId) {
      try {
        activeOrderId = sessionStorage.getItem(PENDING_ORDER_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    if (!activeOrderId || completedOrder) return;

    // Immediately verify once on mount in case mobile browser reloaded tab after UPI app switch
    if (!paymentHandledRef.current) {
      checkPendingOrderRecovery(activeOrderId, false);
    }

    const handleReturnCheck = () => {
      if (
        document.visibilityState === 'visible' &&
        activeOrderId &&
        !paymentHandledRef.current
      ) {
        checkPendingOrderRecovery(activeOrderId, false);
      }
    };

    window.addEventListener('focus', handleReturnCheck);
    document.addEventListener('visibilitychange', handleReturnCheck);
    return () => {
      window.removeEventListener('focus', handleReturnCheck);
      document.removeEventListener('visibilitychange', handleReturnCheck);
    };
  }, [pendingRetryOrderId, completedOrder, checkPendingOrderRecovery]);

  const updateField = <K extends keyof ShippingFormState>(
    field: K,
    value: ShippingFormState[K]
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (field !== 'email') {
      setSelectedAddressId(null);
    }
    // Clear stale retry order if user modifies shipping details
    if (pendingRetryOrderId) {
      setPendingRetryOrderId(null);
    }
  };

  const handleSelectSavedAddress = (addr: CustomerAddress) => {
    setSelectedAddressId(addr.id);
    setSaveAddressForFuture(false);
    setForm((prev) => ({
      ...prev,
      full_name: addr.full_name || prev.full_name,
      phone: normalizeIndianPhone(addr.phone) || addr.phone || prev.phone,
      address_line1: addr.address_line1 || '',
      address_line2: addr.address_line2 || '',
      city: addr.city || '',
      state: normalizeIndianState(addr.state) || '',
      postal_code: normalizeIndianPincode(addr.postal_code || ''),
      country: 'India',
    }));
    setFieldErrors({});
    if (pendingRetryOrderId) {
      setPendingRetryOrderId(null);
    }
  };

  const validateForm = (): boolean => {
    const errors: FieldErrorMap = {};

    if (form.full_name.trim().length < 2) {
      errors.full_name = 'Please enter your full name (at least 2 characters).';
    }
    if (!isValidEmail(form.email)) {
      errors.email = 'Please enter a valid email address.';
    }
    if (!isValidIndianPhone(form.phone)) {
      errors.phone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (form.address_line1.trim().length < 4) {
      errors.address_line1 = 'Enter your house/flat no., building, and street.';
    }
    if (form.city.trim().length < 2) {
      errors.city = 'Please enter your city or town.';
    }
    if (!isValidIndianState(form.state)) {
      errors.state = 'Please select your State or Union Territory.';
    }
    if (!isValidIndianPincode(form.postal_code)) {
      errors.postal_code = 'Enter a valid 6-digit Indian PIN code.';
    }

    setFieldErrors(errors);

    const firstErrorKey = Object.keys(errors)[0] as keyof ShippingFormState | undefined;
    if (firstErrorKey) {
      setErrorMessage('Please fix the highlighted shipping fields before proceeding.');
      const el = document.getElementById(`checkout-${firstErrorKey}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
      return false;
    }

    return true;
  };

  const discountAmount = appliedCoupon?.discountAmount || 0;
  const taxableBase = Math.max(0, cartSubtotal - discountAmount);
  const taxAmount =
    Math.round(
      ((taxableBase * Number(settings.tax_percentage || 0)) / 100) * 100
    ) / 100;
  const freeShippingLimit = Number(settings.free_shipping_threshold ?? 1999);
  const shippingAmount =
    freeShippingLimit <= 0 || taxableBase >= freeShippingLimit
      ? 0
      : Number(settings.shipping_flat_rate ?? 0);
  const grandTotal =
    Math.round((taxableBase + taxAmount + shippingAmount) * 100) / 100;

  const handleApplyCoupon = async () => {
    setCouponError('');
    if (!couponInput.trim()) return;
    setValidatingCoupon(true);
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: couponInput.trim(),
          subtotal: cartSubtotal,
          customerEmail: form.email.trim(),
          userId: currentUserId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCouponError(data.error || 'Coupon invalid');
        setAppliedCoupon(null);
      } else {
        setAppliedCoupon({
          code: data.code,
          discountAmount: Number(data.discountAmount),
        });
        if (pendingRetryOrderId) {
          setPendingRetryOrderId(null);
        }
      }
    } catch {
      setCouponError('Could not validate coupon.');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponError('');
    if (pendingRetryOrderId) {
      setPendingRetryOrderId(null);
    }
  };

  const persistNewAddressIfChecked = async (normalizedAddress: {
    full_name: string;
    phone: string;
    address_line1: string;
    address_line2: string;
    city: string;
    state: string;
    postal_code: string;
  }) => {
    if (!currentUserId || !saveAddressForFuture || selectedAddressId) return;
    try {
      const supabase = createClient();
      const alreadyExists = savedAddresses.some(
        (a) =>
          a.address_line1.trim().toLowerCase() ===
            normalizedAddress.address_line1.toLowerCase() &&
          a.postal_code.trim() === normalizedAddress.postal_code
      );
      if (alreadyExists) return;

      const { data } = await supabase
        .from('addresses')
        .insert({
          user_id: currentUserId,
          label: savedAddresses.length === 0 ? 'Home' : 'Shipping',
          ...normalizedAddress,
          country: 'India',
          is_default: savedAddresses.length === 0,
        })
        .select('*')
        .single();

      if (data) {
        setSavedAddresses((prev) => [data as CustomerAddress, ...prev]);
        setSelectedAddressId((data as CustomerAddress).id);
      }
    } catch {
      // Non-blocking: never fail checkout if address save fails
    }
  };

  const launchRazorpayCheckout = async (retryId?: string) => {
    if (processing) return;

    if (!retryId && !validateForm()) {
      return;
    }

    setErrorMessage('');
    setProcessing(true);
    paymentHandledRef.current = false;

    const cleanPhone = normalizeIndianPhone(form.phone) || form.phone.trim();
    const cleanState = normalizeIndianState(form.state) || form.state.trim();
    const cleanPincode = normalizeIndianPincode(form.postal_code);

    const normalizedShippingPayload = {
      full_name: form.full_name.trim(),
      email: form.email.trim().toLowerCase(),
      phone: cleanPhone,
      address_line1: form.address_line1.trim(),
      address_line2: form.address_line2.trim(),
      city: form.city.trim(),
      state: cleanState,
      postal_code: cleanPincode,
      country: 'India',
    };

    try {
      // Save address in background for logged-in customer if opted in
      if (!retryId) {
        persistNewAddressIfChecked({
          full_name: normalizedShippingPayload.full_name,
          phone: normalizedShippingPayload.phone,
          address_line1: normalizedShippingPayload.address_line1,
          address_line2: normalizedShippingPayload.address_line2,
          city: normalizedShippingPayload.city,
          state: normalizedShippingPayload.state,
          postal_code: normalizedShippingPayload.postal_code,
        });
      }

      const res = await fetch('/api/checkout/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          retryOrderId: retryId || undefined,
          items: cart.map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            size: item.size,
            colour: item.colour,
            imageUrl: item.imageUrl,
            quantity: item.quantity,
          })),
          shippingAddress: normalizedShippingPayload,
          couponCode: appliedCoupon?.code || '',
        }),
      });

      const orderData = await res.json();
      if (!res.ok) {
        throw new Error(orderData.error || 'Could not initialize payment order.');
      }

      // If retry check detected this order was ALREADY paid via UPI/webhook, confirm immediately
      if (orderData.alreadyPaid) {
        finalizeOrderSuccess(orderData.orderId, orderData.orderNumber);
        return;
      }

      if (!orderData.keyId || !orderData.razorpayOrderId) {
        throw new Error(
          'Payment gateway returned an incomplete configuration. Please try again.'
        );
      }

      try {
        sessionStorage.setItem(PENDING_ORDER_STORAGE_KEY, orderData.orderId);
      } catch {
        // ignore
      }
      setPendingRetryOrderId(orderData.orderId);

      if (!window.Razorpay) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          throw new Error(
            'Razorpay payment gateway script did not load. Please disable any ad-blocker or check your internet connection and try again.'
          );
        }
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amountInPaise,
        currency: orderData.currency || 'INR',
        name: settings.site_name || 'ADYORA',
        description: `Order #${orderData.orderNumber}`,
        order_id: orderData.razorpayOrderId,
        prefill: {
          name: normalizedShippingPayload.full_name,
          email: normalizedShippingPayload.email,
          contact: cleanPhone.length === 10 ? `+91${cleanPhone}` : cleanPhone,
        },
        notes: {
          order_number: orderData.orderNumber,
          city: normalizedShippingPayload.city,
          state: normalizedShippingPayload.state,
        },
        retry: {
          enabled: true,
          max_count: 3,
        },
        theme: {
          color: '#080808',
        },
        handler: async (response: Record<string, string>) => {
          paymentHandledRef.current = true;
          try {
            const verifyRes = await fetch('/api/checkout/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderId: orderData.orderId,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.verified) {
              // Double-check via status recovery before showing an error
              const recovered = await checkPendingOrderRecovery(orderData.orderId, false);
              if (recovered) return;

              paymentHandledRef.current = false;
              setPendingRetryOrderId(orderData.orderId);
              setErrorMessage(
                verifyData.error ||
                  'Payment verification could not be completed. Click "Check Status" or "Retry Payment" safely below.'
              );
              setProcessing(false);
              return;
            }

            finalizeOrderSuccess(
              verifyData.orderId || orderData.orderId,
              verifyData.orderNumber || orderData.orderNumber
            );
          } catch {
            // Network drop after UPI/card capture: try Layer 2 direct status recovery first
            const recovered = await checkPendingOrderRecovery(orderData.orderId, false);
            if (!recovered) {
              paymentHandledRef.current = false;
              setPendingRetryOrderId(orderData.orderId);
              setErrorMessage(
                'Network interruption during payment verification. Your order was saved — click "Check Status" or check My Account before retrying.'
              );
              setProcessing(false);
            }
          }
        },
        modal: {
          confirm_close: true,
          ondismiss: async () => {
            if (paymentHandledRef.current) return;
            // Layer 2 UPI Dropout Recovery: check if payment actually succeeded before showing unpaid notice
            const recovered = await checkPendingOrderRecovery(orderData.orderId, false);
            if (!recovered && !paymentHandledRef.current) {
              setPendingRetryOrderId(orderData.orderId);
              setErrorMessage(
                `Payment was not completed for Order #${orderData.orderNumber} (Status: Payment Pending). Click "Retry Payment" below to complete your order.`
              );
              setProcessing(false);
            }
          },
        },
      });

      rzp.on('payment.failed', async (failEvent: unknown) => {
        if (paymentHandledRef.current) return;
        const failErr = (
          failEvent as { error?: { description?: string; reason?: string } }
        )?.error;
        const reasonText = failErr?.description || failErr?.reason || '';

        const recovered = await checkPendingOrderRecovery(orderData.orderId, true);
        if (!recovered && !paymentHandledRef.current) {
          setPendingRetryOrderId(orderData.orderId);
          setErrorMessage(
            `Payment Failed for Order #${orderData.orderNumber}${
              reasonText ? ` (${reasonText})` : ''
            }. Your order is NOT confirmed — you can retry payment safely below.`
          );
          setProcessing(false);
        }
      });

      rzp.open();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to start checkout.'
      );
      setProcessing(false);
    }
  };

  const handleManualStatusCheck = async () => {
    if (!pendingRetryOrderId || checkingStatus) return;
    setCheckingStatus(true);
    const recovered = await checkPendingOrderRecovery(pendingRetryOrderId, false);
    if (!recovered) {
      setErrorMessage(
        'No completed payment found yet for this order. If you already paid via UPI, wait a few seconds and click "Check Status" again, or click "Retry Payment".'
      );
      setCheckingStatus(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    launchRazorpayCheckout(pendingRetryOrderId || undefined);
  };

  if (completedOrder) {
    return (
      <div className="mx-auto max-w-xl py-20 px-4 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
        <p className="mt-4 text-xs font-extrabold uppercase tracking-[0.2em] text-[#0066FF]">
          PAYMENT VERIFIED
        </p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-black uppercase tracking-tight text-[#080808]">
          Order #{completedOrder.orderNumber} Confirmed
        </h1>
        <p className="mt-3 text-xs leading-relaxed text-neutral-600">
          Thank you for shopping with {settings.site_name || 'ADYORA'}.
          {form.email ? (
            <>
              {' '}
              A confirmation email has been sent to <strong>{form.email}</strong>.
            </>
          ) : (
            ' A confirmation email has been sent to your registered email address.'
          )}
        </p>
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/account"
            className="w-full sm:w-auto bg-[#080808] px-8 py-3.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#0066FF] transition"
          >
            View Order in My Account
          </Link>
          <Link
            href="/shop"
            className="w-full sm:w-auto border border-[#080808] px-8 py-3.5 text-xs font-extrabold uppercase tracking-wider text-[#080808] hover:bg-[#F4F4F4] transition"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  if (cart.length === 0 && !pendingRetryOrderId) {
    return (
      <div className="mx-auto max-w-xl py-20 px-4 text-center">
        <h1 className="text-2xl font-black uppercase tracking-tight text-[#080808]">
          Your Bag Is Empty
        </h1>
        <Link
          href="/shop"
          className="mt-6 inline-block bg-[#080808] px-8 py-3.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#0066FF] transition"
        >
          Return to Shop
        </Link>
      </div>
    );
  }

  const inputClass = (field: keyof ShippingFormState) =>
    `mt-1.5 w-full border px-3.5 py-2.5 text-xs bg-white text-[#080808] transition focus:outline-none ${
      fieldErrors[field]
        ? 'border-red-500 focus:border-red-600 bg-red-50/30'
        : 'border-[#E5E5E5] focus:border-[#080808]'
    }`;

  return (
    <>
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="afterInteractive"
      />
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 md:py-12">
        <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-[#080808]">
          Secure Checkout
        </h1>

        {errorMessage && (
          <div
            role="alert"
            className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-red-300 bg-red-50 p-4 text-xs text-red-800"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
            {pendingRetryOrderId && (
              <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  disabled={checkingStatus || processing}
                  onClick={handleManualStatusCheck}
                  className="inline-flex items-center gap-1.5 border border-[#080808] bg-white px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-[#080808] hover:bg-neutral-100 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {checkingStatus ? 'Checking...' : 'Check Status'}
                </button>
                <button
                  type="button"
                  disabled={processing || checkingStatus}
                  onClick={() => launchRazorpayCheckout(pendingRetryOrderId)}
                  className="inline-flex items-center gap-1.5 bg-[#080808] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white hover:bg-[#0066FF] disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Retry Payment
                </button>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleFormSubmit} noValidate>
          <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Left: Shipping Details (7 cols) */}
            <div className="lg:col-span-7 space-y-6">
              {savedAddresses.length > 0 && (
                <div className="border border-[#E5E5E5] p-5">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[#080808]" />
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#080808]">
                      Saved Addresses
                    </p>
                  </div>
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {savedAddresses.map((addr) => {
                      const isSelected = selectedAddressId === addr.id;
                      return (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => handleSelectSavedAddress(addr)}
                          className={`relative border p-3.5 text-left text-xs transition ${
                            isSelected
                              ? 'border-[#080808] bg-[#F4F4F4]/70 ring-1 ring-[#080808]'
                              : 'border-[#E5E5E5] hover:border-[#080808]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold uppercase text-[#080808]">
                              {addr.full_name}
                            </p>
                            {isSelected && (
                              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#080808] text-white">
                                <Check className="h-2.5 w-2.5" />
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-neutral-600 truncate">
                            {addr.address_line1}
                          </p>
                          <p className="text-[11px] text-neutral-500 truncate">
                            {addr.city}, {normalizeIndianState(addr.state) || addr.state} -{' '}
                            {addr.postal_code}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="border border-[#E5E5E5] p-6">
                <h2 className="text-sm font-black uppercase tracking-wider text-[#080808]">
                  Shipping Information
                </h2>
                <p className="mt-1 text-[11px] text-neutral-500">
                  Enter your accurate Indian delivery address for fast dispatch & courier tracking.
                </p>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {/* Full Name */}
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="checkout-full_name"
                      className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600"
                    >
                      Full Name *
                    </label>
                    <input
                      id="checkout-full_name"
                      type="text"
                      required
                      autoComplete="name"
                      placeholder="e.g. Rahul Menon"
                      value={form.full_name}
                      onChange={(e) => updateField('full_name', e.target.value)}
                      className={inputClass('full_name')}
                    />
                    {fieldErrors.full_name && (
                      <p className="mt-1 text-[11px] text-red-600">
                        {fieldErrors.full_name}
                      </p>
                    )}
                  </div>

                  {/* Email */}
                  <div>
                    <label
                      htmlFor="checkout-email"
                      className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600"
                    >
                      Email Address *
                    </label>
                    <input
                      id="checkout-email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={form.email}
                      onChange={(e) => updateField('email', e.target.value)}
                      className={inputClass('email')}
                    />
                    {fieldErrors.email && (
                      <p className="mt-1 text-[11px] text-red-600">
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>

                  {/* Phone Number with +91 prefix */}
                  <div>
                    <label
                      htmlFor="checkout-phone"
                      className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600"
                    >
                      Mobile Number *
                    </label>
                    <div className="mt-1.5 flex">
                      <span className="inline-flex items-center border border-r-0 border-[#E5E5E5] bg-[#F4F4F4] px-3 text-xs font-bold text-neutral-600">
                        +91
                      </span>
                      <input
                        id="checkout-phone"
                        type="tel"
                        inputMode="numeric"
                        required
                        autoComplete="tel-national"
                        maxLength={14}
                        placeholder="10-digit mobile number"
                        value={form.phone}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const cleaned = raw.replace(/[^\d+\s-]/g, '');
                          updateField('phone', cleaned);
                        }}
                        className={`w-full border px-3.5 py-2.5 text-xs bg-white text-[#080808] transition focus:outline-none ${
                          fieldErrors.phone
                            ? 'border-red-500 focus:border-red-600 bg-red-50/30'
                            : 'border-[#E5E5E5] focus:border-[#080808]'
                        }`}
                      />
                    </div>
                    {fieldErrors.phone && (
                      <p className="mt-1 text-[11px] text-red-600">
                        {fieldErrors.phone}
                      </p>
                    )}
                  </div>

                  {/* Address Line 1 */}
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="checkout-address_line1"
                      className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600"
                    >
                      Address Line 1 *
                    </label>
                    <input
                      id="checkout-address_line1"
                      type="text"
                      required
                      autoComplete="address-line1"
                      placeholder="House / Flat No., Building Name, Street"
                      value={form.address_line1}
                      onChange={(e) => updateField('address_line1', e.target.value)}
                      className={inputClass('address_line1')}
                    />
                    {fieldErrors.address_line1 && (
                      <p className="mt-1 text-[11px] text-red-600">
                        {fieldErrors.address_line1}
                      </p>
                    )}
                  </div>

                  {/* Address Line 2 */}
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="checkout-address_line2"
                      className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600"
                    >
                      Address Line 2 (Optional)
                    </label>
                    <input
                      id="checkout-address_line2"
                      type="text"
                      autoComplete="address-line2"
                      placeholder="Landmark, Area, Locality"
                      value={form.address_line2}
                      onChange={(e) => updateField('address_line2', e.target.value)}
                      className={inputClass('address_line2')}
                    />
                  </div>

                  {/* City */}
                  <div>
                    <label
                      htmlFor="checkout-city"
                      className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600"
                    >
                      City / Town *
                    </label>
                    <input
                      id="checkout-city"
                      type="text"
                      required
                      autoComplete="address-level2"
                      placeholder="e.g. Kochi, Thrissur, Bengaluru"
                      value={form.city}
                      onChange={(e) => updateField('city', e.target.value)}
                      className={inputClass('city')}
                    />
                    {fieldErrors.city && (
                      <p className="mt-1 text-[11px] text-red-600">
                        {fieldErrors.city}
                      </p>
                    )}
                  </div>

                  {/* Proper Indian State / Union Territory Dropdown */}
                  <div>
                    <label
                      htmlFor="checkout-state"
                      className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600"
                    >
                      State / Union Territory *
                    </label>
                    <div className="relative mt-1.5">
                      <select
                        id="checkout-state"
                        required
                        autoComplete="address-level1"
                        value={form.state}
                        onChange={(e) => updateField('state', e.target.value)}
                        className={`w-full appearance-none border px-3.5 py-2.5 pr-9 text-xs bg-white transition focus:outline-none ${
                          !form.state ? 'text-neutral-400' : 'text-[#080808]'
                        } ${
                          fieldErrors.state
                            ? 'border-red-500 focus:border-red-600 bg-red-50/30'
                            : 'border-[#E5E5E5] focus:border-[#080808]'
                        }`}
                      >
                        <option value="" disabled>
                          Select State / Union Territory
                        </option>
                        <optgroup label="States (28)">
                          {INDIAN_STATES.map((stateName) => (
                            <option
                              key={stateName}
                              value={stateName}
                              className="text-[#080808]"
                            >
                              {stateName}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Union Territories (8)">
                          {INDIAN_UNION_TERRITORIES.map((utName) => (
                            <option
                              key={utName}
                              value={utName}
                              className="text-[#080808]"
                            >
                              {utName}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                    </div>
                    {fieldErrors.state ? (
                      <p className="mt-1 text-[11px] text-red-600">
                        {fieldErrors.state}
                      </p>
                    ) : (
                      form.state && (
                        <p className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-neutral-500">
                          <Truck className="h-3 w-3 text-[#0066FF]" />
                          <span>{getEstimatedDeliveryByState(form.state)}</span>
                        </p>
                      )
                    )}
                  </div>

                  {/* PIN Code */}
                  <div>
                    <label
                      htmlFor="checkout-postal_code"
                      className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600"
                    >
                      PIN Code *
                    </label>
                    <input
                      id="checkout-postal_code"
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      autoComplete="postal-code"
                      placeholder="6-digit PIN code"
                      value={form.postal_code}
                      onChange={(e) =>
                        updateField(
                          'postal_code',
                          normalizeIndianPincode(e.target.value)
                        )
                      }
                      className={inputClass('postal_code')}
                    />
                    {fieldErrors.postal_code && (
                      <p className="mt-1 text-[11px] text-red-600">
                        {fieldErrors.postal_code}
                      </p>
                    )}
                  </div>

                  {/* Country (India) */}
                  <div>
                    <label
                      htmlFor="checkout-country"
                      className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600"
                    >
                      Country / Region
                    </label>
                    <input
                      id="checkout-country"
                      type="text"
                      readOnly
                      value="India"
                      className="mt-1.5 w-full border border-[#E5E5E5] bg-[#F4F4F4]/70 px-3.5 py-2.5 text-xs font-semibold text-neutral-700 cursor-not-allowed focus:outline-none"
                    />
                    <p className="mt-1 text-[10px] text-neutral-500">
                      Pan-India tracked courier delivery
                    </p>
                  </div>
                </div>

                {/* Save Address Option for Logged-In Users */}
                {currentUserId && !selectedAddressId && (
                  <label className="mt-5 flex items-center gap-2.5 text-xs text-neutral-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={saveAddressForFuture}
                      onChange={(e) => setSaveAddressForFuture(e.target.checked)}
                      className="h-4 w-4 accent-[#080808]"
                    />
                    <span>Save this shipping address to My Account for faster checkout</span>
                  </label>
                )}
              </div>
            </div>

            {/* Right: Order Summary & Payment (5 cols) */}
            <div className="lg:col-span-5">
              <div className="border border-[#E5E5E5] bg-[#F4F4F4]/50 p-6 lg:sticky lg:top-24">
                <h2 className="text-sm font-black uppercase tracking-wider text-[#080808]">
                  Order Summary ({cart.reduce((sum, i) => sum + i.quantity, 0)} items)
                </h2>

                <ul className="mt-4 divide-y divide-[#E5E5E5] max-h-64 overflow-y-auto">
                  {cart.map((item) => (
                    <li
                      key={item.key}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold uppercase text-[#080808] truncate">
                          {item.name} &times; {item.quantity}
                        </p>
                        <p className="text-[11px] text-neutral-500">
                          {item.size} {item.colour && `/ ${item.colour}`}
                        </p>
                      </div>
                      <span className="font-bold flex-shrink-0">
                        {currencySymbol}
                        {(item.price * item.quantity).toLocaleString('en-IN')}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Coupon Input */}
                <div className="mt-5 border-t border-[#E5E5E5] pt-4">
                  <label
                    htmlFor="checkout-coupon"
                    className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600"
                  >
                    Promo / Coupon Code
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      id="checkout-coupon"
                      type="text"
                      value={couponInput}
                      onChange={(e) =>
                        setCouponInput(e.target.value.toUpperCase())
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyCoupon();
                        }
                      }}
                      placeholder="ENTER CODE"
                      className="flex-1 border border-[#E5E5E5] bg-white px-3 py-2 text-xs uppercase focus:border-[#080808] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={validatingCoupon || !couponInput.trim()}
                      onClick={handleApplyCoupon}
                      className="bg-[#080808] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white hover:bg-[#0066FF] disabled:opacity-50"
                    >
                      {validatingCoupon ? '...' : 'Apply'}
                    </button>
                  </div>
                  {couponError && (
                    <p className="mt-1.5 text-[11px] text-red-600">{couponError}</p>
                  )}
                  {appliedCoupon && (
                    <div className="mt-2 flex items-center justify-between gap-2 border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-800">
                      <span className="flex items-center gap-1.5">
                        <Tag className="h-3 w-3" />
                        {appliedCoupon.code} applied (-{currencySymbol}
                        {appliedCoupon.discountAmount.toLocaleString('en-IN')})
                      </span>
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        className="text-emerald-700 hover:text-red-600"
                        aria-label="Remove coupon"
                        title="Remove coupon"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Totals */}
                <div className="mt-5 space-y-2.5 border-t border-[#E5E5E5] pt-4 text-xs">
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Subtotal</span>
                    <span className="font-bold">
                      {currencySymbol}
                      {cartSubtotal.toLocaleString('en-IN')}
                    </span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Coupon Discount</span>
                      <span className="font-bold">
                        -{currencySymbol}
                        {discountAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Tax</span>
                    <span className="font-bold">
                      {currencySymbol}
                      {taxAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Shipping</span>
                    <span className="font-bold">
                      {shippingAmount === 0
                        ? 'FREE'
                        : `${currencySymbol}${shippingAmount.toLocaleString('en-IN')}`}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#E5E5E5] pt-3 text-base font-black text-[#080808]">
                    <span>Total Payable</span>
                    <span>
                      {currencySymbol}
                      {grandTotal.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={processing}
                  className="mt-6 flex w-full items-center justify-center gap-2 bg-[#080808] py-4 text-xs font-extrabold uppercase tracking-[0.14em] text-white transition hover:bg-[#0066FF] disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {processing
                      ? 'Verifying & Initializing...'
                      : `Pay ${currencySymbol}${grandTotal.toLocaleString('en-IN')} via Razorpay`}
                  </span>
                </button>

                <p className="mt-3 text-center text-[10px] text-neutral-500">
                  100% Encrypted Server-Verified Razorpay Checkout (UPI, Cards, NetBanking)
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>
    </>
  );
}
