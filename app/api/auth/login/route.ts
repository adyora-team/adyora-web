import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createServiceRoleClient } from '@/utils/supabase/admin';

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawEmail = typeof body.email === 'string' ? body.email : '';
    const rawPassword = typeof body.password === 'string' ? body.password : '';
    const rawNext = typeof body.next === 'string' ? body.next : '/account';
    const safeNext =
      rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/account';

    const email = rawEmail.trim().toLowerCase();
    const password = rawPassword;

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Please enter both email address and password.' },
        { status: 400 }
      );
    }

    const cookiesToApply: Array<{
      name: string;
      value: string;
      options: CookieOptions;
    }> = [];

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        cookies: {
          getAll() {
            return req.cookies.getAll();
          },
          setAll(
            cookiesToSet: Array<{
              name: string;
              value: string;
              options: CookieOptions;
            }>
          ) {
            cookiesToApply.push(...cookiesToSet);
          },
        },
      }
    );

    // 1. Standard Supabase sign-in attempt
    let { data, error: signInErr } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    // Retry once with trimmed password if user accidentally pasted leading/trailing spaces
    if (signInErr && password !== password.trim()) {
      const trimmedRes = await supabase.auth.signInWithPassword({
        email,
        password: password.trim(),
      });
      data = trimmedRes.data;
      signInErr = trimmedRes.error;
    }

    // 2. Server-side ENV admin credential sync fallback (ADMIN_EMAIL / ADMIN_PASSWORD)
    const envAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const envAdminPassword = process.env.ADMIN_PASSWORD || '';
    const matchesEnvAdmin =
      Boolean(envAdminEmail && envAdminPassword) &&
      email === envAdminEmail &&
      (safeEqual(password, envAdminPassword) ||
        safeEqual(password.trim(), envAdminPassword));

    if (signInErr && matchesEnvAdmin) {
      try {
        const supabaseAdmin = createServiceRoleClient();

        // Look up existing user via profiles first, then fallback to auth.admin.listUsers
        let adminUserId: string | null = null;
        const { data: profileRow } = await supabaseAdmin
          .from('profiles')
          .select('id')
          .ilike('email', envAdminEmail)
          .maybeSingle();

        if (profileRow?.id) {
          adminUserId = profileRow.id;
        } else {
          const { data: listData } = await supabaseAdmin.auth.admin.listUsers({
            page: 1,
            perPage: 1000,
          });
          const existing = (listData?.users || []).find(
            (u) => (u.email || '').toLowerCase() === envAdminEmail
          );
          adminUserId = existing?.id || null;
        }

        if (adminUserId) {
          await supabaseAdmin.auth.admin.updateUserById(adminUserId, {
            password: envAdminPassword,
            email_confirm: true,
          });
        } else {
          const { data: created } = await supabaseAdmin.auth.admin.createUser({
            email: envAdminEmail,
            password: envAdminPassword,
            email_confirm: true,
            user_metadata: { full_name: 'ADYORA Admin' },
          });
          adminUserId = created.user?.id || null;
        }

        if (adminUserId) {
          await supabaseAdmin.from('user_roles').upsert(
            { user_id: adminUserId, role: 'admin' },
            { onConflict: 'user_id' }
          );
        }

        // Now perform real Supabase sign-in so SSR session cookies are issued
        cookiesToApply.length = 0;
        const syncedRes = await supabase.auth.signInWithPassword({
          email: envAdminEmail,
          password: envAdminPassword,
        });
        data = syncedRes.data;
        signInErr = syncedRes.error;
      } catch (syncErr) {
        console.error('Admin env credential sync failed:', syncErr);
      }
    }

    if (signInErr || !data?.user) {
      const msg = signInErr?.message || 'Invalid login credentials';
      const friendly = msg.toLowerCase().includes('invalid login credentials')
        ? 'Invalid email or password. Passwords are case-sensitive — click the eye icon to verify what you entered.'
        : msg;

      return NextResponse.json({ error: friendly }, { status: 401 });
    }

    // 3. Determine role & redirect target (ensure ENV admin always retains admin role)
    let isAdmin = false;
    if (matchesEnvAdmin) {
      isAdmin = true;
      try {
        const supabaseAdmin = createServiceRoleClient();
        await supabaseAdmin.from('user_roles').upsert(
          { user_id: data.user.id, role: 'admin' },
          { onConflict: 'user_id' }
        );
      } catch {
        // non-fatal
      }
    } else {
      const { data: roleRow } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', data.user.id)
        .single();
      isAdmin = roleRow?.role === 'admin';
    }

    const redirectTo = isAdmin && safeNext === '/account' ? '/admin' : safeNext;

    const response = NextResponse.json({
      success: true,
      isAdmin,
      redirectTo,
    });

    for (const { name, value, options } of cookiesToApply) {
      response.cookies.set(name, value, options);
    }

    return response;
  } catch {
    return NextResponse.json(
      { error: 'Authentication error occurred. Please try again.' },
      { status: 500 }
    );
  }
}
