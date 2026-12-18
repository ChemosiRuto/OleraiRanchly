import { getSiteOrigin, getSiteUrl } from './siteUrl';

export const PRIVATE_NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'private, no-store, max-age=0',
};

const PREVIEW_HOST_RE = /^olerai-ranchly(?:-[a-z0-9-]+)?\.vercel\.app$/i;
const RASTER_DATA_URL_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i;
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;

/**
 * Validates that a redirect target is strictly a relative same-origin path.
 * Blocks protocol-relative URLs (`//evil.com`), backslash tricks (`/\evil.com`),
 * embedded schemes (`https://...`), and control characters.
 */
export function sanitizeInternalRedirectPath(
  value: string | null | undefined,
  fallback = '/portal',
): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return fallback;
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback;
  if (trimmed.includes('\\') || CONTROL_CHARS_RE.test(trimmed)) return fallback;

  try {
    const parsed = new URL(trimmed, 'https://olerai.invalid');
    if (parsed.origin !== 'https://olerai.invalid') return fallback;
    if (!parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

function isTrustedHost(host: string): boolean {
  const normalized = host.trim().toLowerCase();
  if (!normalized || normalized.includes('/') || normalized.includes('@') || /\s/.test(normalized)) {
    return false;
  }
  const siteHost = getSiteUrl().host.toLowerCase();
  if (normalized === siteHost || normalized === 'olerai-ranchly.vercel.app') {
    return true;
  }
  if (PREVIEW_HOST_RE.test(normalized)) {
    return true;
  }
  if (process.env.NODE_ENV === 'development') {
    if (
      normalized === 'localhost' ||
      normalized.startsWith('localhost:') ||
      normalized === '127.0.0.1' ||
      normalized.startsWith('127.0.0.1:')
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Resolves a safe public origin for server-side redirects and auth email callbacks.
 * Never trusts arbitrary `x-forwarded-host` or `x-forwarded-proto` headers.
 */
export function resolveSafeRequestOrigin(request: Request): string {
  try {
    const requestUrl = new URL(request.url);
    if (process.env.NODE_ENV === 'development') {
      return requestUrl.origin;
    }

    const rawForwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    if (rawForwardedHost && isTrustedHost(rawForwardedHost)) {
      return `https://${rawForwardedHost.toLowerCase()}`;
    }

    if (isTrustedHost(requestUrl.host)) {
      return `https://${requestUrl.host.toLowerCase()}`;
    }
  } catch {
    // Fall back to configured canonical site origin below
  }

  return getSiteOrigin();
}

/**
 * Validates browser `Sec-Fetch-Site` and `Origin` headers on mutating endpoints
 * to prevent cross-site request forgery (CSRF).
 */
export function verifySameOrigin(
  request: Request,
): { ok: true } | { ok: false; reason: string } {
  const fetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (fetchSite === 'cross-site') {
    return { ok: false, reason: 'Cross-site requests are not allowed.' };
  }

  const originHeader = request.headers.get('origin')?.trim();
  if (!originHeader) {
    return { ok: true };
  }

  try {
    const parsedOrigin = new URL(originHeader);
    const isHttps = parsedOrigin.protocol === 'https:';
    const isDevHttp = process.env.NODE_ENV === 'development' && parsedOrigin.protocol === 'http:';
    if (!isHttps && !isDevHttp) {
      return { ok: false, reason: 'Invalid request origin protocol.' };
    }

    const requestHost = new URL(request.url).host.toLowerCase();
    const originHost = parsedOrigin.host.toLowerCase();
    if (originHost === requestHost || isTrustedHost(originHost)) {
      return { ok: true };
    }
  } catch {
    return { ok: false, reason: 'Malformed request origin.' };
  }

  return { ok: false, reason: 'Cross-origin request blocked.' };
}

function getAllowedSupabaseHost(): string | null {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Validates user-supplied image URLs before rendering them in `<img src>` across users.
 * Allows only local relative paths, project Supabase Storage URLs, or raster base64 data URIs.
 * Blocks `data:image/svg+xml`, `javascript:`, `http:`, and arbitrary external tracking pixels.
 */
export function sanitizeImageUrl(url: string | null | undefined): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 3_000_000 || CONTROL_CHARS_RE.test(trimmed)) {
    return null;
  }

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('\\')) return null;
    return trimmed;
  }

  if (trimmed.startsWith('data:')) {
    return RASTER_DATA_URL_RE.test(trimmed) ? trimmed : null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.host.toLowerCase();
    const allowedSupabaseHost = getAllowedSupabaseHost();
    const matchesSupabaseHost = allowedSupabaseHost
      ? host === allowedSupabaseHost
      : host.endsWith('.supabase.co');

    if (matchesSupabaseHost && parsed.pathname.startsWith('/storage/v1/object/')) {
      return parsed.toString();
    }
  } catch {
    return null;
  }

  return null;
}

export function getClientIp(request: Request): string {
  const vercelIp = request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  if (vercelIp) return vercelIp;
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded;
  return 'unknown';
}

type RateBucket = { count: number; resetAt: number };
const rateBuckets = new Map<string, RateBucket>();
const MAX_RATE_BUCKETS = 10_000;

/**
 * Lightweight per-instance sliding/fixed-window rate limiter used as defense-in-depth
 * alongside edge rate limiting in Vercel Firewall.
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
): { allowed: boolean; retryAfterSeconds: number; remaining: number } {
  const now = Date.now();
  if (rateBuckets.size >= MAX_RATE_BUCKETS) {
    for (const [bucketKey, bucket] of rateBuckets.entries()) {
      if (bucket.resetAt <= now) {
        rateBuckets.delete(bucketKey);
      }
    }
    if (rateBuckets.size >= MAX_RATE_BUCKETS) {
      rateBuckets.clear();
    }
  }

  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      retryAfterSeconds: Math.ceil(windowMs / 1000),
      remaining: Math.max(0, maxRequests - 1),
    };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      remaining: 0,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    remaining: Math.max(0, maxRequests - existing.count),
  };
}
