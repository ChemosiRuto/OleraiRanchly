import type { MetadataRoute } from 'next';
import { getSiteOrigin } from '@/lib/siteUrl';

export default function robots(): MetadataRoute.Robots {
  const origin = getSiteOrigin();

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/login', '/privacy', '/terms', '/account-deletion'],
        disallow: ['/dashboard/', '/portal', '/billing', '/api/', '/account/', '/auth/', '/offline'],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
