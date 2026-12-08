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
  getEffectiveProductStock,
  getSortedProductImages,
} from '@/lib/product-variants';

export const revalidate = 300;

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://adyoraclothing.in'
).replace(/\/$/, '');

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) {
    return { title: 'Product Not Found' };
  }
  const { cleanDescription } = extractPdpConfig(product.description);
  const sortedImages = getSortedProductImages(product);
  const primaryOgImage = sortedImages[0]?.image_url
    ? getOgOptimizedCloudinaryUrl(sortedImages[0].image_url)
    : undefined;

  const title = product.seo_title || product.name;
  const description =
    product.seo_description ||
    cleanDescription?.slice(0, 160) ||
    `Shop ${product.name} at ADYORA Clothing.`;

  return {
    title,
    description,
    alternates: {
      canonical: `/products/${product.slug}`,
    },
    openGraph: {
      type: 'website',
      url: `${SITE_URL}/products/${product.slug}`,
      title,
      description,
      images: primaryOgImage
        ? [{ url: primaryOgImage, width: 1000, alt: product.name }]
        : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: primaryOgImage ? [primaryOgImage] : undefined,
    },
  };
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const [settings, product] = await Promise.all([
    getWebsiteSettings(),
    getProductBySlug(slug),
  ]);

  if (!product) {
    notFound();
  }

  const relatedRes = await getPublishedProducts({
    categoryId: product.category_id || undefined,
    pageSize: 6,
  });

  const relatedProducts = relatedRes.products
    .filter((p) => p.id !== product.id)
    .slice(0, 5);

  const currencySymbol = settings.currency_symbol || '₹';
  const sortedImages = getSortedProductImages(product);
  const inStock = getEffectiveProductStock(product) > 0;
  const { cleanDescription } = extractPdpConfig(product.description);

  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    sku: product.sku,
    description: cleanDescription?.slice(0, 300) || product.name,
    image: sortedImages
      .slice(0, 4)
      .map((img) => getOgOptimizedCloudinaryUrl(img.image_url)),
    brand: { '@type': 'Brand', name: 'ADYORA' },
    offers: {
      '@type': 'Offer',
      url: `${SITE_URL}/products/${product.slug}`,
      priceCurrency: settings.currency_code || 'INR',
      price: Number(product.selling_price),
      availability: inStock
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
    },
  };

  return (
    <StorefrontShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
      />
      <div className="mx-auto max-w-[1280px] px-4 py-5 sm:px-8 lg:px-10 sm:py-8">
        {/* Minimal Breadcrumb */}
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
          <span className="truncate text-neutral-600">{product.name}</span>
        </div>

        {/* Client searchParams (?size=&color=) read inside <Suspense> so this route stays ISR-cached */}
        <Suspense fallback={<div className="min-h-[60vh]" />}>
          <ProductDetailClient
            product={product}
            currencySymbol={currencySymbol}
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
