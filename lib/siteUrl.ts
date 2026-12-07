/**
 * Resolves the canonical public origin for metadata, sitemaps, and robots.txt.
 * Works automatically on Vercel Production, Vercel Preview, custom domains, and localhost.
 */
export function getSiteOrigin(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) {
    const normalized = explicit.startsWith('http://') || explicit.startsWith('https://')
      ? explicit
      : `https://${explicit}`;
    return normalized.replace(/\/+$/, '');
  }

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return `https://${vercelProd.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }

  const vercelPreview = process.env.VERCEL_URL?.trim();
  if (vercelPreview) {
    return `https://${vercelPreview.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }

  return 'http://localhost:3000';
}

export function getSiteUrl(): URL {
  return new URL(getSiteOrigin());
}
