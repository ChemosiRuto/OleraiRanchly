import { NextResponse } from 'next/server';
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

/**
 * Lightweight deployment health & configuration readiness probe for Vercel.
 * Returns only non-sensitive boolean status flags and the public project ref — never exposes secrets.
 */
export async function GET() {
  const publicConfig = getSupabasePublicConfig();
  const supabasePublic = Boolean(publicConfig);
  const supabaseAdmin = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
  const emailDelivery = Boolean(process.env.RESEND_API_KEY?.trim());
  const paybillConfigured = getPaybillPublicConfig().isLive;
  const supabaseProjectRef = extractSupabaseProjectRef(publicConfig?.url);

  return NextResponse.json(
    {
      ok: supabasePublic,
      service: 'olerai-ranchly',
      environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
      billingModel: 'web-managed-consumption-only-android',
      supabaseProjectRef,
      timestamp: new Date().toISOString(),
      checks: {
        supabasePublic,
        supabaseAdmin,
        paybillConfigured,
        emailDelivery,
      },
    },
    {
      status: supabasePublic ? 200 : 503,
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    },
  );
}
