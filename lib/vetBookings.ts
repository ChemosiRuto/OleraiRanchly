import {
  syncAppointmentBookingToSupabase,
  updateBookingSlotStatusInSupabase,
} from './vetSupabaseSync';
import { isEmailDerivedName } from './userDisplayName';

export type VetBookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export type VetSlotStatus = 'open' | 'booked' | 'closed';

export const VET_BOOKING_SERVICE_TYPES = [
  'On-farm visit',
  'Clinic consult',
  'Emergency call',
  'Vaccination & Deworming',
  'Hoof & Lameness Care',
  'AI & Reproductive Check',
] as const;

export type VetBookingSlot = {
  id: string;
  vetEmail: string;
  vetName: string;
  practiceName: string;
  serviceType: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  phone: string;
  fee: number;
  notes: string;
  status: VetSlotStatus;
  createdAt: string;
};

export type VetBookingSlotDraft = Omit<VetBookingSlot, 'id' | 'status' | 'createdAt'>;

export type VetAppointmentBooking = {
  id: string;
  slotId?: string;
  vetEmail: string;
  vetName: string;
  farmerEmail: string;
  patient: string;
  owner: string;
  animal: string;
  date: string;
  time: string;
  type: string;
  status: VetBookingStatus;
  fee: number;
  phone: string;
  location: string;
  notes: string;
  createdAt: string;
};

export type VetAppointmentBookingDraft = Omit<VetAppointmentBooking, 'id' | 'status' | 'createdAt'>;

export type PaidVeterinarianProfile = {
  vetEmail: string;
  fullName: string;
  practiceName: string;
  professionalTitle: string;
  specialty: string;
  county: string;
  serviceArea: string;
  phone: string;
  availabilityHours: string;
  consultationFee: number;
  isPaidSubscriber: boolean;
  isVisible: boolean;
  updatedAt: string;
};

const PAID_VETS_STORAGE_KEY = 'olerai_paid_veterinarians_v1';
const SLOTS_STORAGE_KEY = 'olerai_vet_booking_slots_v1';
const BOOKINGS_STORAGE_KEY = 'olerai_vet_appointment_bookings_v1';

const EMPTY_PAID_VETS: PaidVeterinarianProfile[] = [];
const EMPTY_SLOTS: VetBookingSlot[] = [];
const EMPTY_BOOKINGS: VetAppointmentBooking[] = [];

const paidVetListeners = new Set<() => void>();
const slotListeners = new Set<() => void>();
const bookingListeners = new Set<() => void>();

let paidVetCache: { raw: string | null; data: PaidVeterinarianProfile[] } | null = null;
let slotCache: { raw: string | null; data: VetBookingSlot[] } | null = null;
let bookingCache: { raw: string | null; data: VetAppointmentBooking[] } | null = null;

export function getServerPaidVeterinariansSnapshot(): PaidVeterinarianProfile[] {
  return EMPTY_PAID_VETS;
}

export function subscribePaidVeterinarians(callback: () => void): () => void {
  paidVetListeners.add(callback);
  if (typeof window === 'undefined') {
    return () => {
      paidVetListeners.delete(callback);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === PAID_VETS_STORAGE_KEY) callback();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    paidVetListeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

export function loadPaidVeterinarians(): PaidVeterinarianProfile[] {
  if (typeof window === 'undefined') return EMPTY_PAID_VETS;
  try {
    const raw = window.localStorage.getItem(PAID_VETS_STORAGE_KEY);
    if (paidVetCache && paidVetCache.raw === raw) return paidVetCache.data;
    let data: PaidVeterinarianProfile[] = EMPTY_PAID_VETS;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) data = parsed as PaidVeterinarianProfile[];
    }
    paidVetCache = { raw, data };
    return data;
  } catch {
    return EMPTY_PAID_VETS;
  }
}

export function savePaidVeterinarians(vets: PaidVeterinarianProfile[]): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = JSON.stringify(vets);
    window.localStorage.setItem(PAID_VETS_STORAGE_KEY, raw);
    paidVetCache = { raw, data: vets };
    paidVetListeners.forEach((listener) => listener());
  } catch {
    // Ignore storage quota errors
  }
}

export function formatVetDisplayNameFromEmail(email: string): string {
  const local = email.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || 'Veterinary Officer';
  const capitalized = local
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return capitalized.toLowerCase().startsWith('dr') ? capitalized : `Dr. ${capitalized}`;
}

export function ensurePaidVeterinarianRegistered(
  vetEmail: string,
  isPaidSubscriber: boolean,
  preferredFullName?: string,
): PaidVeterinarianProfile | null {
  if (typeof window === 'undefined' || !vetEmail) return null;
  const normalized = vetEmail.trim().toLowerCase();
  const current = loadPaidVeterinarians();
  const existing = current.find((v) => v.vetEmail.toLowerCase() === normalized);
  const cleanPreferred =
    preferredFullName &&
    preferredFullName.trim() &&
    !isEmailDerivedName(preferredFullName, vetEmail)
      ? preferredFullName.trim()
      : '';

  if (existing) {
    const shouldUpgradeName =
      Boolean(cleanPreferred) && isEmailDerivedName(existing.fullName, vetEmail);
    if (existing.isPaidSubscriber !== isPaidSubscriber || shouldUpgradeName) {
      const updated: PaidVeterinarianProfile = {
        ...existing,
        fullName: shouldUpgradeName ? cleanPreferred : existing.fullName,
        isPaidSubscriber,
        updatedAt: new Date().toISOString(),
      };
      savePaidVeterinarians(
        current.map((v) => (v.vetEmail.toLowerCase() === normalized ? updated : v)),
      );
      return updated;
    }
    return existing;
  }

  if (!isPaidSubscriber) return null;

  const created: PaidVeterinarianProfile = {
    vetEmail: normalized,
    fullName: cleanPreferred || formatVetDisplayNameFromEmail(vetEmail),
    practiceName: 'Olerai Veterinary Practice',
    professionalTitle: 'Licensed Veterinary Officer',
    specialty: 'Dairy, Beef Cattle & Small Ruminants',
    county: 'Bomet County',
    serviceArea: 'On-farm & clinic consultations',
    phone: '+254 700 000 000',
    availabilityHours: 'Mon–Sat · 08:00 – 17:00',
    consultationFee: 2500,
    isPaidSubscriber: true,
    isVisible: true,
    updatedAt: new Date().toISOString(),
  };
  savePaidVeterinarians([created, ...current]);
  return created;
}

export function upsertPaidVeterinarian(
  profile: Omit<PaidVeterinarianProfile, 'updatedAt'>,
): PaidVeterinarianProfile {
  const normalized = profile.vetEmail.trim().toLowerCase();
  const current = loadPaidVeterinarians();
  const saved: PaidVeterinarianProfile = {
    ...profile,
    vetEmail: normalized,
    updatedAt: new Date().toISOString(),
  };
  const exists = current.some((v) => v.vetEmail.toLowerCase() === normalized);
  const next = exists
    ? current.map((v) => (v.vetEmail.toLowerCase() === normalized ? saved : v))
    : [saved, ...current];
  savePaidVeterinarians(next);
  return saved;
}

export function getServerVetBookingSlotsSnapshot(): VetBookingSlot[] {
  return EMPTY_SLOTS;
}

export function getServerVetBookingsSnapshot(): VetAppointmentBooking[] {
  return EMPTY_BOOKINGS;
}

export function subscribeVetBookingSlots(callback: () => void): () => void {
  slotListeners.add(callback);
  if (typeof window === 'undefined') {
    return () => {
      slotListeners.delete(callback);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === SLOTS_STORAGE_KEY) callback();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    slotListeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

export function subscribeVetBookings(callback: () => void): () => void {
  bookingListeners.add(callback);
  if (typeof window === 'undefined') {
    return () => {
      bookingListeners.delete(callback);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === BOOKINGS_STORAGE_KEY) callback();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    bookingListeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

export function loadVetBookingSlots(): VetBookingSlot[] {
  if (typeof window === 'undefined') return EMPTY_SLOTS;
  try {
    const raw = window.localStorage.getItem(SLOTS_STORAGE_KEY);
    if (slotCache && slotCache.raw === raw) return slotCache.data;
    let data: VetBookingSlot[] = EMPTY_SLOTS;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) data = parsed as VetBookingSlot[];
    }
    slotCache = { raw, data };
    return data;
  } catch {
    return EMPTY_SLOTS;
  }
}

export function saveVetBookingSlots(slots: VetBookingSlot[]): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = JSON.stringify(slots);
    window.localStorage.setItem(SLOTS_STORAGE_KEY, raw);
    slotCache = { raw, data: slots };
    slotListeners.forEach((listener) => listener());
  } catch {
    // Ignore storage quota errors
  }
}

export function loadVetBookings(): VetAppointmentBooking[] {
  if (typeof window === 'undefined') return EMPTY_BOOKINGS;
  try {
    const raw = window.localStorage.getItem(BOOKINGS_STORAGE_KEY);
    if (bookingCache && bookingCache.raw === raw) return bookingCache.data;
    let data: VetAppointmentBooking[] = EMPTY_BOOKINGS;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) data = parsed as VetAppointmentBooking[];
    }
    bookingCache = { raw, data };
    return data;
  } catch {
    return EMPTY_BOOKINGS;
  }
}

export function saveVetBookings(bookings: VetAppointmentBooking[]): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = JSON.stringify(bookings);
    window.localStorage.setItem(BOOKINGS_STORAGE_KEY, raw);
    bookingCache = { raw, data: bookings };
    bookingListeners.forEach((listener) => listener());
  } catch {
    // Ignore storage quota errors
  }
}

export function publishVetBookingSlot(draft: VetBookingSlotDraft): VetBookingSlot {
  const newSlot: VetBookingSlot = {
    id: `SLOT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...draft,
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  const next = [newSlot, ...loadVetBookingSlots()];
  saveVetBookingSlots(next);
  return newSlot;
}

export function updateVetBookingSlotStatus(slotId: string, status: VetSlotStatus): void {
  const next = loadVetBookingSlots().map((slot) =>
    slot.id === slotId ? { ...slot, status } : slot,
  );
  saveVetBookingSlots(next);
}

export function deleteVetBookingSlot(slotId: string): void {
  const next = loadVetBookingSlots().filter((slot) => slot.id !== slotId);
  saveVetBookingSlots(next);
}

export function createFarmerVetBooking(draft: VetAppointmentBookingDraft): VetAppointmentBooking {
  const newBooking: VetAppointmentBooking = {
    id: `BK-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...draft,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  const nextBookings = [newBooking, ...loadVetBookings()];
  saveVetBookings(nextBookings);

  void syncAppointmentBookingToSupabase(newBooking);

  if (draft.slotId) {
    updateVetBookingSlotStatus(draft.slotId, 'booked');
    void updateBookingSlotStatusInSupabase(draft.slotId, 'booked');
  }
  return newBooking;
}

export function updateVetBookingStatus(bookingId: string, status: VetBookingStatus): void {
  const current = loadVetBookings();
  const target = current.find((b) => b.id === bookingId);
  const next = current.map((b) => (b.id === bookingId ? { ...b, status } : b));
  saveVetBookings(next);

  if (target?.slotId && status === 'cancelled') {
    updateVetBookingSlotStatus(target.slotId, 'open');
    void updateBookingSlotStatusInSupabase(target.slotId, 'open');
  }
}

export function deleteVetBooking(bookingId: string): void {
  const current = loadVetBookings();
  const target = current.find((b) => b.id === bookingId);
  saveVetBookings(current.filter((b) => b.id !== bookingId));

  if (target?.slotId && target.status !== 'completed') {
    updateVetBookingSlotStatus(target.slotId, 'open');
    void updateBookingSlotStatusInSupabase(target.slotId, 'open');
  }
}
