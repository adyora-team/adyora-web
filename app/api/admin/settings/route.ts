import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { createServiceRoleClient } from '@/utils/supabase/admin';

export async function GET() {
  try {
    const supabaseAdmin = createServiceRoleClient();
    const { data, error } = await supabaseAdmin
      .from('website_settings')
      .select('*')
      .eq('singleton_key', 'default')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ settings: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch settings' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid settings payload' }, { status: 400 });
    }

    const { id: _unusedId, singleton_key: _unusedKey, ...payload } = body;
    void _unusedId;
    void _unusedKey;

    // Ensure shipping and tax numbers are sanitized
    if (payload.shipping_flat_rate !== undefined) {
      payload.shipping_flat_rate = Math.max(0, Number(payload.shipping_flat_rate) || 0);
    }
    if (payload.free_shipping_threshold !== undefined) {
      payload.free_shipping_threshold = Math.max(0, Number(payload.free_shipping_threshold) || 0);
    }
    if (payload.tax_percentage !== undefined) {
      payload.tax_percentage = Math.max(0, Number(payload.tax_percentage) || 0);
    }

    const supabaseAdmin = createServiceRoleClient();
    const { data, error } = await supabaseAdmin
      .from('website_settings')
      .upsert(
        {
          ...payload,
          singleton_key: 'default',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'singleton_key' }
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Revalidate storefront cache tags & root layout
    try {
      revalidateTag('settings');
      revalidatePath('/', 'layout');
      revalidatePath('/cart');
      revalidatePath('/checkout');
    } catch {
      // In dev or static environment, ignore revalidate errors
    }

    return NextResponse.json({
      success: true,
      message: 'Website settings saved and revalidated successfully.',
      settings: data,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save settings' },
      { status: 500 }
    );
  }
}
