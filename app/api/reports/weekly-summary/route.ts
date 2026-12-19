import { NextResponse, type NextRequest } from 'next/server';
import { isPrelaunchFreeAccessEmail } from '@/lib/dashboardAccess';
import {
  PRIVATE_NO_STORE_HEADERS,
  checkRateLimit,
  verifySameOrigin,
} from '@/lib/security';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const COOLDOWN_MS = 15 * 60 * 1000;

function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function jsonNoStore(body: unknown, status: number, extraHeaders?: Record<string, string>) {
  return NextResponse.json(body, {
    status,
    headers: { ...PRIVATE_NO_STORE_HEADERS, Pragma: 'no-cache', ...extraHeaders },
  });
}

export async function POST(request: NextRequest) {
  try {
    const originCheck = verifySameOrigin(request);
    if (!originCheck.ok) {
      return jsonNoStore({ error: originCheck.reason }, 403);
    }

    const supabase = await createClient();
    if (!supabase) {
      return jsonNoStore({ error: 'Report service is temporarily unavailable.' }, 503);
    }

    const { data: userRes, error: authErr } = await supabase.auth.getUser();
    if (authErr || !userRes.user || !userRes.user.email) {
      return jsonNoStore(
        { error: 'Please sign in to send or save your weekly farm report.' },
        401,
      );
    }

    const user = userRes.user;
    const recipientEmail = user.email!;

    // Verify active Farmer workspace entitlement server-side
    let isAllowed = isPrelaunchFreeAccessEmail(recipientEmail);
    if (!isAllowed) {
      const { data: accessData, error: accessErr } = await supabase.rpc('get_dashboard_access', {
        p_role: 'farmer',
      });
      isAllowed =
        !accessErr &&
        Boolean(accessData) &&
        typeof accessData === 'object' &&
        Boolean((accessData as { allowed?: boolean }).allowed);
    }
    if (!isAllowed) {
      return jsonNoStore(
        { error: 'An active Farmer workspace is required to generate weekly reports.' },
        403,
      );
    }

    // Per-instance + database-backed cooldown prevents Resend quota exhaustion / email bombing
    const rate = checkRateLimit(`weekly-report:user:${user.id}`, 2, 60 * 60 * 1000);
    if (!rate.allowed) {
      return jsonNoStore(
        { error: 'You recently generated a weekly report. Please wait before requesting another.' },
        429,
        { 'Retry-After': String(rate.retryAfterSeconds) },
      );
    }

    const { data: recentReport } = await supabase
      .from('farmer_weekly_reports')
      .select('created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentReport?.created_at) {
      const elapsedMs = Date.now() - new Date(recentReport.created_at).getTime();
      if (Number.isFinite(elapsedMs) && elapsedMs < COOLDOWN_MS) {
        const retryAfter = Math.max(1, Math.ceil((COOLDOWN_MS - elapsedMs) / 1000));
        return jsonNoStore(
          { error: 'A weekly report was already generated a few minutes ago. Please try again later.' },
          429,
          { 'Retry-After': String(retryAfter) },
        );
      }
    }

    const now = new Date();
    const periodEnd = formatIsoDate(now);
    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - 6);
    const periodStart = formatIsoDate(startDate);

    const prevStartDate = new Date(startDate);
    prevStartDate.setDate(prevStartDate.getDate() - 7);
    const prevStart = formatIsoDate(prevStartDate);

    const [animalsRes, milkRes, medRes] = await Promise.all([
      supabase.from('animals').select('id, name, health_status').limit(2000),
      supabase
        .from('milk_records')
        .select('animal_id, amount_litres, recorded_on')
        .gte('recorded_on', prevStart)
        .lte('recorded_on', periodEnd)
        .limit(5000),
      supabase
        .from('medicine_records')
        .select('id, given_on')
        .gte('given_on', periodStart)
        .lte('given_on', periodEnd)
        .limit(2000),
    ]);

    const queryError = animalsRes.error || milkRes.error || medRes.error;
    if (queryError) {
      return jsonNoStore({ error: 'Could not compute weekly farm metrics right now.' }, 500);
    }

    const animals = (animalsRes.data ?? []) as { id: string; name: string; health_status: string }[];
    const milkRows = (milkRes.data ?? []) as {
      animal_id: string;
      amount_litres: number | string;
      recorded_on: string;
    }[];
    const medRows = (medRes.data ?? []) as { id: string; given_on: string }[];

    const animalNameById = new Map(animals.map((a) => [a.id, a.name]));
    let weekTotal = 0;
    let weekMilkCount = 0;
    let prevWeekTotal = 0;
    const producerTotals = new Map<string, number>();

    for (const row of milkRows) {
      const litres = Number(row.amount_litres) || 0;
      if (row.recorded_on >= periodStart && row.recorded_on <= periodEnd) {
        weekTotal += litres;
        weekMilkCount += 1;
        producerTotals.set(row.animal_id, (producerTotals.get(row.animal_id) ?? 0) + litres);
      } else if (row.recorded_on >= prevStart && row.recorded_on < periodStart) {
        prevWeekTotal += litres;
      }
    }

    const weekChangePct =
      prevWeekTotal > 0 ? Math.round((weekTotal / prevWeekTotal - 1) * 100) : null;

    let topProducerName: string | null = null;
    let topProducerLitres: number | null = null;
    for (const [animalId, litres] of producerTotals.entries()) {
      if (topProducerLitres === null || litres > topProducerLitres) {
        topProducerLitres = Number(litres.toFixed(2));
        topProducerName = animalNameById.get(animalId) ?? null;
      }
    }

    const herdSize = animals.length;
    const healthyCount = animals.filter((a) => a.health_status === 'Healthy').length;
    const healthyPct = herdSize > 0 ? Math.round((healthyCount / herdSize) * 100) : 0;
    const treatmentsCount = medRows.length;

    let deliveryStatus: 'saved' | 'sent' | 'failed' = 'saved';
    let deliveryNote = 'Weekly snapshot saved to your account.';
    let sentAt: string | null = null;

    const resendApiKey = process.env.RESEND_API_KEY?.trim();
    const fromEmail =
      process.env.WEEKLY_REPORT_FROM_EMAIL?.trim() ||
      process.env.RESEND_FROM_EMAIL?.trim() ||
      'OleraiRanchly <onboarding@resend.dev>';

    if (resendApiKey) {
      const subject = `Your ranch at a glance — ${periodStart} to ${periodEnd}`;
      const changeLabel =
        weekChangePct !== null
          ? `${weekChangePct >= 0 ? '+' : ''}${weekChangePct}% vs last week`
          : 'No previous week data';
      const html = `
        <div style="font-family:system-ui,-apple-system,sans-serif;background:#0B1511;color:#E7EFEA;padding:24px;border-radius:12px;max-width:560px;">
          <p style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#34D399;font-weight:700;margin:0 0 8px;">OleraiRanchly · Weekly Farm Summary</p>
          <h1 style="font-size:20px;margin:0 0 12px;color:#F0F5F2;">${escapeHtml(subject)}</h1>
          <p style="font-size:14px;line-height:1.6;color:#9AA9A0;margin:0 0 20px;">
            You logged <strong style="color:#6EE7B7;">${weekTotal.toLocaleString('en-KE')} L</strong> of milk across ${weekMilkCount} record${weekMilkCount === 1 ? '' : 's'} (${escapeHtml(changeLabel)}).
            ${topProducerName ? ` Top producer: <strong style="color:#E7EFEA;">${escapeHtml(topProducerName)}</strong> (${topProducerLitres?.toLocaleString('en-KE')} L).` : ''}
          </p>
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <tr><td style="padding:8px 0;color:#829189;">Milk produced</td><td style="padding:8px 0;text-align:right;font-weight:700;color:#6EE7B7;">${weekTotal.toLocaleString('en-KE')} L</td></tr>
            <tr><td style="padding:8px 0;color:#829189;">Treatments logged</td><td style="padding:8px 0;text-align:right;font-weight:700;">${treatmentsCount}</td></tr>
            <tr><td style="padding:8px 0;color:#829189;">Herd health</td><td style="padding:8px 0;text-align:right;font-weight:700;">${herdSize ? `${healthyPct}% (${healthyCount}/${herdSize})` : 'No animals yet'}</td></tr>
          </table>
        </div>
      `;

      try {
        const mailRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          signal: AbortSignal.timeout(8000),
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [recipientEmail],
            subject,
            html,
          }),
        });

        if (mailRes.ok) {
          deliveryStatus = 'sent';
          sentAt = new Date().toISOString();
          deliveryNote = `Email delivered to ${recipientEmail}.`;
        } else {
          deliveryStatus = 'failed';
          deliveryNote = 'Snapshot saved, but email delivery failed. Please try again later.';
        }
      } catch {
        deliveryStatus = 'failed';
        deliveryNote = 'Snapshot saved, but the email provider could not be reached.';
      }
    }

    const { data: inserted, error: insertErr } = await supabase
      .from('farmer_weekly_reports')
      .insert({
        user_id: user.id,
        recipient_email: recipientEmail,
        period_start: periodStart,
        period_end: periodEnd,
        milk_total_litres: Number(weekTotal.toFixed(2)),
        milk_record_count: weekMilkCount,
        week_change_pct: weekChangePct,
        top_producer_name: topProducerName,
        top_producer_litres: topProducerLitres,
        treatments_count: treatmentsCount,
        healthy_pct: healthyPct,
        herd_size: herdSize,
        delivery_status: deliveryStatus,
        delivery_note: deliveryNote,
        sent_at: sentAt,
      })
      .select('*')
      .single();

    if (insertErr) {
      const isMissingTable = insertErr.code === 'PGRST205' || insertErr.code === '42P01';
      return jsonNoStore(
        {
          error: isMissingTable
            ? 'Weekly reports service is temporarily unavailable.'
            : 'Could not save your weekly report snapshot. Please try again.',
        },
        isMissingTable ? 503 : 500,
      );
    }

    return jsonNoStore(
      {
        report: inserted,
        deliveryStatus,
        message: deliveryNote,
      },
      200,
    );
  } catch {
    return jsonNoStore({ error: 'Unable to generate weekly report right now.' }, 500);
  }
}
