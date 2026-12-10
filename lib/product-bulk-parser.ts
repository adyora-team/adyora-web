import type { Category, Product, ProductColourOption } from '@/types/database';

export interface ParsedProductFields {
  name: string;
  slug: string;
  sku: string;
  categoryName: string;
  category_id: string;
  selling_price: number;
  original_price: string;
  cost_price: number;
  stock_quantity: number;
  sizesText: string;
  colours: ProductColourOption[];
  is_published: boolean;
  is_new_arrival: boolean;
  is_featured: boolean;
  is_best_seller: boolean;
  is_sale: boolean;
  description: string;
  seo_title: string;
  seo_description: string;
}

export interface BulkProductDraft extends ParsedProductFields {
  tempId: string;
  existingId: string | null;
  images: Array<{
    cloudinary_public_id: string;
    image_url: string;
    alt_text: string;
  }>;
  status: 'ready' | 'saving' | 'saved' | 'error';
  errorMsg?: string;
}

export const BULK_COPY_PASTE_SAMPLE = `PRODUCT NAME:
ADYORA Beige Linen Blend Shirt

PRODUCT SLUG:
adyora-beige-linen-blend-shirt

SKU:
ADY-LINEN-101

CATEGORY:
Linen

SELLING PRICE:
1899

ORIGINAL PRICE:
2299

COST PRICE:
950

TOTAL STOCK QUANTITY:
40

AVAILABLE SIZES:
S, M, L, XL

COLOUR OPTIONS:
Beige — #D6C2A5

PRODUCT STATUS:
Published (Live): Yes
New Arrival: Yes
Featured: Yes
Best Seller: No
On Sale: Yes

PRODUCT DESCRIPTION:
Effortless minimalist streetwear crafted in breathable linen blend for everyday comfort.

Details:
• Premium linen-blend fabric
• Relaxed contemporary fit
• Natural beige tone

SEO TITLE:
ADYORA Beige Linen Blend Shirt | Contemporary Streetwear

SEO DESCRIPTION:
Shop the ADYORA Beige Linen Blend Shirt. Lightweight breathable style with a relaxed fit.

---

PRODUCT NAME:
ADYORA Midnight Heavyweight Oversized Tee

PRODUCT SLUG:
adyora-midnight-heavyweight-oversized-tee

SKU:
ADY-TEE-102

CATEGORY:
Tees

SELLING PRICE:
1199

ORIGINAL PRICE:
1499

COST PRICE:
550

TOTAL STOCK QUANTITY:
60

AVAILABLE SIZES:
S, M, L, XL, XXL

COLOUR OPTIONS:
Jet Black — #080808

PRODUCT STATUS:
Published (Live): Yes
New Arrival: Yes
Featured: No
Best Seller: Yes
On Sale: Yes

PRODUCT DESCRIPTION:
Engineered 260 GSM heavyweight combed cotton oversized tee built for sharp structure and clean drape.

Details:
• 260 GSM heavyweight cotton
• Drop-shoulder boxy streetwear fit
• Pre-shrunk rib neckline

SEO TITLE:
ADYORA Midnight Heavyweight Oversized Tee | Streetwear

SEO DESCRIPTION:
Explore the ADYORA Midnight Heavyweight Oversized Tee in Jet Black. 260 GSM structured cotton.`;

function parseNumericPrice(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function parseYesNo(raw: string | undefined, fallback: boolean): boolean {
  if (!raw) return fallback;
  const v = raw.trim().toLowerCase();
  if (v === 'yes' || v === 'true' || v === '1' || v === 'live') return true;
  if (v === 'no' || v === 'false' || v === '0' || v === 'draft') return false;
  return fallback;
}

export function slugifyProductName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const KNOWN_HEADER_LINE_REGEX =
  /^(?:#+\s*)?(?:\*\*)?(?:PRODUCT\s+NAME|PRODUCT\s+SLUG|PRODUCT\s+STATUS|PRODUCT\s+DESCRIPTION|SKU|CATEGORY|SELLING\s+PRICE|ORIGINAL\s+PRICE|COST\s+PRICE|TOTAL\s+STOCK(?:\s+QUANTITY)?|AVAILABLE\s+SIZES|COLOU?R\s+OPTIONS|PUBLISHED(?:\s*\(LIVE\))?|NEW\s+ARRIVAL|FEATURED|BEST\s+SELLER|ON\s+SALE|SEO\s+TITLE|SEO\s+DESCRIPTION|SEO\s+INFORMATION|DESCRIPTION)\b/i;

/**
 * Splits pasted text containing 1 or many products into ordered blocks.
 * Splits cleanly on every `PRODUCT NAME:` (or `**Product Name:**`) marker,
 * stripping optional `---` / `===` / `Product #1` dividers between products.
 */
export function splitBulkProductBlocks(rawText: string): string[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  // Find every line that begins a `PRODUCT NAME:` header
  const lines = normalized.split('\n');
  const startIndices: number[] = [];

  for (let i = 0; i < lines.length; i++) {
    if (
      /^\s*(?:#+\s*)?(?:\d+[.)]\s*|[-*•]\s*)?(?:\*\*)?Product\s+Name(?:\*\*)?[ \t]*:/i.test(
        lines[i]
      )
    ) {
      startIndices.push(i);
    }
  }

  // If fewer than 2 `PRODUCT NAME:` headers exist, try splitting by `---` divider if multiple blocks exist
  if (startIndices.length <= 1) {
    const byDash = normalized
      .split(/\n[ \t]*[-=]{3,}[ \t]*\n/)
      .map((b) => b.trim())
      .filter((b) => b.length > 10);
    return byDash.length > 1 ? byDash : [normalized];
  }

  const blocks: string[] = [];
  for (let idx = 0; idx < startIndices.length; idx++) {
    const start = startIndices[idx];
    const end = idx + 1 < startIndices.length ? startIndices[idx + 1] : lines.length;
    let sliceLines = lines.slice(start, end);

    // Strip trailing dividers or "Product 2" / "## 2." prelude lines belonging to the next block
    while (sliceLines.length > 0) {
      const last = sliceLines[sliceLines.length - 1].trim();
      if (
        !last ||
        /^[-=*_]{3,}$/.test(last) ||
        /^(?:#+\s*)?(?:Product\s*#?\d+\b|\d+\.\s*$)/i.test(last)
      ) {
        sliceLines = sliceLines.slice(0, -1);
      } else {
        break;
      }
    }

    const blockText = sliceLines.join('\n').trim();
    if (blockText) blocks.push(blockText);
  }

  return blocks;
}

/**
 * Parses a single product text block cleanly into all 16 product fields.
 * Fixes empty-field header bleed by matching only horizontal spaces around `:`.
 */
export function parseSingleProductBlock(
  rawBlock: string,
  categories: Category[],
  fallbackCategoryId = ''
): ParsedProductFields {
  const text = rawBlock.replace(/\r\n/g, '\n');

  // Horizontal spaces ONLY around `:` so blank lines never swallow the next header into `sameLine`
  const extractField = (labelPattern: string): string => {
    const regex = new RegExp(
      `(?:^|\\n)[ \\t]*(?:#+[ \\t]*)?(?:\\d+[.)][ \\t]*|[-*•][ \\t]*)?(?:\\*\\*)?${labelPattern}(?:\\*\\*)?[ \\t]*:[ \\t]*(?:\\*\\*)?[ \\t]*([^\\n]*)(?:\\n+([^\\n]+))?`,
      'i'
    );
    const m = text.match(regex);
    if (!m) return '';
    const sameLine = (m[1] || '').replace(/\*\*$/g, '').trim();
    if (sameLine && !KNOWN_HEADER_LINE_REGEX.test(sameLine)) {
      return sameLine;
    }
    const nextLine = (m[2] || '').replace(/\*\*$/g, '').trim();
    if (!nextLine || KNOWN_HEADER_LINE_REGEX.test(nextLine)) {
      return '';
    }
    return nextLine;
  };

  const parsedName = extractField('Product\\s+Name');
  const parsedSlug = extractField('Product\\s+Slug');
  const parsedSku = extractField('SKU');
  const parsedCategoryName = extractField('Category');
  const parsedSellingPrice = extractField('Selling\\s+Price');
  const parsedOriginalPrice = extractField('Original\\s+Price');
  const parsedCostPrice = extractField('Cost\\s+Price');
  const parsedStock = extractField('Total\\s+Stock(?:\\s+Quantity)?');
  const parsedSizes = extractField('Available\\s+Sizes');
  const parsedSeoTitle = extractField('SEO\\s+Title');

  // SEO Description: everything after `SEO DESCRIPTION:` until end of this product block
  let parsedSeoDesc = '';
  const seoDescMatch = text.match(
    /(?:^|\n)[ \t]*(?:#+[ \t]*)?(?:\*\*)?SEO\s+Description(?:\*\*)?[ \t]*:[ \t]*(?:\*\*)?[ \t]*([\s\S]*?)$/i
  );
  if (seoDescMatch?.[1]) {
    const candidate = seoDescMatch[1].trim();
    if (candidate && !KNOWN_HEADER_LINE_REGEX.test(candidate)) {
      parsedSeoDesc = candidate;
    }
  }

  // Colour Options block
  const parsedColours: ProductColourOption[] = [];
  const colourBlockMatch = text.match(
    /(?:^|\n)[ \t]*(?:#+[ \t]*)?(?:\*\*)?Colou?r\s+Options(?:\*\*)?[ \t]*:?[ \t]*\n?([\s\S]*?)(?=\n[ \t]*(?:#+[ \t]*)?(?:\*\*)?(?:Product\s+Status|Published|Product\s+Description|Description|SEO\s+Information|SEO\s+Title)\b|$)/i
  );
  if (colourBlockMatch?.[1]) {
    const cLines = colourBlockMatch[1]
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    for (const line of cLines) {
      if (KNOWN_HEADER_LINE_REGEX.test(line)) continue;
      const cleanedLine = line.replace(/^[-*•]\s*/, '').trim();
      if (!cleanedLine) continue;
      const hexMatch = cleanedLine.match(/(#[0-9A-Fa-f]{3,8})/);
      const hex = hexMatch ? hexMatch[1].toUpperCase() : '#000000';
      const colourName = cleanedLine
        .replace(/(#[0-9A-Fa-f]{3,8})/, '')
        .replace(/[\s—–\-:]+$/, '')
        .trim();

      if (colourName && !/^[*•\-—\s]+$/.test(colourName)) {
        parsedColours.push({ name: colourName, hex });
      }
    }
  }

  // Status flags
  const extractStatusFlag = (flagPattern: string): string => {
    const m = text.match(
      new RegExp(
        `(?:^|\\n)[ \\t]*[-*•]?[ \\t]*(?:\\*\\*)?${flagPattern}(?:\\*\\*)?[ \\t]*:[ \\t]*(?:\\*\\*)?[ \\t]*(Yes|No|True|False)`,
        'i'
      )
    );
    return m?.[1]?.trim() || '';
  };

  const publishedRaw = extractStatusFlag('Published(?:\\s*\\(Live\\))?');
  const newArrivalRaw = extractStatusFlag('New\\s+Arrival');
  const featuredRaw = extractStatusFlag('Featured');
  const bestSellerRaw = extractStatusFlag('Best\\s+Seller');
  const onSaleRaw = extractStatusFlag('On\\s+Sale');

  // Product Description block
  let parsedDescription = '';
  const descBlockMatch = text.match(
    /(?:^|\n)[ \t]*(?:#+[ \t]*)?(?:\*\*)?(?:Product\s+)?Description(?:\*\*)?[ \t]*:?[ \t]*\n?([\s\S]*?)(?=\n[ \t]*(?:#+[ \t]*)?(?:\*\*)?(?:SEO\s+Information|SEO\s+Title)\b|$)/i
  );
  if (descBlockMatch?.[1]) {
    const candidate = descBlockMatch[1]
      .replace(/^(\s*\*+\s*)+/g, '')
      .replace(/(\s*\*+\s*)+$/g, '')
      .replace(/\*\*Details:\*\*/gi, 'Details:')
      .trim();
    if (!/^Details:\s*[-•*]?\s*$/i.test(candidate)) {
      parsedDescription = candidate;
    }
  }

  // Match category against live DB categories (ignore template hint line containing `|`)
  let matchedCategoryId = fallbackCategoryId || categories[0]?.id || '';
  const cleanCatName = parsedCategoryName.includes('|') ? '' : parsedCategoryName;
  if (cleanCatName) {
    const lower = cleanCatName.toLowerCase().trim();
    const found = categories.find(
      (c) =>
        c.name.toLowerCase().trim() === lower ||
        c.slug.toLowerCase().trim() === lower.replace(/[^a-z0-9]+/g, '-')
    );
    if (found) matchedCategoryId = found.id;
  }

  const finalSlug = parsedSlug
    ? slugifyProductName(parsedSlug)
    : parsedName
    ? slugifyProductName(parsedName)
    : '';

  const origPriceNum = parseNumericPrice(parsedOriginalPrice);
  const sellingPriceNum = parseNumericPrice(parsedSellingPrice);

  return {
    name: parsedName,
    slug: finalSlug,
    sku: parsedSku,
    categoryName: cleanCatName,
    category_id: matchedCategoryId,
    selling_price: sellingPriceNum,
    original_price: origPriceNum > 0 ? String(origPriceNum) : '',
    cost_price: parseNumericPrice(parsedCostPrice),
    stock_quantity: parsedStock
      ? Math.max(0, Math.round(parseNumericPrice(parsedStock)))
      : 50,
    sizesText: parsedSizes || 'S, M, L, XL',
    colours: parsedColours,
    is_published: parseYesNo(publishedRaw, true),
    is_new_arrival: parseYesNo(newArrivalRaw, true),
    is_featured: parseYesNo(featuredRaw, false),
    is_best_seller: parseYesNo(bestSellerRaw, false),
    is_sale: parseYesNo(onSaleRaw, false),
    description: parsedDescription,
    seo_title: parsedSeoTitle,
    seo_description: parsedSeoDesc,
  };
}

/**
 * Parses an ordered list of products from pasted bulk text, preserving exact order
 * and matching any existing catalog products by SKU or slug.
 */
export function parseBulkProductList(
  rawText: string,
  categories: Category[],
  existingProducts: Product[]
): BulkProductDraft[] {
  const blocks = splitBulkProductBlocks(rawText);
  const usedSlugs = new Set<string>();
  const usedSkus = new Set<string>();

  return blocks.map((block, index) => {
    const parsed = parseSingleProductBlock(block, categories);

    // Ensure non-empty unique SKU if omitted
    let sku = parsed.sku.trim();
    if (!sku) {
      const prefix = parsed.name
        ? parsed.name
            .replace(/[^A-Za-z0-9]+/g, '')
            .toUpperCase()
            .slice(0, 6)
        : 'ADY';
      sku = `${prefix || 'ADY'}-${String(index + 1).padStart(3, '0')}`;
    }

    let slug = parsed.slug;
    if (slug && usedSlugs.has(slug)) {
      slug = `${slug}-${index + 1}`;
    }
    if (slug) usedSlugs.add(slug);

    if (usedSkus.has(sku.toLowerCase())) {
      sku = `${sku}-${index + 1}`;
    }
    usedSkus.add(sku.toLowerCase());

    const existing = existingProducts.find(
      (p) =>
        (slug && p.slug.toLowerCase() === slug.toLowerCase()) ||
        (sku && p.sku.toLowerCase() === sku.toLowerCase())
    );

    return {
      ...parsed,
      sku,
      slug,
      tempId: `bulk-${Date.now()}-${index}`,
      existingId: existing?.id || null,
      images: [],
      status: 'ready',
      errorMsg: !parsed.name.trim() ? 'Missing Product Name' : undefined,
    };
  });
}
