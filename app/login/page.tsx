'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import { OFFICIAL_ADYORA_LOGO_URL } from '@/lib/cloudinary';

function LoginForm() {
  const searchParams = useSearchParams();
  const rawNext = searchParams.get('next') || '/account';
  const nextUrl = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/account';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          next: nextUrl,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(
          data.error ||
            'Invalid email or password. Passwords are case-sensitive — click the eye icon to verify what you entered.'
        );
        setLoading(false);
        return;
      }

      window.location.assign(data.redirectTo || nextUrl);
    } catch {
      setError('Authentication error occurred. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080808] flex flex-col justify-center px-4 py-12 text-white">
      <div className="mx-auto w-full max-w-md border border-white/15 bg-[#111215] p-8 shadow-2xl">
        <div className="text-center">
          <Link href="/" className="inline-block">
            <img
              src={OFFICIAL_ADYORA_LOGO_URL}
              alt="ADYORA"
              className="mx-auto h-10 w-auto object-contain"
            />
          </Link>
          <h1 className="mt-4 text-xl font-black uppercase tracking-wider">
            Sign In to Your Account
          </h1>
          <p className="mt-1 text-xs text-neutral-400">
            Access your orders, saved addresses, and wishlist.
          </p>
        </div>

        {error && (
          <div className="mt-5 flex items-start gap-2.5 border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300 leading-relaxed">
            <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-[11px] font-bold uppercase tracking-wider text-neutral-300"
            >
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full border border-white/20 bg-black/50 px-3.5 py-2.5 text-xs text-white placeholder:text-neutral-500 focus:border-[#0066FF] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block text-[11px] font-bold uppercase tracking-wider text-neutral-300"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-[11px] text-[#0066FF] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative mt-1.5">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-white/20 bg-black/50 py-2.5 pl-3.5 pr-11 text-xs text-white placeholder:text-neutral-500 focus:border-[#0066FF] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-neutral-400 transition-colors hover:text-white focus:outline-none"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-white py-3.5 text-xs font-extrabold uppercase tracking-[0.14em] text-[#080808] transition hover:bg-[#0066FF] hover:text-white disabled:opacity-50"
          >
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 border-t border-white/10 pt-5 text-center text-xs text-neutral-400">
          Don&apos;t have an account?{' '}
          <Link
            href="/register"
            className="font-bold uppercase tracking-wider text-white hover:text-[#0066FF]"
          >
            Create Account
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#080808]" />}>
      <LoginForm />
    </Suspense>
  );
}
