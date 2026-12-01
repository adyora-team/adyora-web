import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StorefrontShell } from '@/components/storefront/StorefrontShell';
import { getPublishedPageBySlug } from '@/lib/cms';

const DEFAULT_PAGE_FALLBACKS: Record<
  string,
  { title: string; content: string }
> = {
  'about-us': {
    title: 'About Us',
    content:
      '<h2>About ADYORA</h2><p>ADYORA is a contemporary streetwear and fashion brand defined by clean silhouettes, heavyweight fabrics, and modern urban utility.</p>',
  },
  'contact-us': {
    title: 'Contact Us',
    content:
      '<h2>Contact ADYORA</h2><p>For order assistance, sizing queries, or press inquiries, reach out to our customer support team via email or WhatsApp.</p>',
  },
  faqs: {
    title: 'Frequently Asked Questions',
    content:
      '<h2>FAQs</h2><p>Orders are dispatched within 24–48 hours with real-time courier tracking. Prepaid orders qualify for free shipping.</p>',
  },
  'shipping-policy': {
    title: 'Shipping Policy',
    content: `
      <p>We currently offer shipping across India, subject to service availability at your PIN code.</p>

      <h3>2. Order Processing Time</h3>
      <ul>
        <li>Orders are generally processed within 1–3 business days after confirmation.</li>
        <li>Orders placed on Sundays or public holidays will be processed on the next working day.</li>
        <li>During sales, festive seasons or special promotions, processing may take additional time.</li>
      </ul>

      <h3>3. Delivery Time</h3>
      <ul>
        <li><strong>Kerala:</strong> Approximately 2–5 business days.</li>
        <li><strong>Other parts of India:</strong> Approximately 4–8 business days.</li>
        <li><strong>Remote locations:</strong> Delivery may take additional time.</li>
      </ul>

      <h3>4. Shipping Charges</h3>
      <ul>
        <li>Shipping charges, if applicable, will be displayed at checkout before payment.</li>
        <li>Any applicable free-shipping offers will be mentioned on our website.</li>
        <li>No hidden shipping charges will be added after order confirmation.</li>
      </ul>

      <h3>5. Order Tracking</h3>
      <p>Once your order has been shipped, you will receive tracking details through SMS, WhatsApp or email, depending on availability.</p>
      <p>You can use these details to track your order until it reaches you.</p>

      <h3>6. Damaged, Defective or Incorrect Products</h3>
      <p>If you receive a damaged, defective or incorrect product, please contact us within 48 hours of delivery.</p>
      <p>Please share:</p>
      <ul>
        <li>Your order ID.</li>
        <li>Clear photographs or an unboxing video of the package and product.</li>
        <li>A brief description of the issue.</li>
      </ul>
      <p>Our team will review your complaint and assist you according to our Return and Refund Policy.</p>

      <h3>9. Contact Us</h3>
      <p>For any questions regarding shipping or delivery, please contact us:</p>
      <p>
        <strong>Brand:</strong> ADYORA Clothing<br />
        <strong>Email:</strong> <a href="mailto:adyoraclothing.in@gmail.com">adyoraclothing.in@gmail.com</a><br />
        <strong>Phone / WhatsApp:</strong> <a href="tel:9037671877">9037671877</a>, <a href="tel:9846416522">9846416522</a><br />
        <strong>Website:</strong> <a href="https://www.adyoraclothing.in">https://www.adyoraclothing.in</a>
      </p>
    `.trim(),
  },
  'return-policy': {
    title: 'Return & Exchange Policy',
    content:
      '<h2>Return Policy</h2><p>We offer a hassle-free 7-day return and size exchange window on unworn items with original tags intact.</p>',
  },
  'privacy-policy': {
    title: 'Privacy Policy',
    content:
      '<h2>Privacy Policy</h2><p>ADYORA respects your privacy and protects all customer data with strict encryption and access controls.</p>',
  },
  'terms-and-conditions': {
    title: 'Terms and Conditions',
    content:
      '<h2>Terms & Conditions</h2><p>By using the ADYORA website and placing an order, you agree to our standard terms of service and conditions of sale.</p>',
  },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPublishedPageBySlug(slug);
  const fallback = DEFAULT_PAGE_FALLBACKS[slug];
  if (!page && !fallback) {
    return { title: 'Page Not Found' };
  }
  return {
    title: page?.seo_title || page?.title || fallback?.title,
    description: page?.seo_description || undefined,
  };
}

export default async function CmsContentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = await getPublishedPageBySlug(slug);
  const fallback = DEFAULT_PAGE_FALLBACKS[slug];

  if (!page && !fallback) {
    notFound();
  }

  const title = page?.title || fallback.title;
  const htmlContent = page?.content || fallback.content;

  return (
    <StorefrontShell>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8 md:py-16">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.25em] text-[#0066FF]">
          ADYORA INFORMATION
        </p>
        <h1 className="mt-2 text-2xl sm:text-4xl font-black uppercase tracking-tight text-[#080808]">
          {title}
        </h1>
        <div className="mt-3 h-[2px] w-10 bg-[#080808]" />
        <div
          className="prose prose-sm mt-8 max-w-none text-xs sm:text-sm leading-relaxed text-neutral-700 [&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-black [&_h2]:uppercase [&_h2]:text-[#080808] [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-sm sm:[&_h3]:text-base [&_h3]:font-black [&_h3]:uppercase [&_h3]:text-[#080808] [&_p]:mb-4 [&_ul]:mb-5 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_li]:text-neutral-700 [&_a]:text-[#0066FF] [&_a]:underline [&_a]:font-medium hover:[&_a]:text-[#080808]"
          dangerouslySetInnerHTML={{ __html: htmlContent }}
        />
      </div>
    </StorefrontShell>
  );
}

