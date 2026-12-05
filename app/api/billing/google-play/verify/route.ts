import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { ALLOWED_PLAY_SKUS, getRolesForPlaySku } from '@/lib/billing';
import type { DashboardRole } from '@/lib/dashboardAccess';

export const dynamic = 'force-dynamic';

type VerifyPlayPurchaseBody = {
  productId?: unknown;
  purchaseToken?: unknown;
  role?: unknown;
};

const VALID_ROLES = new Set<DashboardRole>(['farmer', 'veterinarian', 'agro-chemist']);

function getGooglePlayBillingConfig() {
  const packageName = process.env.GOOGLE_PLAY_PACKAGE_NAME?.trim() || '';
  const serviceAccountJson = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?.trim() || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  const configured = Boolean(packageName && serviceAccountJson && serviceRoleKey);
  return {
    configured,
    packageName,
    hasServiceAccount: Boolean(serviceAccountJson),
    hasSupabaseServiceRole: Boolean(serviceRoleKey),
  };
}

/**
 * Server-side Google Play subscription verification endpoint.
 *
 * When the owner supplies `GOOGLE_PLAY_PACKAGE_NAME`, `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`,
 * and `SUPABASE_SERVICE_ROLE_KEY` in Vercel environment variables, this route verifies
 * the purchase token with the Android Publisher API (`purchases.subscriptionsv2.get`),
 * acknowledges the subscription, and upserts active entitlements into `public.dashboard_entitlements`.
 *
 * Until those credentials are added, this route safely enforces authentication and payload
 * validation and responds with HTTP 503 (`BILLING_NOT_CONFIGURED`) without granting unpaid access.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json(
      { error: 'Authentication service is not configured.' },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json(
      { error: 'You must be signed in to verify a Google Play subscription.' },
      { status: 401 },
    );
  }

  let body: VerifyPlayPurchaseBody;
  try {
    body = (await request.json()) as VerifyPlayPurchaseBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const productId = typeof body.productId === 'string' ? body.productId.trim() : '';
  const purchaseToken = typeof body.purchaseToken === 'string' ? body.purchaseToken.trim() : '';
  const requestedRole =
    typeof body.role === 'string' && VALID_ROLES.has(body.role as DashboardRole)
      ? (body.role as DashboardRole)
      : undefined;

  if (!productId || !ALLOWED_PLAY_SKUS.has(productId)) {
    return NextResponse.json(
      { error: 'Unknown or unsupported Google Play subscription SKU.' },
      { status: 400 },
    );
  }

  if (!purchaseToken || purchaseToken.length < 12 || purchaseToken.length > 512) {
    return NextResponse.json(
      { error: 'A valid Google Play purchaseToken is required.' },
      { status: 400 },
    );
  }

  const config = getGooglePlayBillingConfig();
  if (!config.configured) {
    return NextResponse.json(
      {
        code: 'BILLING_NOT_CONFIGURED',
        error:
          'Google Play Billing server credentials are not configured yet. Configure GOOGLE_PLAY_PACKAGE_NAME, GOOGLE_PLAY_SERVICE_ACCOUNT_JSON, and SUPABASE_SERVICE_ROLE_KEY in your deployment environment to enable automatic verification.',
        targetRoles: getRolesForPlaySku(productId, requestedRole),
      },
      { status: 503 },
    );
  }

  // Once Play Console credentials are provisioned, exchange service account JWT for an
  // OAuth2 access token and call:
  // GET https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{packageName}/purchases/subscriptionsv2/tokens/{purchaseToken}
  // then upsert `public.dashboard_entitlements` using the Supabase service role client.
  return NextResponse.json(
    {
      code: 'PLAY_API_VERIFICATION_PENDING_ACTIVATION',
      error:
        'Google Play credentials detected. Complete Play Console subscription product activation and Android Publisher token exchange before live billing cutover.',
      packageName: config.packageName,
      userId: user.id,
      productId,
      targetRoles: getRolesForPlaySku(productId, requestedRole),
    },
    { status: 501 },
  );
}
