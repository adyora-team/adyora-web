import type { Metadata, Viewport } from 'next';
import './globals.css';
import { StoreProvider } from '@/components/storefront/StoreContext';
import { PreloaderIntro } from '@/components/storefront/PreloaderIntro';
import { getWebsiteSettings } from '@/lib/cms';
import {
  OFFICIAL_ADYORA_LOGO_URL,
  getOgOptimizedCloudinaryUrl,
} from '@/lib/cloudinary';

const CANONICAL_SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://adyoraclothing.in'
).replace(/\/$/, '');

export const viewport: Viewport = {
  themeColor: '#080808',
  width: 'device-width',
  initialScale: 1,
};

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getWebsiteSettings();
  const siteName = settings.site_name || 'ADYORA';
  const title =
    settings.default_seo_title ||
    'ADYORA — Premium Contemporary Streetwear & Fashion';
  const description =
    settings.default_seo_description ||
    'Clean fits. Better days. Explore the latest contemporary streetwear collection from ADYORA Clothing across India.';

  const ogImageUrl = getOgOptimizedCloudinaryUrl(
    settings.og_image_url || OFFICIAL_ADYORA_LOGO_URL
  );

  return {
    metadataBase: new URL(CANONICAL_SITE_URL),
    title: {
      default: title,
      template: `%s | ${siteName}`,
    },
    description,
    keywords: [
      'ADYORA',
      'ADYORA Clothing',
      'contemporary streetwear India',
      'oversized tees',
      'mens streetwear',
      'linen shirts India',
      'Kerala streetwear brand',
    ],
    alternates: {
      canonical: '/',
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    icons: settings.favicon_url
      ? {
          icon: [
            { url: settings.favicon_url },
            { url: '/icon', type: 'image/png', sizes: '32x32' },
          ],
          apple: [{ url: '/apple-icon', sizes: '180x180', type: 'image/png' }],
          shortcut: settings.favicon_url,
        }
      : {
          icon: [{ url: '/icon', type: 'image/png', sizes: '32x32' }],
          apple: [{ url: '/apple-icon', sizes: '180x180', type: 'image/png' }],
          shortcut: '/icon',
        },
    openGraph: {
      type: 'website',
      locale: 'en_IN',
      url: CANONICAL_SITE_URL,
      siteName,
      title,
      description,
      images: ogImageUrl
        ? [
            {
              url: ogImageUrl,
              width: 1000,
              alt: `${siteName} — Contemporary Streetwear`,
            },
          ]
        : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ogImageUrl ? [ogImageUrl] : undefined,
    },
  };
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const orgSchema = {
    '@context': 'https://schema.org',
    '@type': 'ClothingStore',
    name: 'ADYORA Clothing',
    url: CANONICAL_SITE_URL,
    logo: OFFICIAL_ADYORA_LOGO_URL,
    email: 'adyoraclothing.in@gmail.com',
    telephone: '+91-9037671877',
    address: {
      '@type': 'PostalAddress',
      addressRegion: 'Kerala',
      addressCountry: 'IN',
    },
  };

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Instant pre-paint check: guarantees 0ms flash of website before loader on return visits and skips on /admin */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(window.location.pathname.startsWith('/admin')||sessionStorage.getItem('adyora_intro_seen')){document.documentElement.classList.add('intro-already-seen');}}catch(e){}`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgSchema) }}
        />
      </head>
      <body className="min-h-screen bg-white font-sans text-[#080808] antialiased">
        <StoreProvider>
          <PreloaderIntro />
          {children}
        </StoreProvider>
      </body>
    </html>
  );
}
