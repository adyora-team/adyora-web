import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StorefrontShell } from '@/components/storefront/StorefrontShell';
import { ProductDetailClient } from '@/components/storefront/ProductDetailClient';
import { ProductGridSection } from '@/components/storefront/ProductGridSection';
import {
  getProductBySlug,
  getPublishedProducts,
  getWebsiteSettings,
} from '@/lib/cms';
import { getOgOptimizedCloudinaryUrl } from '@/lib/cloudinary';
import { extractPdpConfig } from '@/lib/pdp-config';
import {
  getCleanColours,
  getSortedProductImages,
  resolveImageIndexForColor,
  slugifyColor,
} from '@/lib/product-variants';

export const revalidate = 300;

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://adyoraclothing.in'
).replace(/\/$/, '');

interface ColorProductPageProps {
  params: Promise<{ slug: string; color: string }>;
}

/**
 * Color-specific share URL (`/products/[slug]/[color]`) so WhatsApp & Instagram
 * OG previews ALWAYS show the exact selected color's photo and title without cache mix-ups.
 */
export async function generateMetadata({
  params,
}: ColorProductPageProps): Promise<Metadata> {
  const { slug, color } = await params;
  const product = await getProductBySlug(slug);
  if (!product) {
    return { title: 'Product Not Found' };
  }

  const cleanColours = getCleanColours(product);
  const decodedColor = decodeURIComponent(color);
  const matchedColour = cleanColours.find(
    (c) =>
      slugifyColor(c.name) === slugifyColor(decodedColor) ||
      c.name.toLowerCase() === decodedColor.toLowerCase()
  );

  const colorLabel = matchedColour?.name || decodedColor.replace(/-/g, ' ');
  const sortedImages = getSortedProductImages(product);
  const imgIdx = resolveImageIndexForColor(product, colorLabel);
  const colorImage = sortedImages[imgIdx] || sortedImages[0];
  const ogImageUrl = colorImage?.image_url
    ? getOgOptimizedCloudinaryUrl(colorImage.image_url)
    : undefined;

  const { cleanDescription } = extractPdpConfig(product.description);
  const title = `${product.name} — ${colorLabel}`;
  const description =
    product.seo_description ||
    cleanDescription?.slice(0, 160) ||
    `Shop ${product.name} in ${colorLabel} at ADYORA Clothing.`;

  return {
    title,
    description,
    alternates: {
      canonical: `/products/${product.slug}/${encodeURIComponent(slugifyColor(colorLabel))}`,
    },
    openGraph: {
      type: 'website',
      url: `${SITE_URL}/products/${product.slug}/${encodeURIComponent(slugifyColor(colorLabel))}`,
      title: `${title} | ADYORA`,
      description,
      images: ogImageUrl
        ? [{ url: ogImageUrl, width: 1000, alt: title }]
        : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | ADYORA`,
      description,
      images: ogImageUrl ? [ogImageUrl] : undefined,
    },
  };
}

export default async function ColorProductDetailPage({
  params,
}: ColorProductPageProps) {
  const { slug, color } = await params;
  const [settings, product] = await Promise.all([
    getWebsiteSettings(),
    getProductBySlug(slug),
  ]);

  if (!product) {
    notFound();
  }

  const cleanColours = getCleanColours(product);
  const decodedColor = decodeURIComponent(color);
  const matchedColour = cleanColours.find(
    (c) =>
      slugifyColor(c.name) === slugifyColor(decodedColor) ||
      c.name.toLowerCase() === decodedColor.toLowerCase()
  );

  const relatedRes = await getPublishedProducts({
    categoryId: product.category_id || undefined,
    pageSize: 6,
  });

  const relatedProducts = relatedRes.products
    .filter((p) => p.id !== product.id)
    .slice(0, 5);

  const currencySymbol = settings.currency_symbol || '₹';

  return (
    <StorefrontShell>
      <div className="mx-auto max-w-[1280px] px-4 py-5 sm:px-8 lg:px-10 sm:py-8">
        <div className="mb-4 flex items-center gap-2 text-xs font-normal text-neutral-400">
          <Link href="/" className="hover:text-[#111111] transition-colors">
            Home
          </Link>
          <span>/</span>
          {product.category ? (
            <>
              <Link
                href={`/categories/${product.category.slug}`}
                className="hover:text-[#111111] transition-colors"
              >
                {product.category.name}
              </Link>
              <span>/</span>
            </>
          ) : (
            <>
              <Link href="/shop" className="hover:text-[#111111] transition-colors">
                Shop
              </Link>
              <span>/</span>
            </>
          )}
          <span className="truncate text-neutral-600">
            {product.name}
            {matchedColour ? ` — ${matchedColour.name}` : ''}
          </span>
        </div>

        <Suspense fallback={<div className="min-h-[60vh]" />}>
          <ProductDetailClient
            product={product}
            currencySymbol={currencySymbol}
            initialColor={matchedColour?.name}
            whatsappNumber={settings.whatsapp_number || '9037671877'}
          />
        </Suspense>
      </div>

      {relatedProducts.length > 0 && (
        <ProductGridSection
          title="YOU MAY ALSO LIKE"
          products={relatedProducts}
          viewAllHref={
            product.category
              ? `/categories/${product.category.slug}`
              : '/shop'
          }
          currencySymbol={currencySymbol}
        />
      )}
    </StorefrontShell>
  );
}
