import type { MetadataRoute } from 'next';
import { createClient } from '@supabase/supabase-js';

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://www.adyoraclothing.in'
).replace(/\/$/, '');

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}/`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${SITE_URL}/shop`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
  ];

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return staticRoutes;
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const [{ data: products }, { data: categories }, { data: pages }] =
      await Promise.all([
        supabase
          .from('products')
          .select('slug, updated_at')
          .eq('is_published', true),
        supabase
          .from('categories')
          .select('slug, updated_at')
          .eq('is_visible', true),
        supabase
          .from('pages')
          .select('slug, updated_at')
          .eq('is_published', true),
      ]);

    const categoryRoutes: MetadataRoute.Sitemap = (categories || []).map(
      (cat) => ({
        url: `${SITE_URL}/categories/${cat.slug}`,
        lastModified: cat.updated_at ? new Date(cat.updated_at) : now,
        changeFrequency: 'weekly',
        priority: 0.8,
      })
    );

    const productRoutes: MetadataRoute.Sitemap = (products || []).map(
      (prod) => ({
        url: `${SITE_URL}/products/${prod.slug}`,
        lastModified: prod.updated_at ? new Date(prod.updated_at) : now,
        changeFrequency: 'weekly',
        priority: 0.8,
      })
    );

    const pageRoutes: MetadataRoute.Sitemap = (pages || []).map((p) => ({
      url: `${SITE_URL}/pages/${p.slug}`,
      lastModified: p.updated_at ? new Date(p.updated_at) : now,
      changeFrequency: 'monthly',
      priority: 0.5,
    }));

    return [...staticRoutes, ...categoryRoutes, ...productRoutes, ...pageRoutes];
  } catch {
    return staticRoutes;
  }
}
