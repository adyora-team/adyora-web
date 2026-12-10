export interface AdminHelpAction {
  label: string;
  href: string;
}

export interface AdminHelpArticle {
  id: string;
  title: string;
  category: string;
  summary: string;
  steps: string[];
  tip?: string;
  action: AdminHelpAction;
  secondaryAction?: AdminHelpAction;
  keywords: string[];
  relatedPages: string[];
}

export const ADMIN_HELP_ARTICLES: AdminHelpArticle[] = [
  {
    id: 'add-single-product',
    title: 'How to Add a New Product',
    category: 'Products',
    summary:
      'Add individual products manually or using Smart Copy-Paste Auto-Fill (all 16 fields mapped automatically).',
    steps: [
      'Open Products from the left sidebar (/admin/products).',
      'Click the black "+ ADD PRODUCT" button at the top right.',
      'Either type fields manually OR paste formatted text into "Smart Copy-Paste Auto-Fill" (you can click "Copy Blank Format" or "Copy Sample Format" first).',
      'Upload product photos in the Images section (1st photo = main cover, 2nd photo = hover view).',
      'Verify Selling Price, Stock Quantity, Sizes, Colours, and Published (Live) checkbox, then click "Save Product".',
    ],
    tip: 'Always upload at least 1 clear photo before checking Published (Live) so the storefront never shows a blank card.',
    action: { label: 'Open Products Page', href: '/admin/products' },
    keywords: [
      'add product',
      'create product',
      'new product',
      'upload product',
      'how to add item',
      'add cloth',
      'add shirt',
      'add tee',
      'product add',
      'smart copy paste',
      'single product',
      'add cheyyan',
      'puthiya product',
    ],
    relatedPages: ['/admin/products', '/admin'],
  },
  {
    id: 'bulk-paste-products',
    title: 'How to Bulk Copy-Paste Multiple Products at Once',
    category: 'Products',
    summary:
      'Upload 2, 10, or 50+ products in one go while preserving your exact #1 → #N order.',
    steps: [
      'Open Products (/admin/products) and click the blue "BULK PASTE PRODUCTS" button next to "+ Add Product".',
      'Click "Copy Bulk Format" if you need a template, then paste all your products into the box (separate each with "---" or just start every product with "PRODUCT NAME:").',
      'Review the numbered Import Queue (#1, #2, #3...) — you can reorder with Up/Down arrows or edit Name, SKU, Category, Price, and Stock inline.',
      'Click "Add Photos (Optional)" per row, OR click "Set All Draft (Add Photos Later)" if you want to upload photos afterwards.',
      'Click "Save All Products in Order" — every product saves directly to your Products list in exact #1 → #N sequence.',
    ],
    tip: 'If you paste an existing SKU or Slug, it safely updates that product without deleting its existing images.',
    action: { label: 'Open Bulk Product Import', href: '/admin/products' },
    keywords: [
      'bulk',
      'bulk paste',
      'bulk upload',
      'bulk import',
      'multiple products',
      'many products',
      'list of products',
      'copy paste products',
      'same order',
      'import products',
      'batch upload',
    ],
    relatedPages: ['/admin/products'],
  },
  {
    id: 'edit-price-discount',
    title: 'How to Change Product Price, MRP / Original Price, or Discount',
    category: 'Products',
    summary:
      'Update selling price, show a crossed-out MRP discount badge, or set admin-only cost price.',
    steps: [
      'Go to Products (/admin/products) and click the Edit (pencil) button on the product.',
      'Set "Selling Price (₹)" to the actual price customers pay.',
      'To show a % OFF discount badge, set "Original Price / MRP (₹)" higher than Selling Price (leave blank or 0 for no discount badge).',
      'Optionally fill "Cost Price (₹)" (visible only in Admin, never shown to customers).',
      'Click "Save Product" — the storefront price updates immediately.',
    ],
    tip: 'If you use Size × Colour variants with custom pricing, you can also override prices per variant inside the Variants section.',
    action: { label: 'Edit Product Prices', href: '/admin/products' },
    keywords: [
      'price',
      'change price',
      'edit price',
      'mrp',
      'original price',
      'selling price',
      'cost price',
      'discount badge',
      'offer price',
      'sale price',
      'rate',
      'amount change',
      'vila',
    ],
    relatedPages: ['/admin/products'],
  },
  {
    id: 'edit-size-color-variants',
    title: 'How to Change Sizes, Colours & Variants',
    category: 'Products',
    summary:
      'Manage available sizes (S, M, L, XL, XXL), colour hex swatches, and granular Size × Colour stock.',
    steps: [
      'Go to Products (/admin/products) and click Edit on the product.',
      'Under "Available Sizes", enter comma-separated sizes (e.g. S, M, L, XL, XXL).',
      'Under "Colour Options", add or edit Colour Name (e.g. Jet Black) and pick its Hex Colour swatch (e.g. #080808).',
      'For per-size/per-colour stock tracking, add rows inside "Product Variants" with specific Size, Colour, SKU, and Stock Quantity.',
      'Click "Save Product" — colour swatches, Shop by Size filtering, and color-specific WhatsApp share links update automatically.',
    ],
    tip: 'When a product or variant stock reaches 0, the storefront automatically shows the frosted "OUT OF STOCK" overlay.',
    action: { label: 'Manage Sizes & Colours', href: '/admin/products' },
    keywords: [
      'size',
      'sizes',
      'colour',
      'color',
      'colours',
      'colors',
      'variant',
      'variants',
      'swatch',
      'hex',
      'xxl',
      'xl',
      'stock per size',
      'change color',
      'change size',
    ],
    relatedPages: ['/admin/products'],
  },
  {
    id: 'product-images',
    title: 'How to Upload, Reorder, or Delete Product Photos',
    category: 'Products',
    summary:
      'Upload multi-angle photos directly to Cloudinary, control cover order, and remove old images cleanly.',
    steps: [
      'Open Products (/admin/products) and click Edit on any product.',
      'Scroll to the "Product Images" section and click Upload to select one or multiple photos.',
      'Use the Up / Down arrows to reorder images — Photo #1 is the main cover photo and Photo #2 is the hover-crossfade photo.',
      'Click the Trash icon on any photo to delete it from both the product and Cloudinary.',
      'Click "Save Product" to publish the updated gallery.',
    ],
    tip: 'Vertical 3:4 or 4:5 portrait photos look sharpest on both mobile and desktop product grids.',
    action: { label: 'Manage Product Images', href: '/admin/products' },
    keywords: [
      'product image',
      'product photo',
      'upload image',
      'change photo',
      'change image',
      'cover image',
      'gallery',
      'picture',
      'cloudinary',
      'delete image',
      'reorder photo',
    ],
    relatedPages: ['/admin/products'],
  },
  {
    id: 'stock-out-of-stock',
    title: 'How to Update Stock or Mark a Product Out of Stock',
    category: 'Products',
    summary:
      'Restock low-inventory items or set stock to 0 to display the OUT OF STOCK overlay.',
    steps: [
      'Check the "Low-Stock Alerts" card on Dashboard (/admin) or open Products (/admin/products).',
      'Click Edit on the product and update "Total Stock Quantity" (and variant stock quantities if variants are used).',
      'Set stock to 0 to mark it Out of Stock (frosted overlay appears automatically), or uncheck "Published (Live)" to hide it completely as a Draft.',
      'Click "Save Product".',
    ],
    tip: 'Stock is automatically deducted once whenever a Razorpay payment is verified (and never double-deducted).',
    action: { label: 'Update Stock in Products', href: '/admin/products' },
    secondaryAction: { label: 'View Low-Stock Dashboard', href: '/admin' },
    keywords: [
      'stock',
      'inventory',
      'out of stock',
      'sold out',
      'restock',
      'low stock',
      'quantity',
      'hide product',
      'draft',
      'unpublish',
    ],
    relatedPages: ['/admin', '/admin/products'],
  },
  {
    id: 'categories-manage',
    title: 'How to Add, Edit, or Reorder Categories',
    category: 'Categories',
    summary:
      'Control the "SHOP BY CATEGORY" grid, category images, display order, and visibility.',
    steps: [
      'Open Categories (/admin/categories) from the left sidebar.',
      'Click "+ Add Category" to create a new category, or click Edit on an existing one.',
      'Upload the category studio image and adjust focal-point sliders if needed.',
      'Set Display Order (1, 2, 3...) to control the left-to-right order on the homepage, and toggle Visible on/off.',
      'Click Save — changes apply across the Homepage, Header, and Shop filters.',
    ],
    action: { label: 'Open Categories CMS', href: '/admin/categories' },
    keywords: [
      'category',
      'categories',
      'add category',
      'edit category',
      'category image',
      'shop by category',
      'shirts',
      'linen',
      'jackets',
      'hide category',
    ],
    relatedPages: ['/admin/categories'],
  },
  {
    id: 'hero-banner-homepage',
    title: 'How to Change Hero Banner Images, Text & Homepage Sections',
    category: 'Homepage CMS',
    summary:
      'Update desktop & mobile campaign hero sliders, top announcement bar, and homepage section order.',
    steps: [
      'Open Homepage CMS (/admin/homepage) from the left sidebar.',
      'To edit the top black bar ("FREE SHIPPING ON PREPAID ORDERS"), update the Announcement Bar section at the top and click Save.',
      'To add or change Hero Slider banners, upload separate Desktop (16:9 wide) and Mobile (4:5 portrait) images, set Heading, Subheading, Button Text & Link (e.g. /shop), and toggle Active.',
      'To reorder or show/hide Homepage Sections (Shop by Category, New Arrivals, Featured, Promo Banners), edit the Homepage Sections list below.',
      'Click Save — the live storefront updates automatically.',
    ],
    tip: 'Uploading both Desktop and Mobile banner images ensures your hero looks crisp on phones without cropping faces or text.',
    action: { label: 'Open Homepage & Banners CMS', href: '/admin/homepage' },
    keywords: [
      'banner',
      'hero',
      'hero banner',
      'slider',
      'carousel',
      'homepage',
      'home page',
      'announcement',
      'announcement bar',
      'change banner',
      'banner image',
      'main image',
      'promo banner',
      'section order',
      'change content',
    ],
    relatedPages: ['/admin/homepage', '/admin'],
  },
  {
    id: 'navigation-menu',
    title: 'How to Edit Top Header & Mobile Navigation Links',
    category: 'Navigation',
    summary:
      'Add, rename, reorder, or hide links in the website header bar and mobile menu drawer.',
    steps: [
      'Open Navigation (/admin/navigation) from the left sidebar.',
      'Click "+ Add Link" or edit an existing menu item.',
      'Set the Label (e.g. NEW ARRIVALS), Destination Link (e.g. /shop?filter=new_arrivals or /categories/linen), Location (Main / Mobile / Both), and Display Order.',
      'Save changes — the storefront header refreshes immediately.',
    ],
    action: { label: 'Open Navigation Menu', href: '/admin/navigation' },
    keywords: [
      'navigation',
      'nav',
      'navbar',
      'header menu',
      'menu link',
      'top menu',
      'header link',
      'mobile menu',
    ],
    relatedPages: ['/admin/navigation'],
  },
  {
    id: 'footer-cms',
    title: 'How to Edit Footer Description, Phone, WhatsApp, Email & Social Links',
    category: 'Footer CMS',
    summary:
      'Update footer brand bio, contact info, Instagram/Facebook/YouTube URLs, and footer links.',
    steps: [
      'Open Footer CMS (/admin/footer) from the left sidebar.',
      'Edit Footer Description, WhatsApp Number, Support Email, Store Address, and Social Media URLs (Instagram, Facebook, YouTube).',
      'Add or edit Navigation Links and Policy Links columns, or update the Copyright text.',
      'Click "Save Footer Settings" to apply across the entire storefront.',
    ],
    action: { label: 'Open Footer CMS', href: '/admin/footer' },
    keywords: [
      'footer',
      'instagram',
      'facebook',
      'youtube',
      'social',
      'social media',
      'whatsapp number',
      'footer link',
      'copyright',
      'contact in footer',
    ],
    relatedPages: ['/admin/footer'],
  },
  {
    id: 'delivery-shipping-charges',
    title: 'How to Set Delivery Charge & Free Delivery Limit in Cart',
    category: 'Website Settings',
    summary:
      'Control flat delivery fees and the minimum cart subtotal required to unlock automatic FREE DELIVERY.',
    steps: [
      'Open Website Settings (/admin/settings) and scroll to Section 2: "Currency, Delivery Charges & Free Shipping Limit".',
      'Set "Delivery Charge (₹)" (e.g. 79 or 99; set 0 for free shipping on all orders).',
      'Set "Free Delivery Limit in Cart (₹)" (e.g. 1999; set 0 to give free delivery on every order regardless of cart value).',
      'Check the "Active Customer Policy Preview" box right below to verify how it behaves.',
      'Click "Save All Settings" — the Cart Drawer progress bar, Shopping Bag page, and Razorpay Checkout all update immediately.',
    ],
    tip: 'If Delivery Charge is 0, shipping is free for all orders even if Free Delivery Limit is set to ₹1,999.',
    action: { label: 'Open Delivery & Shipping Settings', href: '/admin/settings#shipping' },
    keywords: [
      'delivery charge',
      'shipping charge',
      'shipping fee',
      'delivery fee',
      'free delivery',
      'free shipping',
      'free limit',
      'cart limit',
      'threshold',
      'flat rate',
      'shipping rate',
      'delievery',
      'deliuevry',
    ],
    relatedPages: ['/admin/settings', '/admin'],
  },
  {
    id: 'website-settings-general',
    title: 'How to Change Store Settings, Tax %, Brand Colours, Favicon, SEO & Maintenance Mode',
    category: 'Website Settings',
    summary:
      'Manage global store identity, GST/tax %, store address (used on shipping labels), analytics pixels, and Maintenance Mode.',
    steps: [
      'Open Website Settings (/admin/settings) from the left sidebar.',
      'Section 1: Update Site Name, Fonts, Favicon, Open Graph share image, and Brand Colours.',
      'Section 2: Set Currency, Tax Percentage (%), Delivery Charge, and Free Delivery Limit.',
      'Section 3: Update Contact Email, Phone, WhatsApp, Store Dispatch Address (printed as FROM address on labels), Google Analytics / Meta Pixel IDs, and Maintenance Mode toggle.',
      'Click "Save All Settings" at the top right.',
    ],
    tip: 'Turn on Maintenance Mode only during big drops or scheduled updates — it displays a branded "We will be right back" screen to visitors while keeping /admin accessible to you.',
    action: { label: 'Open Website Settings', href: '/admin/settings' },
    keywords: [
      'settings',
      'website settings',
      'tax',
      'gst',
      'favicon',
      'og image',
      'brand color',
      'theme color',
      'font',
      'maintenance',
      'maintenance mode',
      'store address',
      'from address',
      'google analytics',
      'meta pixel',
      'pixel',
      'seo default',
    ],
    relatedPages: ['/admin/settings'],
  },
  {
    id: 'manage-orders-status',
    title: 'How to Update Order Status, Payment Status & Add Tracking Number',
    category: 'Orders',
    summary:
      'Change Payment or Order Status inline in 1 click without expanding, or open Manage to add Courier & AWB tracking.',
    steps: [
      'Open Orders (/admin/orders) from the left sidebar.',
      'To change Payment Status (Pending / Paid / Failed / Refunded) or Order Status (Pending → Confirmed → Processing → Shipped → Delivered), use the inline dropdowns directly inside the order row — no need to expand!',
      'To add Courier Partner (e.g. India Post, DTDC, BlueDart) and Tracking / AWB Number, click "Manage" on the order row, enter Courier & Tracking ID, set Order Status to "Shipped", and click "Update Order & Notify Customer".',
      'Branded ADYORA emails are sent automatically to the customer on Confirmed, Shipped (with tracking), Delivered, Cancelled, and Refunded.',
    ],
    tip: 'Always enter Courier Name and Tracking Number BEFORE switching status to "Shipped" so the customer receives tracking details in their Shipped email.',
    action: { label: 'Open Order Management', href: '/admin/orders' },
    keywords: [
      'order',
      'orders',
      'order status',
      'update status',
      'shipped',
      'delivered',
      'confirmed',
      'tracking',
      'tracking number',
      'awb',
      'courier',
      'send email',
      'customer email',
      'dropdown',
    ],
    relatedPages: ['/admin/orders', '/admin'],
  },
  {
    id: 'upi-sync-payments',
    title: 'Customer Paid via UPI / GPay / PhonePe but Order Shows Pending?',
    category: 'Orders & Payments',
    summary:
      'Use 1-click "Check Paid" or "Sync Payments" to verify directly with Razorpay API and recover dropped UPI sessions.',
    steps: [
      'Open Orders (/admin/orders).',
      'For a single unpaid/pending order, click the blue "CHECK PAID" button directly on that order row.',
      'To verify all recent Pending/Failed orders at once, click the blue "SYNC PAYMENTS" button at the top right.',
      'The system queries Razorpay directly — if payment was captured with the exact amount, it atomically marks the order PAID + Confirmed, deducts stock once, and sends confirmation emails.',
    ],
    tip: 'Refund Rule: Never issue a manual refund before checking Razorpay Dashboard (Payment ID + Contact search) to confirm Captured status and Bank RRN.',
    action: { label: 'Go to Orders & Sync Payments', href: '/admin/orders' },
    keywords: [
      'upi',
      'gpay',
      'phonepe',
      'paytm',
      'payment pending',
      'paid showing pending',
      'sync payments',
      'check paid',
      'razorpay',
      'payment failed',
      'failed payment',
      'payment not updated',
      'money deducted',
    ],
    relatedPages: ['/admin/orders'],
  },
  {
    id: 'print-shipping-labels',
    title: 'How to Print Thermal (4x6") or A4 Packing Labels & Export CSV',
    category: 'Shipping Labels',
    summary:
      'Print single or bulk packing labels (prices hidden, scanner-grade CODE128 barcode) and export CSV dispatch manifests.',
    steps: [
      'Open Orders (/admin/orders). Note: Only verified PAID & Confirmed orders can print labels (unpaid/pending/cancelled orders are blocked automatically).',
      'For 1 order: click "Print Label" on that row. For multiple orders: use checkboxes or "Today\'s Confirmed" / "Confirmed In View" Quick Select, then click "Print Selected Labels".',
      'On the label screen, choose "Thermal (4x6" Sticker)" for thermal label printers OR "Standard A4 (Paper)" for regular printers, then click "Print Label".',
      'In Chrome Print dialog, enable "Background graphics" so black courier badges print sharply. Bulk labels automatically sort Oldest → Newest.',
      'To export an Excel/courier dispatch sheet, click "EXPORT CSV MANIFEST" at the top right of Orders.',
    ],
    tip: 'Labels automatically hide prices and print FROM address, TO address, bordered PINCODE, packed items (Size/Color/Qty), and a scanner-grade CODE128 barcode.',
    action: { label: 'Open Orders & Labels', href: '/admin/orders' },
    keywords: [
      'label',
      'labels',
      'shipping label',
      'packing label',
      'print',
      'thermal',
      '4x6',
      'a4',
      'barcode',
      'csv',
      'manifest',
      'export',
      'dispatch',
      'invoice',
      'bulk print',
    ],
    relatedPages: ['/admin/orders'],
  },
  {
    id: 'cancel-refund-order',
    title: 'How to Cancel or Refund an Order Safely',
    category: 'Orders & Payments',
    summary:
      'Cancel orders properly and follow the Razorpay verification rule before issuing refunds.',
    steps: [
      'First verify payment status in Razorpay Dashboard (search by Payment ID or customer phone/email) to confirm Captured status and Bank RRN.',
      'If refunding an online payment, initiate the refund inside Razorpay Dashboard — the webhook automatically marks the order Refunded and emails the customer.',
      'In Admin Orders (/admin/orders), you can also change Order Status to "Cancelled" or "Refunded" via the inline dropdown (marking Refunded automatically syncs Payment Status to Refunded).',
      'Cancelled and Refunded orders are automatically excluded from Dashboard Verified Revenue and blocked from label printing.',
    ],
    action: { label: 'Open Orders', href: '/admin/orders' },
    keywords: [
      'cancel',
      'cancelled',
      'refund',
      'refunded',
      'return order',
      'rrn',
      'money back',
    ],
    relatedPages: ['/admin/orders'],
  },
  {
    id: 'coupons-discounts',
    title: 'How to Create & Manage Discount Coupons / Promo Codes',
    category: 'Coupons',
    summary:
      'Create percentage or flat ₹ promo codes with minimum order value, max cap, expiry date, and usage limits.',
    steps: [
      'Open Coupons (/admin/coupons) from the left sidebar.',
      'Click "+ Create Coupon" and enter the Promo Code (e.g. WELCOME10 or ADYORA200).',
      'Choose Discount Type (Percentage % or Fixed ₹), Discount Amount, Minimum Order Value, optional Maximum Discount Cap, Expiry Date, and Usage Limit.',
      'Toggle Active ON and save — customers can apply it directly at Checkout (validated securely server-side).',
    ],
    action: { label: 'Open Coupons Manager', href: '/admin/coupons' },
    keywords: [
      'coupon',
      'coupons',
      'promo',
      'promo code',
      'voucher',
      'discount code',
      'offer code',
      'create coupon',
    ],
    relatedPages: ['/admin/coupons'],
  },
  {
    id: 'customers-management',
    title: 'How to View Customers, Addresses & Order History',
    category: 'Customers',
    summary:
      'Search registered customers, inspect saved shipping addresses, review order history, or suspend accounts.',
    steps: [
      'Open Customers (/admin/customers) from the left sidebar.',
      'Use the search bar to look up a customer by name, email, or phone number.',
      'Click on a customer to inspect their saved delivery addresses and complete order history.',
    ],
    action: { label: 'Open Customers Directory', href: '/admin/customers' },
    keywords: [
      'customer',
      'customers',
      'user',
      'users',
      'buyer',
      'buyers',
      'address',
      'customer details',
      'account',
    ],
    relatedPages: ['/admin/customers'],
  },
  {
    id: 'pages-policies',
    title: 'How to Edit Shipping Policy, Return Policy, Contact Us, About Us & FAQs',
    category: 'Pages & Policies',
    summary:
      'Edit any legal policy or store info page without touching code.',
    steps: [
      'Open Pages & Policies (/admin/pages) from the left sidebar.',
      'Select the page you want to edit (Shipping Policy, Return Policy, Privacy Policy, Terms & Conditions, About Us, Contact Us, or FAQs).',
      'Update the Title, Content, and SEO fields, keep Published checked, and click Save.',
      'Footer links automatically serve the updated content immediately.',
    ],
    action: { label: 'Open Pages & Policies CMS', href: '/admin/pages' },
    keywords: [
      'policy',
      'policies',
      'shipping policy',
      'return policy',
      'privacy policy',
      'terms',
      'about us',
      'contact us',
      'faq',
      'faqs',
      'cms page',
      'edit page',
    ],
    relatedPages: ['/admin/pages'],
  },
  {
    id: 'dashboard-analytics',
    title: 'How Dashboard Revenue, Orders & IST Dates Work',
    category: 'Dashboard',
    summary:
      'Understand Verified Revenue, Paid Orders, Units Sold, Top Products, Repeat Buyers, and IST timezone filtering.',
    steps: [
      'Open Dashboard (/admin) from the left sidebar.',
      'Verified Revenue, Paid Orders, Units Sold, Top Products, and Repeat Buyers count ONLY verified PAID and non-cancelled/non-refunded orders.',
      'Today, Yesterday, and Last 7 Days strictly follow Indian Standard Time (IST — Asia/Kolkata 12:00 AM).',
      'All-Time Verified Revenue on Dashboard matches the Verified Paid summary on Orders (/admin/orders) to the exact rupee.',
    ],
    action: { label: 'Open Admin Dashboard', href: '/admin' },
    keywords: [
      'dashboard',
      'analytics',
      'revenue',
      'sales',
      'report',
      'today sales',
      'ist',
      'repeat buyer',
      'top products',
      'profit',
      'stats',
    ],
    relatedPages: ['/admin'],
  },
];

/** Levenshtein edit distance for typo-tolerant matching (e.g. "deliuevry" -> "delivery", "colur" -> "color") */
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[b.length];
}

const STOP_WORDS = new Set([
  'how',
  'to',
  'the',
  'a',
  'an',
  'in',
  'on',
  'for',
  'of',
  'my',
  'can',
  'i',
  'do',
  'is',
  'are',
  'we',
  'please',
  'bro',
  'sir',
  'want',
  'need',
  'where',
  'what',
  'about',
  'and',
  'or',
  'with',
  'this',
  'that',
  'here',
  'there',
  'from',
  'all',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

export interface AssistantSearchResult {
  best: AdminHelpArticle | null;
  related: AdminHelpArticle[];
  confidence: number;
}

/**
 * Typo-tolerant semantic keyword matcher across all ADYORA Admin workflows.
 */
export function findAdminHelpMatches(query: string): AssistantSearchResult {
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) {
    return { best: null, related: [], confidence: 0 };
  }

  const queryTokens = tokenize(cleanQuery);

  const scored = ADMIN_HELP_ARTICLES.map((article) => {
    let score = 0;

    // 1. Exact phrase match in keywords or title (highest weight)
    for (const kw of article.keywords) {
      if (cleanQuery.includes(kw)) {
        score += kw.includes(' ') ? 12 : 7;
      } else if (kw.includes(cleanQuery) && cleanQuery.length >= 4) {
        score += 6;
      }
    }

    if (article.title.toLowerCase().includes(cleanQuery) && cleanQuery.length >= 4) {
      score += 8;
    }

    // 2. Token + fuzzy Levenshtein matching (handles typos like "deliuevry", "colur", "bnner", "prpduct")
    const articleVocab = Array.from(
      new Set([
        ...tokenize(article.title),
        ...tokenize(article.category),
        ...tokenize(article.summary),
        ...article.keywords.flatMap((k) => tokenize(k)),
      ])
    );

    for (const qt of queryTokens) {
      let bestTokenScore = 0;
      for (const av of articleVocab) {
        if (qt === av) {
          bestTokenScore = Math.max(bestTokenScore, 5);
          break;
        }
        if (qt.length >= 4 && (av.startsWith(qt) || qt.startsWith(av))) {
          bestTokenScore = Math.max(bestTokenScore, 3.5);
        } else if (qt.length >= 4 && av.length >= 4) {
          const dist = levenshtein(qt, av);
          const maxAllowed = qt.length >= 6 ? 2 : 1;
          if (dist <= maxAllowed) {
            bestTokenScore = Math.max(bestTokenScore, dist === 1 ? 3.5 : 2.5);
          }
        }
      }
      score += bestTokenScore;
    }

    return { article, score };
  })
    .filter((item) => item.score >= 3)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return { best: null, related: [], confidence: 0 };
  }

  return {
    best: scored[0].article,
    related: scored.slice(1, 4).map((s) => s.article),
    confidence: scored[0].score,
  };
}

/**
 * Returns contextual quick-help prompts tailored to the admin page currently being viewed.
 */
export function getContextualQuickPrompts(pathname: string): Array<{
  label: string;
  query: string;
}> {
  if (pathname.startsWith('/admin/products')) {
    return [
      { label: 'Bulk Paste Products', query: 'how to bulk paste multiple products' },
      { label: 'Change Price / MRP', query: 'change product price discount' },
      { label: 'Edit Size & Colour', query: 'change size color variants' },
      { label: 'Upload / Reorder Photos', query: 'upload reorder product images' },
    ];
  }
  if (pathname.startsWith('/admin/orders')) {
    return [
      { label: 'UPI Paid Still Pending', query: 'customer paid upi pending sync' },
      { label: 'Print 4x6 / A4 Labels', query: 'print thermal shipping label csv' },
      { label: 'Add Courier & Tracking', query: 'add tracking number courier shipped' },
      { label: 'Cancel / Refund Order', query: 'how to cancel refund order' },
    ];
  }
  if (pathname.startsWith('/admin/homepage')) {
    return [
      { label: 'Change Hero Banner', query: 'change hero banner image' },
      { label: 'Edit Announcement Bar', query: 'edit announcement bar text' },
      { label: 'Add / Edit Categories', query: 'add edit categories' },
      { label: 'Delivery Charge Settings', query: 'change delivery charge free shipping' },
    ];
  }
  if (pathname.startsWith('/admin/settings')) {
    return [
      { label: 'Delivery Charge & Free Limit', query: 'set delivery charge free shipping limit' },
      { label: 'Store Address for Labels', query: 'change store address from address settings' },
      { label: 'Maintenance Mode / SEO', query: 'maintenance mode favicon seo settings' },
      { label: 'Edit Footer Links', query: 'edit footer whatsapp instagram' },
    ];
  }
  return [
    { label: 'Add / Bulk Products', query: 'how to bulk paste products' },
    { label: 'Change Banner Image', query: 'change hero banner image' },
    { label: 'Delivery Charge & Free Limit', query: 'set delivery charge free shipping limit' },
    { label: 'Print Labels & Sync UPI', query: 'print thermal label sync upi payments' },
    { label: 'Edit Price / Size / Colour', query: 'change price size color variants' },
    { label: 'Create Coupon / Policies', query: 'create coupon discount code' },
  ];
}
