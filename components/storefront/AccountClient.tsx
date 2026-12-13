'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  User,
  Package,
  MapPin,
  Heart,
  LogOut,
  Plus,
  Trash2,
  FileText,
  Shield,
  AlertCircle,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { createClient } from '@/utils/supabase/client';
import { getOptimizedCloudinaryUrl } from '@/lib/cloudinary';
import { formatDateIst } from '@/lib/date-ist';
import {
  INDIAN_STATES,
  INDIAN_UNION_TERRITORIES,
  normalizeIndianPincode,
} from '@/lib/indian-states';
import type {
  CustomerAddress,
  Order,
  Product,
  Profile,
} from '@/types/database';
import { ProductCard } from './ProductCard';

interface AccountClientProps {
  profile: Profile;
  isAdmin: boolean;
  initialOrders: Order[];
  initialAddresses: CustomerAddress[];
  wishlistProducts: Product[];
  currencySymbol?: string;
}

export function AccountClient({
  profile,
  isAdmin,
  initialOrders,
  initialAddresses,
  wishlistProducts,
  currencySymbol = '₹',
}: AccountClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    'orders' | 'addresses' | 'wishlist' | 'profile'
  >('orders');

  const [fullName, setFullName] = useState(profile.full_name || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');

  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [refreshingOrders, setRefreshingOrders] = useState(false);

  const refreshOrders = useCallback(async () => {
    setRefreshingOrders(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false });
      if (data) {
        setOrders(data as Order[]);
      }
    } catch {
      // non-fatal
    } finally {
      setRefreshingOrders(false);
    }
  }, [profile.id]);

  // 1-to-1 Admin <-> Customer Live Sync: Supabase Realtime + tab-focus refresh
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`customer-orders-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `user_id=eq.${profile.id}`,
        },
        () => {
          refreshOrders();
        }
      )
      .subscribe();

    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        refreshOrders();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);

    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [profile.id, refreshOrders]);

  const [addresses, setAddresses] =
    useState<CustomerAddress[]>(initialAddresses);
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    full_name: profile.full_name || '',
    phone: profile.phone || '',
    address_line1: '',
    address_line2: '',
    city: '',
    state: '',
    postal_code: '',
    country: 'India',
    is_default: false,
  });

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg('');
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          phone: phone.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', profile.id);

      if (error) throw error;
      setProfileMsg('Profile updated successfully.');
    } catch {
      setProfileMsg('Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('addresses')
        .insert({
          user_id: profile.id,
          ...addrForm,
        })
        .select('*')
        .single();

      if (!error && data) {
        setAddresses([data as CustomerAddress, ...addresses]);
        setShowNewAddress(false);
        setAddrForm({
          label: 'Home',
          full_name: profile.full_name || '',
          phone: profile.phone || '',
          address_line1: '',
          address_line2: '',
          city: '',
          state: '',
          postal_code: '',
          country: 'India',
          is_default: false,
        });
      }
    } catch {
      // ignore
    }
  };

  const handleDeleteAddress = async (id: string) => {
    const supabase = createClient();
    await supabase.from('addresses').delete().eq('id', id);
    setAddresses(addresses.filter((a) => a.id !== id));
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 md:py-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E5E5] pb-6">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[0.25em] text-[#0066FF]">
            MY ACCOUNT
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-black uppercase tracking-tight text-[#080808]">
            Welcome, {profile.full_name || profile.email}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {isAdmin && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 bg-[#0066FF] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#080808] transition"
            >
              <Shield className="h-3.5 w-3.5" /> Admin Dashboard
            </Link>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 border border-[#E5E5E5] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#080808] hover:border-[#080808]"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-[#E5E5E5] pb-4">
        {[
          { key: 'orders' as const, label: 'Orders', icon: Package },
          { key: 'addresses' as const, label: 'Saved Addresses', icon: MapPin },
          { key: 'wishlist' as const, label: 'Wishlist', icon: Heart },
          { key: 'profile' as const, label: 'Profile Settings', icon: User },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider transition ${
                active
                  ? 'bg-[#080808] text-white'
                  : 'bg-[#F4F4F4] text-[#080808] hover:bg-neutral-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="mt-8">
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                Showing {orders.length} order{orders.length === 1 ? '' : 's'} (live status sync enabled)
              </p>
              <button
                type="button"
                onClick={refreshOrders}
                disabled={refreshingOrders}
                className="inline-flex items-center gap-1.5 border border-[#E5E5E5] bg-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-700 hover:border-[#080808] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${refreshingOrders ? 'animate-spin' : ''}`}
                />
                <span>{refreshingOrders ? 'Syncing...' : 'Refresh Status'}</span>
              </button>
            </div>

            {orders.length === 0 ? (
              <div className="border border-[#E5E5E5] bg-[#F4F4F4]/40 py-16 text-center">
                <Package className="mx-auto h-10 w-10 text-neutral-400" />
                <p className="mt-3 text-xs font-extrabold uppercase tracking-wider">
                  No orders placed yet
                </p>
                <Link
                  href="/shop"
                  className="mt-4 inline-block bg-[#080808] px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-white"
                >
                  Start Shopping
                </Link>
              </div>
            ) : (
              orders.map((order) => {
                const isPaid = order.payment_status === 'Paid';
                const isFailed = order.payment_status === 'Failed';
                const isPaymentPending = order.payment_status === 'Pending';
                const isRefunded =
                  order.payment_status === 'Refunded' ||
                  order.order_status === 'Refunded';
                const isCancelled = order.order_status === 'Cancelled';

                // Strictly NEVER show "Confirmed" on unpaid/pending/failed orders
                const honestOrderLabel = isFailed
                  ? 'Payment Failed'
                  : isPaymentPending
                  ? 'Payment Pending'
                  : order.order_status;

                const steps = ['Confirmed', 'Processing', 'Shipped', 'Delivered'];
                const activeStepIdx = isPaid && !isCancelled && !isRefunded
                  ? steps.indexOf(order.order_status)
                  : -1;

                return (
                  <div
                    key={order.id}
                    className="border border-[#E5E5E5] bg-white p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E5E5] pb-4">
                      <div>
                        <p className="text-xs font-extrabold uppercase tracking-wider text-[#080808]">
                          Order #{order.order_number}
                        </p>
                        <p className="text-[11px] text-neutral-500">
                          Placed on {formatDateIst(order.created_at)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                            isFailed || isCancelled
                              ? 'border-red-300 bg-red-50 text-red-700'
                              : isPaymentPending
                              ? 'border-amber-300 bg-amber-50 text-amber-800'
                              : isPaid
                              ? 'border-[#080808] bg-[#080808] text-white'
                              : 'border-[#E5E5E5] bg-[#F4F4F4] text-[#080808]'
                          }`}
                        >
                          Status: {honestOrderLabel}
                        </span>
                        <span
                          className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                            isPaid
                              ? 'bg-emerald-100 text-emerald-800'
                              : isFailed
                              ? 'bg-red-100 text-red-800'
                              : isRefunded
                              ? 'bg-neutral-200 text-neutral-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          Payment: {order.payment_status}
                        </span>
                        {isPaid && (
                          <Link
                            href={`/orders/${order.id}/invoice`}
                            target="_blank"
                            className="inline-flex items-center gap-1 border border-[#080808] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider hover:bg-[#080808] hover:text-white transition"
                          >
                            <FileText className="h-3 w-3" /> Invoice
                          </Link>
                        )}
                      </div>
                    </div>

                    {/* Honest Unpaid / Failed Notice — Never fake Confirmed or delivery dates */}
                    {isFailed && (
                      <div className="mt-3 flex items-center gap-2 border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                        <AlertCircle className="h-4 w-4 flex-shrink-0 text-red-600" />
                        <span>
                          <strong>Payment Failed:</strong> This order was not confirmed and will not be shipped. If money was deducted by UPI/bank, it auto-refunds within 3–5 business days or contact support.
                        </span>
                      </div>
                    )}

                    {isPaymentPending && (
                      <div className="mt-3 flex items-center gap-2 border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                        <Clock className="h-4 w-4 flex-shrink-0 text-amber-600" />
                        <span>
                          <strong>Payment Pending:</strong> Awaiting payment confirmation. Your order will be confirmed automatically once payment is verified.
                        </span>
                      </div>
                    )}

                    {/* 1-to-1 Fulfillment Stepper (Strictly shown only for verified PAID active orders) */}
                    {activeStepIdx >= 0 && (
                      <div className="mt-4 grid grid-cols-4 gap-1 text-center text-[10px] font-bold uppercase tracking-wider">
                        {steps.map((step, idx) => {
                          const done = idx <= activeStepIdx;
                          return (
                            <div
                              key={step}
                              className={`border py-1.5 ${
                                done
                                  ? 'border-[#080808] bg-[#080808] text-white'
                                  : 'border-[#E5E5E5] bg-[#F4F4F4]/60 text-neutral-400'
                              }`}
                            >
                              {step}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {isPaid && order.tracking_number && (
                      <div className="mt-3 bg-[#F4F4F4] px-3.5 py-2 text-xs">
                        <strong>Courier:</strong> {order.courier_name || 'Express'}{' '}
                        | <strong>Tracking ID:</strong> {order.tracking_number}
                      </div>
                    )}

                    <div className="mt-4 divide-y divide-[#E5E5E5]">
                      {(order.order_items || []).map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {item.image_url ? (
                              <img
                                src={getOptimizedCloudinaryUrl(item.image_url, {
                                  width: 400,
                                })}
                                alt={item.product_name}
                                className="h-12 w-10 flex-shrink-0 object-cover border border-[#E5E5E5] bg-[#F4F4F4]"
                              />
                            ) : (
                              <div className="flex h-12 w-10 flex-shrink-0 items-center justify-center border border-[#E5E5E5] bg-[#F4F4F4] text-[8px] font-bold text-neutral-400">
                                ADY
                              </div>
                            )}
                            <div className="min-w-0">
                              <span className="font-bold uppercase block truncate">
                                {item.product_name}
                              </span>
                              <span className="text-[11px] text-neutral-500">
                                Qty: {item.quantity}
                                {item.size ? ` • Size: ${item.size}` : ''}
                                {item.colour ? ` • Colour: ${item.colour}` : ''}
                              </span>
                            </div>
                          </div>
                          <span className="font-bold flex-shrink-0">
                            {currencySymbol}
                            {Number(item.line_total).toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Transparent Price Breakdown: Subtotal = items only, Shipping separate */}
                    <div className="mt-4 space-y-1 border-t border-[#E5E5E5] pt-3 text-xs">
                      <div className="flex justify-between text-neutral-600">
                        <span>Items Subtotal</span>
                        <span>
                          {currencySymbol}
                          {Number(order.subtotal || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      {Number(order.discount_amount || 0) > 0 && (
                        <div className="flex justify-between text-emerald-700">
                          <span>
                            Discount {order.coupon_code ? `(${order.coupon_code})` : ''}
                          </span>
                          <span>
                            -{currencySymbol}
                            {Number(order.discount_amount).toLocaleString('en-IN')}
                          </span>
                        </div>
                      )}
                      {Number(order.tax_amount || 0) > 0 && (
                        <div className="flex justify-between text-neutral-600">
                          <span>Tax</span>
                          <span>
                            {currencySymbol}
                            {Number(order.tax_amount).toLocaleString('en-IN')}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between text-neutral-600">
                        <span>Delivery Fee</span>
                        <span>
                          {Number(order.shipping_amount || 0) === 0
                            ? 'FREE'
                            : `${currencySymbol}${Number(order.shipping_amount).toLocaleString('en-IN')}`}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-[#E5E5E5] pt-2 text-xs font-black text-[#080808]">
                        <span>{isPaid ? 'Total Paid' : 'Order Total'}</span>
                        <span>
                          {currencySymbol}
                          {Number(order.total_amount).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'addresses' && (
          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-wider">
                Saved Shipping Addresses
              </h2>
              <button
                type="button"
                onClick={() => setShowNewAddress(!showNewAddress)}
                className="inline-flex items-center gap-1.5 bg-[#080808] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add Address
              </button>
            </div>

            {showNewAddress && (
              <form
                onSubmit={handleAddAddress}
                className="mb-6 border border-[#E5E5E5] bg-[#F4F4F4]/40 p-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
              >
                <input
                  type="text"
                  required
                  placeholder="Full Name *"
                  value={addrForm.full_name}
                  onChange={(e) =>
                    setAddrForm({ ...addrForm, full_name: e.target.value })
                  }
                  className="border border-[#E5E5E5] bg-white px-3 py-2 text-xs"
                />
                <input
                  type="tel"
                  required
                  placeholder="Phone Number *"
                  value={addrForm.phone}
                  onChange={(e) =>
                    setAddrForm({ ...addrForm, phone: e.target.value })
                  }
                  className="border border-[#E5E5E5] bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="Address Line 1 *"
                  value={addrForm.address_line1}
                  onChange={(e) =>
                    setAddrForm({ ...addrForm, address_line1: e.target.value })
                  }
                  className="sm:col-span-2 border border-[#E5E5E5] bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Address Line 2 (Landmark, Area - Optional)"
                  value={addrForm.address_line2}
                  onChange={(e) =>
                    setAddrForm({ ...addrForm, address_line2: e.target.value })
                  }
                  className="sm:col-span-2 border border-[#E5E5E5] bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="City *"
                  value={addrForm.city}
                  onChange={(e) =>
                    setAddrForm({ ...addrForm, city: e.target.value })
                  }
                  className="border border-[#E5E5E5] bg-white px-3 py-2 text-xs"
                />
                <select
                  required
                  value={addrForm.state}
                  onChange={(e) =>
                    setAddrForm({ ...addrForm, state: e.target.value })
                  }
                  className={`border border-[#E5E5E5] bg-white px-3 py-2 text-xs ${
                    !addrForm.state ? 'text-neutral-400' : 'text-[#080808]'
                  }`}
                >
                  <option value="" disabled>
                    Select State / Union Territory *
                  </option>
                  <optgroup label="States (28)">
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st} className="text-[#080808]">
                        {st}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Union Territories (8)">
                    {INDIAN_UNION_TERRITORIES.map((ut) => (
                      <option key={ut} value={ut} className="text-[#080808]">
                        {ut}
                      </option>
                    ))}
                  </optgroup>
                </select>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  placeholder="6-Digit PIN Code *"
                  value={addrForm.postal_code}
                  onChange={(e) =>
                    setAddrForm({
                      ...addrForm,
                      postal_code: normalizeIndianPincode(e.target.value),
                    })
                  }
                  className="border border-[#E5E5E5] bg-white px-3 py-2 text-xs"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="bg-[#080808] px-5 py-2 text-xs font-bold uppercase tracking-wider text-white"
                  >
                    Save Address
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="flex flex-col justify-between border border-[#E5E5E5] p-4 text-xs"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold uppercase">
                        {addr.full_name}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteAddress(addr.id)}
                        className="text-neutral-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1 text-neutral-600">{addr.phone}</p>
                    <p className="mt-2 text-neutral-700">
                      {addr.address_line1}
                      {addr.address_line2 ? `, ${addr.address_line2}` : ''}
                    </p>
                    <p className="text-neutral-700">
                      {addr.city}, {addr.state} - {addr.postal_code}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'wishlist' && (
          <div>
            {wishlistProducts.length === 0 ? (
              <div className="border border-[#E5E5E5] bg-[#F4F4F4]/40 py-16 text-center">
                <Heart className="mx-auto h-10 w-10 text-neutral-400" />
                <p className="mt-3 text-xs font-extrabold uppercase tracking-wider">
                  Your wishlist is empty
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {wishlistProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    currencySymbol={currencySymbol}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'profile' && (
          <form
            onSubmit={handleSaveProfile}
            className="max-w-md space-y-4 border border-[#E5E5E5] p-6"
          >
            <h2 className="text-sm font-black uppercase tracking-wider">
              Profile Details
            </h2>
            {profileMsg && (
              <p className="text-xs font-bold text-[#0066FF]">{profileMsg}</p>
            )}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                Email Address
              </label>
              <input
                type="email"
                disabled
                value={profile.email}
                className="mt-1 w-full border border-[#E5E5E5] bg-[#F4F4F4] px-3 py-2 text-xs text-neutral-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                Full Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full border border-[#E5E5E5] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full border border-[#E5E5E5] px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="bg-[#080808] px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-white"
            >
              {savingProfile ? 'Saving...' : 'Update Profile'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

