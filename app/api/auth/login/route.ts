import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';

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

    // Pure Supabase Auth sign-in (fully supports password reset anytime)
    let { data, error: signInErr } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    // Fallback: retry once trimmed if user accidentally copied a leading/trailing space
    if (signInErr && password !== password.trim()) {
      cookiesToApply.length = 0;
      const trimmedRes = await supabase.auth.signInWithPassword({
        email,
        password: password.trim(),
      });
      data = trimmedRes.data;
      signInErr = trimmedRes.error;
    }

    if (signInErr || !data?.user) {
      const msg = signInErr?.message || 'Invalid login credentials';
      const friendly = msg.toLowerCase().includes('invalid login credentials')
        ? 'Invalid email or password. Passwords are case-sensitive — click the eye icon to verify what you entered.'
        : msg;

      return NextResponse.json({ error: friendly }, { status: 401 });
    }

    const { data: roleRow } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', data.user.id)
      .single();

    const isAdmin = roleRow?.role === 'admin';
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
