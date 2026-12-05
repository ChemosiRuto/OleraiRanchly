import { createClient } from './supabase/client';
import type { VetPatient } from './vetPatients';
import type { VetConsult } from '@/components/dashboard/VetRecordConsultModal';
import type { VetBookingSlot, VetAppointmentBooking, VetBookingStatus, VetSlotStatus } from './vetBookings';
import type { VetSurveillanceEntry } from './vetSurveillance';

/**
 * Deterministically generates an RFC 4122 v4 UUID from any arbitrary string,
 * or returns the string unchanged if it is already a valid UUID.
 */
export function toValidUuid(id: string): string {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return id.toLowerCase();
  }
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  let h3 = 0x12345678;
  let h4 = 0x87654321;
  for (let i = 0; i < id.length; i++) {
    const ch = id.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
    h3 = Math.imul(h3 ^ ch, 2246822507);
    h4 = Math.imul(h4 ^ ch, 3266489909);
  }
  const toHex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  const hex = (toHex(h1) + toHex(h2) + toHex(h3) + toHex(h4)).substring(0, 32);
  return `${hex.substring(0, 8)}-${hex.substring(8, 12)}-4${hex.substring(13, 16)}-a${hex.substring(17, 20)}-${hex.substring(20, 32)}`.toLowerCase();
}

/**
 * Syncs a patient record to Supabase (public.patients).
 */
export async function syncPatientToSupabase(patient: VetPatient): Promise<boolean> {
  const supabase = createClient();
  if (!supabase) return false;

  const uuid = toValidUuid(patient.id);
  const isNeedsCare = patient.status !== 'healthy';

  try {
    const { error } = await supabase.from('patients').upsert(
      {
        id: uuid,
        name: patient.name,
        species: patient.species || 'Bovine',
        health_status: patient.status,
        needs_care: isNeedsCare,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );
    return !error;
  } catch {
    return false;
  }
}

/**
 * Deletes a patient from Supabase (cascades to consultations and follow-ups).
 */
export async function deletePatientFromSupabase(patientId: string): Promise<boolean> {
  const supabase = createClient();
  if (!supabase) return false;

  const uuid = toValidUuid(patientId);
  try {
    const { error } = await supabase.from('patients').delete().eq('id', uuid);
    return !error;
  } catch {
    return false;
  }
}

function buildConsultScheduledAtIso(dateStr: string, rawTime?: string): string {
  const cleanDate = dateStr.trim();
  const cleanTime = (rawTime ?? '').trim();

  let hours = 9;
  let minutes = 0;
  let seconds = 0;

  const amPmMatch = cleanTime.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)$/i);
  const twentyFourMatch = cleanTime.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);

  if (amPmMatch) {
    let h = Number(amPmMatch[1]);
    const m = Number(amPmMatch[2]);
    const s = amPmMatch[3] ? Number(amPmMatch[3]) : 0;
    const period = amPmMatch[4].toLowerCase();
    if (period === 'pm' && h < 12) h += 12;
    if (period === 'am' && h === 12) h = 0;
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59 && s >= 0 && s <= 59) {
      hours = h;
      minutes = m;
      seconds = s;
    }
  } else if (twentyFourMatch) {
    const h = Number(twentyFourMatch[1]);
    const m = Number(twentyFourMatch[2]);
    const s = twentyFourMatch[3] ? Number(twentyFourMatch[3]) : 0;
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59 && s >= 0 && s <= 59) {
      hours = h;
      minutes = m;
      seconds = s;
    }
  }

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  const parsed = new Date(`${cleanDate}T${hh}:${mm}:${ss}`);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }
  return new Date().toISOString();
}

/**
 * Syncs a consultation and optional follow-up date to Supabase.
 */
export async function syncConsultToSupabase(consult: VetConsult): Promise<boolean> {
  const supabase = createClient();
  if (!supabase) return false;

  const consultUuid = toValidUuid(consult.id);
  const patientUuid = consult.patientId ? toValidUuid(consult.patientId) : null;
  const scheduledAt = buildConsultScheduledAtIso(consult.date, consult.time);

  try {
    const { error: consultErr } = await supabase.from('consultations').upsert(
      {
        id: consultUuid,
        patient_id: patientUuid,
        status: consult.status || 'scheduled',
        fee: Number.isFinite(consult.fee) ? consult.fee : 0.0,
        scheduled_at: scheduledAt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );

    if (consultErr) return false;

    if (consult.followUpDate && patientUuid) {
      await supabase.from('follow_ups').upsert(
        {
          id: toValidUuid(`${consult.id}-fu`),
          patient_id: patientUuid,
          due_date: consult.followUpDate,
          status: 'pending',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Deletes a consultation from Supabase.
 */
export async function deleteConsultFromSupabase(consultId: string): Promise<boolean> {
  const supabase = createClient();
  if (!supabase) return false;

  const uuid = toValidUuid(consultId);
  try {
    const { error } = await supabase.from('consultations').delete().eq('id', uuid);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Updates consultation status in Supabase.
 */
export async function updateConsultStatusInSupabase(
  consultId: string,
  status: string,
): Promise<boolean> {
  const supabase = createClient();
  if (!supabase) return false;

  const uuid = toValidUuid(consultId);
  try {
    const { error } = await supabase
      .from('consultations')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', uuid);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Syncs veterinarian personal profile into Supabase (public.profiles).
 */
export async function syncProfileToSupabase(
  fullName: string,
  names?: { firstName?: string; lastName?: string },
): Promise<boolean> {
  const supabase = createClient();
  if (!supabase) return false;

  try {
    const { data: userRes } = await supabase.auth.getUser();
    const user = userRes?.user;
    if (!user) return false;

    const trimmedFull = fullName.trim();
    const withoutTitle = trimmedFull.replace(/^(?:dr|mr|mrs|ms|miss|prof)\.?\s+/i, '').trim();
    const nameParts = withoutTitle.split(/\s+/).filter(Boolean);
    const firstName = (names?.firstName ?? nameParts[0] ?? '').trim() || null;
    const lastName =
      (names?.lastName ?? (nameParts.length > 1 ? nameParts.slice(1).join(' ') : '')).trim() ||
      null;
    const now = new Date().toISOString();

    if (trimmedFull) {
      void supabase.auth.updateUser({
        data: {
          full_name: trimmedFull,
          ...(firstName ? { first_name: firstName } : {}),
          ...(lastName ? { last_name: lastName } : {}),
        },
      });
    }

    const { error } = await supabase.from('profiles').upsert(
      {
        id: user.id,
        first_name: firstName,
        last_name: lastName,
        full_name: trimmedFull || null,
        role: 'Veterinarian',
        updated_at: now,
      },
      { onConflict: 'id' },
    );

    if (error && (error.code === '42703' || error.code === 'PGRST204')) {
      const { error: fallbackError } = await supabase.from('profiles').upsert(
        {
          id: user.id,
          full_name: trimmedFull || null,
          role: 'Veterinarian',
          updated_at: now,
        },
        { onConflict: 'id' },
      );
      return !fallbackError;
    }

    return !error;
  } catch {
    return false;
  }
}

/**
 * Syncs a published booking slot to Supabase (public.vet_booking_slots).
 */
export async function syncBookingSlotToSupabase(slot: VetBookingSlot): Promise<boolean> {
  const supabase = createClient();
  if (!supabase) return false;

  const slotUuid = toValidUuid(slot.id);
  try {
    const { error } = await supabase.from('vet_booking_slots').upsert(
      {
        id: slotUuid,
        vet_email: slot.vetEmail.toLowerCase().trim(),
        vet_name: slot.vetName,
        practice_name: slot.practiceName,
        service_type: slot.serviceType,
        date: slot.date,
        start_time: slot.startTime,
        end_time: slot.endTime,
        location: slot.location,
        phone: slot.phone,
        fee: slot.fee,
        notes: slot.notes || '',
        status: slot.status,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );
    return !error;
  } catch {
    return false;
  }
}

/**
 * Deletes a booking slot from Supabase.
 */
export async function deleteBookingSlotFromSupabase(slotId: string): Promise<boolean> {
  const supabase = createClient();
  if (!supabase) return false;

  const slotUuid = toValidUuid(slotId);
  try {
    const { error } = await supabase.from('vet_booking_slots').delete().eq('id', slotUuid);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Updates a booking slot status in Supabase ('open', 'booked', 'closed').
 */
export async function updateBookingSlotStatusInSupabase(
  slotId: string,
  status: VetSlotStatus,
): Promise<boolean> {
  const supabase = createClient();
  if (!supabase) return false;

  const slotUuid = toValidUuid(slotId);
  try {
    const { error } = await supabase
      .from('vet_booking_slots')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', slotUuid);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Syncs a farmer appointment booking to Supabase (public.vet_appointment_bookings).
 */
export async function syncAppointmentBookingToSupabase(
  booking: VetAppointmentBooking,
): Promise<boolean> {
  const supabase = createClient();
  if (!supabase) return false;

  const bookingUuid = toValidUuid(booking.id);
  const slotUuid = booking.slotId ? toValidUuid(booking.slotId) : null;

  try {
    const { error } = await supabase.from('vet_appointment_bookings').upsert(
      {
        id: bookingUuid,
        slot_id: slotUuid,
        vet_email: booking.vetEmail.toLowerCase().trim(),
        vet_name: booking.vetName,
        farmer_email: booking.farmerEmail.toLowerCase().trim(),
        patient: booking.patient,
        owner: booking.owner,
        animal: booking.animal,
        date: booking.date,
        time: booking.time,
        type: booking.type,
        status: booking.status,
        fee: booking.fee,
        phone: booking.phone || '',
        location: booking.location || '',
        notes: booking.notes || '',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );
    return !error;
  } catch {
    return false;
  }
}

/**
 * Updates an appointment booking status in Supabase ('pending', 'confirmed', 'completed', 'cancelled').
 */
export async function updateAppointmentBookingStatusInSupabase(
  bookingId: string,
  status: VetBookingStatus,
): Promise<boolean> {
  const supabase = createClient();
  if (!supabase) return false;

  const bookingUuid = toValidUuid(bookingId);
  try {
    const { error } = await supabase
      .from('vet_appointment_bookings')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', bookingUuid);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Deletes an appointment booking from Supabase.
 */
export async function deleteAppointmentBookingFromSupabase(bookingId: string): Promise<boolean> {
  const supabase = createClient();
  if (!supabase) return false;

  const bookingUuid = toValidUuid(bookingId);
  try {
    const { error } = await supabase.from('vet_appointment_bookings').delete().eq('id', bookingUuid);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Syncs a disease surveillance / drug usage log to Supabase (public.vet_surveillance_logs).
 */
export async function syncSurveillanceLogToSupabase(
  email: string,
  entry: VetSurveillanceEntry,
): Promise<boolean> {
  const supabase = createClient();
  if (!supabase) return false;

  const entryUuid = toValidUuid(entry.id);
  try {
    const { error } = await supabase.from('vet_surveillance_logs').upsert(
      {
        id: entryUuid,
        vet_email: email.toLowerCase().trim(),
        disease_name: entry.disease,
        species: entry.species || 'Bovine',
        drug_name: entry.drugName || null,
        drug_category: entry.drugCategory || null,
        county: entry.location || 'Unspecified area',
        date: entry.date,
        cases_count: entry.affectedCount || 1,
        notes: entry.notes || null,
      },
      { onConflict: 'id' },
    );
    return !error;
  } catch {
    return false;
  }
}

/**
 * Deletes a surveillance log from Supabase.
 */
export async function deleteSurveillanceLogFromSupabase(entryId: string): Promise<boolean> {
  const supabase = createClient();
  if (!supabase) return false;

  const entryUuid = toValidUuid(entryId);
  try {
    const { error } = await supabase.from('vet_surveillance_logs').delete().eq('id', entryUuid);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Fetches all booking slots from Supabase.
 */
export async function fetchBookingSlotsFromSupabase(): Promise<VetBookingSlot[]> {
  const supabase = createClient();
  if (!supabase) return [];

  try {
    const { data, error } = await supabase
      .from('vet_booking_slots')
      .select('*')
      .order('date', { ascending: true });

    if (error || !data) return [];
    return data.map((row) => ({
      id: row.id,
      vetEmail: row.vet_email,
      vetName: row.vet_name,
      practiceName: row.practice_name || '',
      serviceType: row.service_type,
      date: row.date,
      startTime: row.start_time,
      endTime: row.end_time,
      location: row.location,
      phone: row.phone || '',
      fee: Number(row.fee) || 0,
      notes: row.notes || '',
      status: row.status as VetSlotStatus,
      createdAt: row.created_at,
    }));
  } catch {
    return [];
  }
}

/**
 * Fetches all appointment bookings from Supabase.
 */
export async function fetchAppointmentBookingsFromSupabase(): Promise<VetAppointmentBooking[]> {
  const supabase = createClient();
  if (!supabase) return [];

  try {
    const { data, error } = await supabase
      .from('vet_appointment_bookings')
      .select('*')
      .order('date', { ascending: false });

    if (error || !data) return [];
    return data.map((row) => ({
      id: row.id,
      slotId: row.slot_id || undefined,
      vetEmail: row.vet_email,
      vetName: row.vet_name,
      farmerEmail: row.farmer_email,
      patient: row.patient,
      owner: row.owner,
      animal: row.animal,
      date: row.date,
      time: row.time,
      type: row.type,
      status: row.status as VetBookingStatus,
      fee: Number(row.fee) || 0,
      phone: row.phone || '',
      location: row.location || '',
      notes: row.notes || '',
      createdAt: row.created_at,
    }));
  } catch {
    return [];
  }
}
