import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function POST() {
  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json(
      { error: 'Supabase is not configured on the server.' },
      { status: 500 },
    );
  }

  const { data: userRes, error: authErr } = await supabase.auth.getUser();
  if (authErr || !userRes.user || !userRes.user.email) {
    return NextResponse.json(
      { error: 'Please sign in to send or save your weekly farm report.' },
      { status: 401 },
    );
  }

  const user = userRes.user;
  const recipientEmail = user.email!;

  const now = new Date();
  const periodEnd = formatIsoDate(now);
  const startDate = new Date(now);
  startDate.setDate(startDate.getDate() - 6);
  const periodStart = formatIsoDate(startDate);

  const prevStartDate = new Date(startDate);
  prevStartDate.setDate(prevStartDate.getDate() - 7);
  const prevStart = formatIsoDate(prevStartDate);

  const [animalsRes, milkRes, medRes] = await Promise.all([
    supabase.from('animals').select('id, name, health_status'),
    supabase
      .from('milk_records')
      .select('animal_id, amount_litres, recorded_on')
      .gte('recorded_on', prevStart)
      .lte('recorded_on', periodEnd),
    supabase
      .from('medicine_records')
      .select('id, given_on')
      .gte('given_on', periodStart)
      .lte('given_on', periodEnd),
  ]);

  const queryError = animalsRes.error || milkRes.error || medRes.error;
  if (queryError) {
    return NextResponse.json(
      { error: queryError.message || 'Could not compute weekly farm metrics from Supabase.' },
      { status: 500 },
    );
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
  let deliveryNote = 'Snapshot saved to Supabase. Configure RESEND_API_KEY in your deployment environment variables to enable direct email delivery.';
  let sentAt: string | null = null;

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail =
    process.env.WEEKLY_REPORT_FROM_EMAIL?.trim() ||
    process.env.RESEND_FROM_EMAIL?.trim() ||
    'Olerai Ranchly <onboarding@resend.dev>';

  if (resendApiKey) {
    const subject = `Your ranch at a glance — ${periodStart} to ${periodEnd}`;
    const changeLabel =
      weekChangePct !== null
        ? `${weekChangePct >= 0 ? '+' : ''}${weekChangePct}% vs last week`
        : 'No previous week data';
    const html = `
      <div style="font-family:system-ui,-apple-system,sans-serif;background:#0B1511;color:#E7EFEA;padding:24px;border-radius:12px;max-width:560px;">
        <p style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#34D399;font-weight:700;margin:0 0 8px;">Olerai Ranchly · Weekly Farm Summary</p>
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
        const errBody = await mailRes.text();
        deliveryStatus = 'failed';
        deliveryNote = `Email provider returned ${mailRes.status}: ${errBody.slice(0, 140)}`;
      }
    } catch (err: unknown) {
      deliveryStatus = 'failed';
      deliveryNote = err instanceof Error ? err.message : 'Could not reach email delivery provider.';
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
    return NextResponse.json(
      {
        error: isMissingTable
          ? 'Weekly reports table is not created in Supabase yet. Run the 202612010014_create_farm_weekly_reports.sql migration first.'
          : insertErr.message,
      },
      { status: isMissingTable ? 503 : 500 },
    );
  }

  return NextResponse.json({
    report: inserted,
    deliveryStatus,
    message: deliveryNote,
  });
}
