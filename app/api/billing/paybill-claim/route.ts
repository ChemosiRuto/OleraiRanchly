import { NextResponse, type NextRequest } from 'next/server';
import { ANDROID_APP_COOKIE, isAndroidAppRequest } from '@/lib/appMode';
import {
  buildPaybillAccountReference,
  calculateMonthlyPlanKsh,
  getPaybillPublicConfig,
  normalizeDashboardRoles,
} from '@/lib/billing';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const RECEIPT_RE = /^[A-Z0-9]{8,16}$/;
const PHONE_RE = /^(?:\+?254|0)[17]\d{8}$/;

function blockIfAndroidApp(request: NextRequest): NextResponse | null {
  const isAndroid = isAndroidAppRequest({
    cookieValue: request.cookies.get(ANDROID_APP_COOKIE)?.value,
    sourceParam: request.nextUrl.searchParams.get('source'),
    requestedWith: request.headers.get('x-requested-with'),
    referer: request.headers.get('referer'),
    userAgent: request.headers.get('user-agent'),
  });

  if (isAndroid) {
    return NextResponse.json(
      { error: 'Memberships are managed on the Olerai Ranchly website outside the Android app.' },
      { status: 403 },
    );
  }

  return null;
}

export async function GET(request: NextRequest) {
  const androidBlock = blockIfAndroidApp(request);
  if (androidBlock) return androidBlock;

  if (!getSupabasePublicConfig()) {
    return NextResponse.json({ error: 'Authentication service unavailable.' }, { status: 503 });
  }

  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Authentication service unavailable.' }, { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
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
      return NextResponse.json({ claims: [], tableReady: false });
    }
    return NextResponse.json({ error: 'Could not load payment history.' }, { status: 500 });
  }

  return NextResponse.json({ claims: data ?? [], tableReady: true });
}

export async function POST(request: NextRequest) {
  const androidBlock = blockIfAndroidApp(request);
  if (androidBlock) return androidBlock;

  const paybillConfig = getPaybillPublicConfig();
  if (!paybillConfig.isLive || !paybillConfig.paybillNumber) {
    return NextResponse.json(
      {
        error:
          'Olerai Ranchly is in Pre-Launch Mode while official M-Pesa Paybill onboarding completes. No payment is required yet.',
      },
      { status: 503 },
    );
  }

  if (!getSupabasePublicConfig()) {
    return NextResponse.json({ error: 'Authentication service unavailable.' }, { status: 503 });
  }

  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Authentication service unavailable.' }, { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const rawRoles = Array.isArray(body.selectedRoles)
    ? body.selectedRoles.map((v) => String(v))
    : [];
  const selectedRoles = normalizeDashboardRoles(rawRoles);
  if (selectedRoles.length === 0) {
    return NextResponse.json(
      { error: 'Select at least one dashboard (Farmer, Veterinarian, or Agro-Vet).' },
      { status: 400 },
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
    return NextResponse.json(
      {
        error:
          'Enter a valid M-Pesa transaction code (8–16 letters and numbers, e.g. SJ48K9M2P1).',
      },
      { status: 400 },
    );
  }

  if (!PHONE_RE.test(payerPhone)) {
    return NextResponse.json(
      {
        error:
          'Enter the Kenyan M-Pesa phone number used to pay (e.g. 07XX XXX XXX or +2547XX XXX XXX).',
      },
      { status: 400 },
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
      return NextResponse.json(
        { error: 'That M-Pesa receipt code has already been submitted.' },
        { status: 409 },
      );
    }
    if (error.code === '42P01' || error.code === 'PGRST205' || error.code === '42703') {
      return NextResponse.json(
        {
          error:
            'Apply the latest subscription ledger migration (202612080018_subscription_payment_claims.sql) in Supabase before recording receipts.',
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: 'Could not save your M-Pesa payment claim. Please try again.' },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, claim: data }, { status: 201 });
}
