import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ADYORA — Contemporary Streetwear & Fashion',
    short_name: 'ADYORA',
    description:
      'Clean fits. Better days. Explore premium contemporary streetwear, shirts, tees, linen, jeans, and jackets from ADYORA.',
    start_url: '/',
    display: 'standalone',
    background_color: '#080808',
    theme_color: '#080808',
    icons: [
      {
        src: '/icon',
        sizes: '32x32',
        type: 'image/png',
      },
      {
        src: '/apple-icon',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  };
}
