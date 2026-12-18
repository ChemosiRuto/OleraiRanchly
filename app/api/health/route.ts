import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { getPaybillPublicConfig } from '@/lib/billing';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

function extractSupabaseProjectRef(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const host = new URL(url).hostname;
    const match = /^([a-z0-9-]+)\.supabase\.co$/i.exec(host);
    return match ? match[1] : host;
  } catch {
    return null;
  }
}

function isAuthorizedDiagnostics(request: NextRequest): boolean {
  const expected = process.env.HEALTHCHECK_SECRET?.trim();
  const provided = request.headers.get('x-health-secret')?.trim();
  if (!expected || !provided || expected.length !== provided.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
  } catch {
    return false;
  }
}

/**
 * Lightweight deployment health probe. Public callers receive only minimal ok/status/timestamp;
 * detailed environment checks require the optional `HEALTHCHECK_SECRET` header.
 */
export async function GET(request: NextRequest) {
  const publicConfig = getSupabasePublicConfig();
  const supabasePublic = Boolean(publicConfig);
  const basePayload = {
    ok: supabasePublic,
    status: supabasePublic ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
  };

  if (!isAuthorizedDiagnostics(request)) {
    return NextResponse.json(basePayload, {
      status: supabasePublic ? 200 : 503,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  }

  return NextResponse.json(
    {
      ...basePayload,
      service: 'olerai-ranchly',
      environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
      supabaseProjectRef: extractSupabaseProjectRef(publicConfig?.url),
      checks: {
        supabasePublic,
        supabaseAdmin: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
        paybillConfigured: getPaybillPublicConfig().isLive,
        emailDelivery: Boolean(process.env.RESEND_API_KEY?.trim()),
      },
    },
    {
      status: supabasePublic ? 200 : 503,
      headers: { 'Cache-Control': 'private, no-store, max-age=0' },
    },
  );
}
