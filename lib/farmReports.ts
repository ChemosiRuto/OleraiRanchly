import { createClient } from '@/lib/supabase/client';

export type WeeklyFarmReport = {
  id: string;
  recipientEmail: string;
  periodStart: string;
  periodEnd: string;
  milkTotalLitres: number;
  milkRecordCount: number;
  weekChangePct: number | null;
  topProducerName: string | null;
  topProducerLitres: number | null;
  treatmentsCount: number;
  healthyPct: number;
  herdSize: number;
  deliveryStatus: 'saved' | 'sent' | 'failed';
  deliveryNote: string | null;
  sentAt: string | null;
  createdAt: string;
};

type WeeklyReportRow = {
  id: string;
  recipient_email: string;
  period_start: string;
  period_end: string;
  milk_total_litres: number | string;
  milk_record_count: number;
  week_change_pct: number | null;
  top_producer_name: string | null;
  top_producer_litres: number | string | null;
  treatments_count: number;
  healthy_pct: number;
  herd_size: number;
  delivery_status: 'saved' | 'sent' | 'failed';
  delivery_note: string | null;
  sent_at: string | null;
  created_at: string;
};

export class WeeklyReportError extends Error {
  code?: string;
  isMissingSchema: boolean;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'WeeklyReportError';
    this.code = code;
    this.isMissingSchema = code === 'PGRST205' || code === '42P01';
  }
}

function mapReportRow(row: WeeklyReportRow): WeeklyFarmReport {
  return {
    id: row.id,
    recipientEmail: row.recipient_email,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    milkTotalLitres: Number(row.milk_total_litres) || 0,
    milkRecordCount: Number(row.milk_record_count) || 0,
    weekChangePct: row.week_change_pct,
    topProducerName: row.top_producer_name,
    topProducerLitres: row.top_producer_litres != null ? Number(row.top_producer_litres) : null,
    treatmentsCount: Number(row.treatments_count) || 0,
    healthyPct: Number(row.healthy_pct) || 0,
    herdSize: Number(row.herd_size) || 0,
    deliveryStatus: row.delivery_status,
    deliveryNote: row.delivery_note,
    sentAt: row.sent_at,
    createdAt: row.created_at,
  };
}

export async function loadMyWeeklyReports(): Promise<WeeklyFarmReport[]> {
  const supabase = createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('farmer_weekly_reports')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(5);

  if (error) {
    if (error.code === 'PGRST205' || error.code === '42P01') {
      throw new WeeklyReportError(
        'Weekly reports table is not created in Supabase yet. Run the weekly reports SQL migration.',
        error.code,
      );
    }
    throw new WeeklyReportError(error.message || 'Could not load saved weekly reports.', error.code);
  }

  return ((data ?? []) as WeeklyReportRow[]).map(mapReportRow);
}

export async function sendOrSaveWeeklyReport(): Promise<{
  report: WeeklyFarmReport;
  deliveryStatus: 'saved' | 'sent' | 'failed';
  message: string;
}> {
  const controller = new AbortController();
  const timeoutId = typeof window !== 'undefined' ? window.setTimeout(() => controller.abort(), 15000) : null;
  let response: Response;
  try {
    response = await fetch('/api/reports/weekly-summary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
    });
  } catch {
    throw new WeeklyReportError('Request timed out or network failed while generating your weekly report.');
  } finally {
    if (timeoutId !== null) window.clearTimeout(timeoutId);
  }

  const payload = (await response.json().catch(() => null)) as {
    report?: WeeklyReportRow;
    deliveryStatus?: 'saved' | 'sent' | 'failed';
    message?: string;
    error?: string;
  } | null;

  if (!response.ok || !payload?.report) {
    throw new WeeklyReportError(payload?.error || 'Could not save or send weekly report.');
  }

  return {
    report: mapReportRow(payload.report),
    deliveryStatus: payload.deliveryStatus ?? payload.report.delivery_status,
    message: payload.message ?? 'Weekly report saved.',
  };
}
