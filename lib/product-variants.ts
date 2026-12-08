import type { Product, ProductColourOption, ProductImage, ProductVariant } from '@/types/database';

export function slugifyColor(colorName: string): string {
  return colorName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getSortedProductImages(product: Product): ProductImage[] {
  return [...(product.product_images || [])].sort(
    (a, b) => (a.display_order ?? 0) - (b.display_order ?? 0)
  );
}

export function getCleanColours(product: Product): ProductColourOption[] {
  if (!Array.isArray(product.colours)) return [];
  return product.colours.filter(
    (c) => c?.name && !/^[*•\-—\s]+$/.test(c.name.trim())
  );
}

export function getCleanSizes(product: Product): string[] {
  if (!Array.isArray(product.sizes) || product.sizes.length === 0) {
    return ['S', 'M', 'L', 'XL'];
  }
  const filtered = product.sizes.filter(
    (s) => s && !/^[*•\-—\s]+$/.test(s.trim())
  );
  return filtered.length > 0 ? filtered : ['S', 'M', 'L', 'XL'];
}

export function getActiveVariants(product: Product): ProductVariant[] {
  return (product.product_variants || []).filter((v) => v.is_active !== false);
}

/**
 * Resolves the best matching image index for a given colour name (via variant_id or alt_text).
 * Falls back to 0 (primary cover image) if no colour-specific photo exists.
 */
export function resolveImageIndexForColor(
  product: Product,
  colorName: string | undefined | null
): number {
  const images = getSortedProductImages(product);
  if (images.length === 0 || !colorName) return 0;

  const targetLower = colorName.trim().toLowerCase();
  const variants = getActiveVariants(product);

  // 1. Exact variant_id match for any variant of this colour
  const colourVariantIds = new Set(
    variants
      .filter((v) => (v.colour_name || '').trim().toLowerCase() === targetLower)
      .map((v) => v.id)
  );

  if (colourVariantIds.size > 0) {
    const byVariant = images.findIndex(
      (img) => img.variant_id && colourVariantIds.has(img.variant_id)
    );
    if (byVariant !== -1) return byVariant;
  }

  // 2. alt_text match
  const byAlt = images.findIndex((img) =>
    (img.alt_text || '').toLowerCase().includes(targetLower)
  );
  if (byAlt !== -1) return byAlt;

  return 0;
}

/**
 * Returns stock for a specific (size, colour) combination using product_variants if present,
 * otherwise falls back to product.stock_quantity.
 */
export function getVariantStock(
  product: Product,
  size?: string,
  colour?: string
): number {
  const variants = getActiveVariants(product);
  if (variants.length === 0) {
    return Number(product.stock_quantity || 0);
  }

  const sizeLower = (size || '').trim().toLowerCase();
  const colourLower = (colour || '').trim().toLowerCase();

  const exact = variants.find(
    (v) =>
      (!sizeLower || (v.size || '').trim().toLowerCase() === sizeLower) &&
      (!colourLower || (v.colour_name || '').trim().toLowerCase() === colourLower)
  );

  if (exact) return Number(exact.stock_quantity || 0);

  // If product has variants for this size or colour, check if any matching variant exists
  const matchingGroup = variants.filter(
    (v) =>
      (!sizeLower || (v.size || '').trim().toLowerCase() === sizeLower) &&
      (!colourLower || (v.colour_name || '').trim().toLowerCase() === colourLower)
  );
  if (matchingGroup.length > 0) {
    return matchingGroup.reduce((sum, v) => sum + Number(v.stock_quantity || 0), 0);
  }

  return Number(product.stock_quantity || 0);
}

/**
 * Returns only the colours available (in stock) for a given size when size filtering is active.
 */
export function getAvailableColoursForSize(
  product: Product,
  selectedSize?: string
): ProductColourOption[] {
  const colours = getCleanColours(product);
  if (!selectedSize || colours.length === 0) return colours;

  const variants = getActiveVariants(product);
  if (variants.length === 0) {
    // No granular variants: product-level check
    const hasSize = getCleanSizes(product).some(
      (s) => s.toLowerCase() === selectedSize.toLowerCase()
    );
    return hasSize && Number(product.stock_quantity || 0) > 0 ? colours : [];
  }

  const sizeLower = selectedSize.trim().toLowerCase();
  const inStockColourNames = new Set(
    variants
      .filter(
        (v) =>
          (v.size || '').trim().toLowerCase() === sizeLower &&
          Number(v.stock_quantity || 0) > 0
      )
      .map((v) => (v.colour_name || '').trim().toLowerCase())
  );

  return colours.filter((c) => inStockColourNames.has(c.name.trim().toLowerCase()));
}

/**
 * Returns total available stock for a product (optionally scoped to a selectedSize).
 */
export function getEffectiveProductStock(
  product: Product,
  selectedSize?: string
): number {
  const variants = getActiveVariants(product);
  if (selectedSize) {
    const sizeLower = selectedSize.trim().toLowerCase();
    if (variants.length > 0) {
      return variants
        .filter((v) => (v.size || '').trim().toLowerCase() === sizeLower)
        .reduce((sum, v) => sum + Number(v.stock_quantity || 0), 0);
    }
    const hasSize = getCleanSizes(product).some(
      (s) => s.toLowerCase() === sizeLower
    );
    return hasSize ? Number(product.stock_quantity || 0) : 0;
  }

  if (variants.length > 0) {
    const variantSum = variants.reduce(
      (sum, v) => sum + Number(v.stock_quantity || 0),
      0
    );
    return variantSum > 0 ? variantSum : Number(product.stock_quantity || 0);
  }

  return Number(product.stock_quantity || 0);
}
