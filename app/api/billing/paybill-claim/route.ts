import { NextResponse, type NextRequest } from 'next/server';
import { ANDROID_APP_COOKIE, isAndroidAppRequest } from '@/lib/appMode';
import {
  buildPaybillAccountReference,
  calculateMonthlyPlanKsh,
  getPaybillPublicConfig,
  normalizeDashboardRoles,
} from '@/lib/billing';
import {
  PRIVATE_NO_STORE_HEADERS,
  checkRateLimit,
  verifySameOrigin,
} from '@/lib/security';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const RECEIPT_RE = /^[A-Z0-9]{8,16}$/;
const PHONE_RE = /^(?:\+?254|0)[17]\d{8}$/;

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

  const { data, error } = await supabase
    .from('subscription_payment_claims')
    .select(
      'id, account_reference, paybill_number, selected_roles, mpesa_receipt, payer_phone, amount_ksh, period_days, status, kra_etims_invoice_no, submitted_at, verified_at',
    )
    .eq('owner_id', user.id)
    .order('submitted_at', { ascending: false })
    .limit(20);

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') {
      return jsonNoStore({ claims: [], tableReady: false }, 200);
    }
    return jsonNoStore({ error: 'Could not load payment history.' }, 500);
  }

  return jsonNoStore({ claims: data ?? [], tableReady: true }, 200);
}

export async function POST(request: NextRequest) {
  const originCheck = verifySameOrigin(request);
  if (!originCheck.ok) {
    return jsonNoStore({ error: originCheck.reason }, 403);
  }

  const androidBlock = blockIfAndroidApp(request);
  if (androidBlock) return androidBlock;

  const paybillConfig = getPaybillPublicConfig();
  if (!paybillConfig.isLive || !paybillConfig.paybillNumber) {
    return jsonNoStore(
      {
        error:
          'OleraiRanchly is in Pre-Launch Mode while official M-Pesa Paybill onboarding completes. No payment is required yet.',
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

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonNoStore({ error: 'Invalid request payload.' }, 400);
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
  const payerPhone = String(body.payerPhone ?? '')
    .trim()
    .replace(/[\s-]+/g, '');
  const notes = String(body.notes ?? '').trim().slice(0, 300) || null;

  if (!RECEIPT_RE.test(mpesaReceipt)) {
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

  const accountReference = buildPaybillAccountReference(user.id);
  const amountKsh = calculateMonthlyPlanKsh(selectedRoles);

  const { data, error } = await supabase
    .from('subscription_payment_claims')
    .insert({
      owner_id: user.id,
      account_reference: accountReference,
      payment_channel: 'mpesa_paybill',
      paybill_number: paybillConfig.paybillNumber,
      selected_roles: selectedRoles,
      mpesa_receipt: mpesaReceipt,
      payer_phone: payerPhone,
      amount_ksh: amountKsh,
      period_days: 30,
      status: 'pending_verification',
      notes,
    })
    .select(
      'id, account_reference, paybill_number, selected_roles, mpesa_receipt, payer_phone, amount_ksh, period_days, status, kra_etims_invoice_no, submitted_at, verified_at',
    )
    .single();

  if (error) {
    if (error.code === '23505') {
      return jsonNoStore(
        {
          error:
            'This receipt could not be recorded because it was already submitted. Check your claim history or contact support.',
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
      { error: 'Could not save your M-Pesa payment claim. Please try again.' },
      500,
    );
  }

  return jsonNoStore({ ok: true, claim: data }, 201);
}
