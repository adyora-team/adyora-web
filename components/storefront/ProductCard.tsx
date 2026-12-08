'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Heart, ShoppingBag } from 'lucide-react';
import type { Product } from '@/types/database';
import { getOptimizedCloudinaryUrl } from '@/lib/cloudinary';
import {
  getAvailableColoursForSize,
  getCleanColours,
  getCleanSizes,
  getEffectiveProductStock,
  getSortedProductImages,
  resolveImageIndexForColor,
} from '@/lib/product-variants';
import { useStore } from './StoreContext';

interface ProductCardProps {
  product: Product;
  currencySymbol?: string;
  selectedSize?: string;
}

export function ProductCard({
  product,
  currencySymbol = '₹',
  selectedSize,
}: ProductCardProps) {
  const { addToCart, toggleWishlist, isWishlisted } = useStore();
  const wishlisted = isWishlisted(product.id);

  const images = getSortedProductImages(product);
  const allColours = getCleanColours(product);
  const visibleColours = selectedSize
    ? getAvailableColoursForSize(product, selectedSize)
    : allColours;

  const effectiveStock = getEffectiveProductStock(product, selectedSize);
  const isOutOfStock = effectiveStock <= 0;

  // Variant-based image filtering on "Shop by Size":
  // If primary cover color is OOS in selectedSize, default to the cover photo of a color that IS in stock in that size
  const defaultColorName = (() => {
    if (selectedSize && visibleColours.length > 0) {
      const primaryColorName = allColours[0]?.name;
      const primaryAvailable = visibleColours.some(
        (c) => c.name.toLowerCase() === (primaryColorName || '').toLowerCase()
      );
      return primaryAvailable ? primaryColorName : visibleColours[0].name;
    }
    return allColours[0]?.name || '';
  })();

  const [hoveredColor, setHoveredColor] = useState<string | null>(null);
  const activeColorName = hoveredColor || defaultColorName;

  const activeImgIdx = activeColorName
    ? resolveImageIndexForColor(product, activeColorName)
    : 0;
  const primaryImage = images[activeImgIdx] || images[0];
  const secondaryImage =
    images.find((_, idx) => idx !== activeImgIdx) || images[1];

  const primaryImageUrl = primaryImage?.image_url
    ? getOptimizedCloudinaryUrl(primaryImage.image_url, { width: 800 })
    : '';
  const secondaryImageUrl = secondaryImage?.image_url
    ? getOptimizedCloudinaryUrl(secondaryImage.image_url, { width: 800 })
    : '';

  const hasDiscount =
    product.original_price !== null &&
    product.original_price > product.selling_price;

  const discountPercentage = hasDiscount
    ? Math.round(
        (((product.original_price as number) - product.selling_price) /
          (product.original_price as number)) *
          100
      )
    : 0;

  const buildProductHref = (colorOverride?: string) => {
    const sp = new URLSearchParams();
    if (selectedSize) sp.set('size', selectedSize);
    const chosenColor = colorOverride || activeColorName;
    if (chosenColor && (selectedSize || colorOverride)) {
      sp.set('color', chosenColor);
    }
    const qs = sp.toString();
    return qs ? `/products/${product.slug}?${qs}` : `/products/${product.slug}`;
  };

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock) return;

    const sizeToAdd = selectedSize || getCleanSizes(product)[0] || 'M';
    const colorToAdd = activeColorName || '';
    const matchingVariant = (product.product_variants || []).find(
      (v) =>
        v.is_active !== false &&
        (!sizeToAdd || v.size.toLowerCase() === sizeToAdd.toLowerCase()) &&
        (!colorToAdd || v.colour_name.toLowerCase() === colorToAdd.toLowerCase())
    );

    addToCart({
      productId: product.id,
      variantId: matchingVariant?.id || null,
      name: product.name,
      slug: product.slug,
      sku: matchingVariant?.sku || product.sku,
      price:
        matchingVariant?.selling_price_override !== null &&
        matchingVariant?.selling_price_override !== undefined
          ? Number(matchingVariant.selling_price_override)
          : Number(product.selling_price),
      originalPrice: product.original_price ? Number(product.original_price) : null,
      imageUrl: primaryImage?.image_url || '',
      size: sizeToAdd,
      colour: colorToAdd,
      quantity: 1,
      maxStock: effectiveStock || 10,
    });
  };

  return (
    <div className="group flex flex-col">
      {/* Image Container */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#EFEFEF]">
        <Link
          href={buildProductHref()}
          className="relative block h-full w-full overflow-hidden"
        >
          {primaryImageUrl ? (
            <>
              <img
                src={primaryImageUrl}
                alt={primaryImage?.alt_text || product.name}
                loading="lazy"
                decoding="async"
                className={`h-full w-full object-cover object-top transition-all duration-700 ease-out ${
                  isOutOfStock
                    ? 'grayscale-[30%] opacity-85'
                    : secondaryImageUrl && !hoveredColor
                    ? 'group-hover:scale-105 group-hover:opacity-0'
                    : 'group-hover:scale-105'
                }`}
              />

              {secondaryImageUrl && !isOutOfStock && !hoveredColor && (
                <img
                  src={secondaryImageUrl}
                  alt={secondaryImage?.alt_text || `${product.name} alternate view`}
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover object-top opacity-0 transition-all duration-700 ease-out group-hover:scale-105 group-hover:opacity-100"
                />
              )}
            </>
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[#F4F4F4] p-4 text-center">
              <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                {product.name}
              </span>
            </div>
          )}

          {/* Unmistakable Frosted Overlay + Centered OUT OF STOCK Pill */}
          {isOutOfStock && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-white/55 backdrop-blur-[2px]">
              <span className="rounded-full bg-[#080808] px-3.5 py-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-white shadow-md">
                OUT OF STOCK
              </span>
            </div>
          )}
        </Link>

        {/* Discount Badge (Top-Left) */}
        {!isOutOfStock && hasDiscount && discountPercentage > 0 && (
          <span className="absolute left-2.5 top-2.5 z-10 bg-[#080808] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white rounded-sm shadow-sm">
            -{discountPercentage}%
          </span>
        )}

        {/* Wishlist Heart Icon (Top-Right) */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
          className="absolute right-2.5 top-2.5 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-white/85 text-[#080808] transition hover:bg-white"
        >
          <Heart
            className={`h-3.5 w-3.5 ${
              wishlisted ? 'fill-[#080808] text-[#080808]' : 'text-[#080808]'
            }`}
            strokeWidth={1.8}
          />
        </button>

        {/* Quick Add Bar (Only when in stock) */}
        {!isOutOfStock && (
          <button
            type="button"
            onClick={handleQuickAdd}
            className="absolute bottom-0 left-0 right-0 z-20 flex translate-y-full items-center justify-center gap-1.5 bg-[#080808]/95 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white transition-transform duration-200 group-hover:translate-y-0"
          >
            <ShoppingBag className="h-3 w-3" />
            <span>Quick Add</span>
          </button>
        )}
      </div>

      {/* Product Info */}
      <div className="mt-2 sm:mt-2.5 flex flex-col gap-0.5 sm:gap-1">
        <Link
          href={buildProductHref()}
          className="truncate text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#080808] hover:text-[#0066FF] transition-colors"
        >
          {product.name}
        </Link>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <span className="text-[11px] sm:text-xs font-bold text-[#080808]">
            {currencySymbol}
            {Number(product.selling_price).toLocaleString('en-IN')}
          </span>
          {hasDiscount && (
            <>
              <span className="text-[10px] sm:text-[11px] text-neutral-400 line-through font-normal">
                {currencySymbol}
                {Number(product.original_price).toLocaleString('en-IN')}
              </span>
              <span className="text-[9px] sm:text-[10px] font-semibold text-[#0066FF]">
                ({discountPercentage}% OFF)
              </span>
            </>
          )}
        </div>

        {/* Clickable Color Swatch Dots (Only colors available in selectedSize when filtering by size) */}
        {visibleColours.length > 0 && (
          <div className="mt-0.5 sm:mt-1 flex items-center gap-1.5">
            {visibleColours.slice(0, 6).map((col, idx) => {
              const isCurrent =
                activeColorName.toLowerCase() === col.name.toLowerCase();
              return (
                <Link
                  key={idx}
                  href={buildProductHref(col.name)}
                  title={`${col.name}${selectedSize ? ` (Available in ${selectedSize})` : ''}`}
                  aria-label={`View ${product.name} in ${col.name}`}
                  onMouseEnter={() => setHoveredColor(col.name)}
                  onMouseLeave={() => setHoveredColor(null)}
                  style={{ backgroundColor: col.hex || '#080808' }}
                  className={`h-3 w-3 sm:h-3.5 sm:w-3.5 rounded-full border transition-transform hover:scale-125 ${
                    isCurrent
                      ? 'border-[#080808] ring-1 ring-[#080808] ring-offset-1'
                      : 'border-neutral-300'
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
