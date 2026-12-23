import { NextResponse, type NextRequest } from 'next/server';
import { ANDROID_APP_COOKIE, isAndroidAppRequest } from '@/lib/appMode';
import {
  buildPaybillAccountReference,
  calculatePlanPriceKsh,
  getBankTransferPublicConfig,
  getCyclePeriodDays,
  getPaybillPublicConfig,
  normalizeBillingCycle,
  normalizeDashboardRoles,
  normalizePaymentChannel,
} from '@/lib/billing';
import type { DashboardRole } from '@/lib/dashboardAccess';
import {
  PRIVATE_NO_STORE_HEADERS,
  checkRateLimit,
  verifySameOrigin,
} from '@/lib/security';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const MPESA_RECEIPT_RE = /^[A-Z0-9]{8,16}$/;
const BANK_REF_RE = /^[A-Z0-9\-/]{6,32}$/;
const PHONE_RE = /^(?:\+?254|0)[17]\d{8}$/;

const CLAIM_SELECT_V2 =
  'id, account_reference, payment_channel, paybill_number, billing_cycle, selected_roles, mpesa_receipt, payer_phone, amount_ksh, period_days, status, kra_etims_invoice_no, submitted_at, verified_at';
const CLAIM_SELECT_LEGACY =
  'id, account_reference, payment_channel, paybill_number, selected_roles, mpesa_receipt, payer_phone, amount_ksh, period_days, status, kra_etims_invoice_no, submitted_at, verified_at';

function jsonNoStore(body: unknown, status: number, extraHeaders?: Record<string, string>) {
  return NextResponse.json(body, {
    status,
    headers: { ...PRIVATE_NO_STORE_HEADERS, Pragma: 'no-cache', ...extraHeaders },
  });
}

function blockIfAndroidApp(request: NextRequest): NextResponse | null {
  const isAndroid = isAndroidAppRequest({
    cookieValue: request.cookies.get(ANDROID_APP_COOKIE)?.value,
    sourceParam: request.nextUrl.searchParams.get('source'),
    requestedWith: request.headers.get('x-requested-with'),
    referer: request.headers.get('referer'),
    userAgent: request.headers.get('user-agent'),
  });

  if (isAndroid) {
    return jsonNoStore({ error: 'Billing is not available in this Android app.' }, 403);
  }

  return null;
}

export async function GET(request: NextRequest) {
  const androidBlock = blockIfAndroidApp(request);
  if (androidBlock) return androidBlock;

  if (!getSupabasePublicConfig()) {
    return jsonNoStore({ error: 'Authentication service unavailable.' }, 503);
  }

  const supabase = await createClient();
  if (!supabase) {
    return jsonNoStore({ error: 'Authentication service unavailable.' }, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return jsonNoStore({ error: 'Sign in required.' }, 401);
  }

  const res = await supabase
    .from('subscription_payment_claims')
    .select(CLAIM_SELECT_V2)
    .eq('owner_id', user.id)
    .order('submitted_at', { ascending: false })
    .limit(20);

  if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
    const legacy = await supabase
      .from('subscription_payment_claims')
      .select(CLAIM_SELECT_LEGACY)
      .eq('owner_id', user.id)
      .order('submitted_at', { ascending: false })
      .limit(20);
    if (legacy.error) {
      return jsonNoStore({ error: 'Could not load payment history.' }, 500);
    }
    return jsonNoStore({ claims: legacy.data ?? [], tableReady: true }, 200);
  }

  if (res.error) {
    if (res.error.code === '42P01' || res.error.code === 'PGRST205') {
      return jsonNoStore({ claims: [], tableReady: false }, 200);
    }
    return jsonNoStore({ error: 'Could not load payment history.' }, 500);
  }

  return jsonNoStore({ claims: res.data ?? [], tableReady: true }, 200);
}

export async function POST(request: NextRequest) {
  const originCheck = verifySameOrigin(request);
  if (!originCheck.ok) {
    return jsonNoStore({ error: originCheck.reason }, 403);
  }

  const androidBlock = blockIfAndroidApp(request);
  if (androidBlock) return androidBlock;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonNoStore({ error: 'Invalid request payload.' }, 400);
  }

  const billingCycle = normalizeBillingCycle(body.billingCycle);
  const paymentChannel = normalizePaymentChannel(body.paymentChannel);
  const paybillConfig = getPaybillPublicConfig();
  const bankConfig = getBankTransferPublicConfig();

  if (paymentChannel === 'mpesa_paybill' && (!paybillConfig.isLive || !paybillConfig.paybillNumber)) {
    return jsonNoStore(
      {
        error:
          'OleraiRanchly is in Pre-Launch Mode while official M-Pesa Paybill onboarding completes. No payment is required yet.',
      },
      503,
    );
  }

  if (paymentChannel === 'bank_pesalink' && (!bankConfig.isLive || !bankConfig.accountNumber)) {
    return jsonNoStore(
      {
        error:
          'Direct Bank / PesaLink settlement details are being finalized. Use M-Pesa Paybill or check back once Bank transfer is active.',
      },
      503,
    );
  }

  if (!getSupabasePublicConfig()) {
    return jsonNoStore({ error: 'Authentication service unavailable.' }, 503);
  }

  const supabase = await createClient();
  if (!supabase) {
    return jsonNoStore({ error: 'Authentication service unavailable.' }, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return jsonNoStore({ error: 'Sign in required.' }, 401);
  }

  const rate = checkRateLimit(`paybill-claim:user:${user.id}`, 5, 60 * 60 * 1000);
  if (!rate.allowed) {
    return jsonNoStore(
      { error: 'Too many payment claims submitted recently. Please wait before trying again.' },
      429,
      { 'Retry-After': String(rate.retryAfterSeconds) },
    );
  }

  // Cap concurrent pending claims per user to prevent manual verification queue flooding
  const { count: pendingCount } = await supabase
    .from('subscription_payment_claims')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', user.id)
    .eq('status', 'pending_verification');
  if (typeof pendingCount === 'number' && pendingCount >= 3) {
    return jsonNoStore(
      {
        error:
          'You already have pending payment verifications under review. Wait for verification before submitting another claim.',
      },
      429,
    );
  }

  const rawRoles = Array.isArray(body.selectedRoles)
    ? body.selectedRoles.map((v) => String(v))
    : [];
  const selectedRoles = normalizeDashboardRoles(rawRoles);
  if (selectedRoles.length === 0) {
    return jsonNoStore(
      { error: 'Select at least one dashboard (Farmer, Veterinarian, or Agro-Vet).' },
      400,
    );
  }

  const mpesaReceipt = String(body.mpesaReceipt ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  const rawPayer = String(body.payerPhone ?? '').trim();
  const payerPhone =
    paymentChannel === 'mpesa_paybill'
      ? rawPayer.replace(/[\s-]+/g, '')
      : rawPayer.slice(0, 60);
  const notes = String(body.notes ?? '').trim().slice(0, 300) || null;

  if (paymentChannel === 'mpesa_paybill') {
    if (!MPESA_RECEIPT_RE.test(mpesaReceipt)) {
      return jsonNoStore(
        {
          error:
            'Enter a valid M-Pesa transaction code (8–16 letters and numbers, e.g. SJ48K9M2P1).',
        },
        400,
      );
    }
    if (!PHONE_RE.test(payerPhone)) {
      return jsonNoStore(
        {
          error:
            'Enter the Kenyan M-Pesa phone number used to pay (e.g. 07XX XXX XXX or +2547XX XXX XXX).',
        },
        400,
      );
    }
  } else {
    if (!BANK_REF_RE.test(mpesaReceipt)) {
      return jsonNoStore(
        {
          error:
            'Enter a valid Bank / PesaLink transaction reference (6–32 letters, numbers, hyphens, or slashes).',
        },
        400,
      );
    }
    if (payerPhone.length < 4) {
      return jsonNoStore(
        {
          error:
            'Enter the sender name or phone number used for the Bank / PesaLink transfer.',
        },
        400,
      );
    }
  }

  // Check existing Lifetime entitlements so fair +KSh 1,000 upgrades are computed accurately
  let existingLifetimeRoles: DashboardRole[] = [];
  if (billingCycle === 'lifetime') {
    const { data: entRows } = await supabase
      .from('dashboard_entitlements')
      .select('role, is_lifetime')
      .eq('owner_id', user.id)
      .eq('status', 'active');

    if (Array.isArray(entRows)) {
      const hasAllLifetime = entRows.some(
        (row) => row && row.is_lifetime === true && row.role === 'all',
      );
      if (hasAllLifetime) {
        return jsonNoStore(
          { error: 'Your account already has permanent Lifetime access to all 3 dashboards.' },
          409,
        );
      }
      existingLifetimeRoles = normalizeDashboardRoles(
        entRows
          .filter((row) => row && row.is_lifetime === true)
          .map((row) => String(row.role)),
      );
    }
  }

  const accountReference = buildPaybillAccountReference(user.id);
  const amountKsh = calculatePlanPriceKsh(selectedRoles, billingCycle, existingLifetimeRoles);
  if (amountKsh <= 0) {
    return jsonNoStore(
      { error: 'All selected dashboards already have permanent Lifetime access on your account.' },
      409,
    );
  }
  const periodDays = getCyclePeriodDays(billingCycle);
  const destinationIdentifier =
    paymentChannel === 'mpesa_paybill'
      ? paybillConfig.paybillNumber
      : `${bankConfig.bankName ?? 'Bank'} · ${bankConfig.accountNumber ?? ''}`.slice(0, 64);

  const { data, error } = await supabase
    .from('subscription_payment_claims')
    .insert({
      owner_id: user.id,
      account_reference: accountReference,
      payment_channel: paymentChannel,
      paybill_number: destinationIdentifier,
      billing_cycle: billingCycle,
      selected_roles: selectedRoles,
      mpesa_receipt: mpesaReceipt,
      payer_phone: payerPhone,
      amount_ksh: amountKsh,
      period_days: periodDays,
      status: 'pending_verification',
      notes,
    })
    .select(CLAIM_SELECT_V2)
    .single();

  if (error) {
    if (error.code === '23505') {
      return jsonNoStore(
        {
          error:
            'This receipt/reference was already submitted. Check your payment history or contact support.',
        },
        409,
      );
    }
    if (error.code === '42P01' || error.code === 'PGRST205' || error.code === '42703') {
      return jsonNoStore(
        { error: 'Payment ledger service is currently finishing setup. Please try again shortly.' },
        503,
      );
    }
    return jsonNoStore(
      { error: 'Could not save your payment claim. Please try again.' },
      500,
    );
  }

  return jsonNoStore({ ok: true, claim: data }, 201);
}
