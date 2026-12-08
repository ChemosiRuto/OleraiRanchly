'use client';

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import BrandLogo from '@/components/brand/BrandLogo';
import {
  Activity, AlertTriangle, ArrowRight, ArrowUpRight, Beaker,
  Bell, CalendarDays, Check, Clock, CloudSun, Coins, CreditCard,
  FileText, HeartPulse, LogOut,
  Pill, Plus, Printer, Search,
  Settings, ShieldCheck, Sparkles, Star, Stethoscope, TrendingUp,
  UserRound, X, type LucideIcon,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { navigateWithSessionReload } from '@/lib/authNavigation';
import { useVetMetrics } from '@/hooks/useVetMetrics';
import {
  syncPatientToSupabase,
  deletePatientFromSupabase,
  syncConsultToSupabase,
  deleteConsultFromSupabase,
  updateConsultStatusInSupabase,
  syncBookingSlotToSupabase,
  deleteBookingSlotFromSupabase,
  updateBookingSlotStatusInSupabase,
  updateAppointmentBookingStatusInSupabase,
  deleteAppointmentBookingFromSupabase,
  fetchBookingSlotsFromSupabase,
  fetchAppointmentBookingsFromSupabase,
} from '@/lib/vetSupabaseSync';
import RoleSwitcher from './RoleSwitcher';
import VetPatientDialog from './VetPatientDialog';
import VetPatientDetailsModal from './VetPatientDetailsModal';
import VetRecordConsultModal, {
  type ConsultStatus,
  type VetConsult,
  type VetConsultDraft,
} from './VetRecordConsultModal';
import VetBookingSlotModal from './VetBookingSlotModal';
import VetClinicalIntelligence from './VetClinicalIntelligence';
import VetProfileSection from './VetProfileSection';
import VetSettingsSection from './VetSettingsSection';
import {
  type VetBookingSlotDraft,
  type VetBookingStatus,
  deleteVetBooking,
  deleteVetBookingSlot,
  ensurePaidVeterinarianRegistered,
  formatVetDisplayNameFromEmail,
  getServerPaidVeterinariansSnapshot,
  getServerVetBookingSlotsSnapshot,
  getServerVetBookingsSnapshot,
  loadPaidVeterinarians,
  loadVetBookingSlots,
  loadVetBookings,
  publishVetBookingSlot,
  saveVetBookingSlots,
  saveVetBookings,
  subscribePaidVeterinarians,
  subscribeVetBookingSlots,
  subscribeVetBookings,
  updateVetBookingSlotStatus,
  updateVetBookingStatus,
  upsertPaidVeterinarian,
} from '@/lib/vetBookings';
import {
  PATIENT_STATUS_META,
  PATIENT_STATUS_ORDER,
  type PatientStatus,
  type VetPatient,
  type VetPatientDraft,
  createStatusEvent,
  extractSavedOwners,
  getActiveWithdrawalSummary,
  getLocalIsoDate,
  getPatientStatusMeta,
  getServerVetPatientsSnapshot,
  loadStoredVetPatients,
  saveStoredVetPatients,
  subscribeVetPatients,
} from '@/lib/vetPatients';
import { extractFirstName, isEmailDerivedName } from '@/lib/userDisplayName';

type VetDashboardSection = 'overview' | 'patients' | 'schedule' | 'booking' | 'intelligence' | 'earnings' | 'reviews' | 'analytics' | 'reports' | 'profile' | 'settings';

type DialogState =
  | { kind: 'patient-details'; patientId: string }
  | { kind: 'add-patient' }
  | { kind: 'edit-patient'; patientId: string }
  | { kind: 'record-consult'; patientId?: string; consultId?: string }
  | { kind: 'publish-booking-slot' }
  | null;

type VetDashboardProps = {
  email: string;
  initialFirstName?: string;
  initialFullName?: string;
  isPaidActive?: boolean;
};

const navigation: {
  group: string;
  items: { id: VetDashboardSection; label: string; mobileLabel: string; icon: LucideIcon }[];
}[] = [
  {
    group: 'Practice',
    items: [
      { id: 'overview', label: 'Overview', mobileLabel: 'Overview', icon: Activity },
      { id: 'patients', label: 'My patients', mobileLabel: 'Patients', icon: UserRound },
      { id: 'schedule', label: 'Schedule & follow-ups', mobileLabel: 'Schedule', icon: CalendarDays },
      { id: 'booking', label: 'Bookings', mobileLabel: 'Bookings', icon: Stethoscope },
      { id: 'intelligence', label: 'Clinical intelligence', mobileLabel: 'Intel', icon: Beaker },
      { id: 'reports', label: 'Reports', mobileLabel: 'Reports', icon: FileText },
    ],
  },
  {
    group: 'Account',
    items: [
      { id: 'profile', label: 'My profile', mobileLabel: 'Profile', icon: UserRound },
      { id: 'settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
    ],
  },
];

const EMPTY_CONSULTS: VetConsult[] = [];
const consultListeners = new Set<() => void>();
const consultSnapshotCache = new Map<string, { raw: string | null; data: VetConsult[] }>();

function consultsStorageKey(email: string): string {
  return `olerai_vet_consults_v2:${email.trim().toLowerCase() || 'default'}`;
}

function getServerVetConsultsSnapshot(): VetConsult[] {
  return EMPTY_CONSULTS;
}

function subscribeVetConsults(callback: () => void): () => void {
  consultListeners.add(callback);
  if (typeof window === 'undefined') {
    return () => {
      consultListeners.delete(callback);
    };
  }
  const onStorage = () => callback();
  window.addEventListener('storage', onStorage);
  return () => {
    consultListeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

function loadStoredVetConsults(email: string): VetConsult[] {
  if (typeof window === 'undefined') return EMPTY_CONSULTS;
  const key = consultsStorageKey(email);
  try {
    window.localStorage.removeItem(`olerai_vet_consults_v1:${email.trim().toLowerCase() || 'default'}`);
    const raw = window.localStorage.getItem(key);
    const cached = consultSnapshotCache.get(key);
    if (cached && cached.raw === raw) return cached.data;

    let data: VetConsult[] = EMPTY_CONSULTS;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        data = parsed as VetConsult[];
      }
    }
    consultSnapshotCache.set(key, { raw, data });
    return data;
  } catch {
    return EMPTY_CONSULTS;
  }
}

function saveStoredVetConsults(email: string, items: VetConsult[]): void {
  if (typeof window === 'undefined') return;
  const key = consultsStorageKey(email);
  try {
    const raw = JSON.stringify(items);
    window.localStorage.setItem(key, raw);
    consultSnapshotCache.set(key, { raw, data: items });
    consultListeners.forEach((listener) => listener());
  } catch {
    // Ignore storage quota errors
  }
}

type VetReview = {
  id: string;
  farmer: string;
  location: string;
  rating: number;
  comment: string;
  time: string;
};

const VET_REVIEWS: VetReview[] = [];

function SectionHeading({
  eyebrow,
  title,
  description,
  action,
  compactMobile = false,
  prominentMobile = false,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  compactMobile?: boolean;
  prominentMobile?: boolean;
}) {
  return (
    <div
      className={`flex flex-col justify-between sm:flex-row sm:items-end ${
        compactMobile ? 'mb-3 gap-2 md:mb-6 md:gap-4' : 'mb-6 gap-4'
      }`}
    >
      <div>
        <p
          className={`font-bold tracking-[0.18em] text-[#22D3EE] ${
            prominentMobile ? 'text-[11px]' : 'text-[10px]'
          } ${compactMobile ? 'mb-1 md:mb-2' : 'mb-2'}`}
        >
          {eyebrow}
        </p>
        <h1
          className={`font-bold leading-tight text-[#F0F7FA] ${
            compactMobile
              ? `${prominentMobile ? 'text-[22px]' : 'text-xl'} md:text-3xl`
              : 'text-2xl sm:text-3xl'
          }`}
        >
          {title}
        </h1>
        {description && (
          <p
            className={`max-w-2xl text-sm leading-relaxed text-[#93B3C3] ${
              compactMobile
                ? prominentMobile
                  ? 'mt-1 text-[10px] leading-snug md:mt-2 md:text-sm'
                  : 'mt-2 hidden md:block'
                : 'mt-2'
            }`}
          >
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

function Panel({
  title,
  icon: Icon,
  action,
  className = '',
  children,
}: {
  title: string;
  icon: LucideIcon;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`min-w-0 rounded-lg border border-[#1C3A4A] bg-[#062E40] p-3 sm:p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <h2 className="flex min-w-0 items-center gap-2 text-sm font-bold text-[#F0F7FA]">
          <Icon aria-hidden="true" className="size-4 shrink-0 text-[#22D3EE]" />
          <span className="min-w-0 break-words">{title}</span>
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone = 'cyan',
  isLoading = false,
  error = null,
  onRetry,
}: {
  label: string;
  value: string;
  detail?: string;
  icon: LucideIcon;
  tone?: 'cyan' | 'green' | 'amber' | 'blue' | 'purple';
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const colors: Record<'cyan' | 'green' | 'amber' | 'blue' | 'purple', string> = {
    green: 'text-[#6EE7B7] bg-[#34D399]/10 border-[#34D399]/20',
    amber: 'text-[#FCD34D] bg-[#FBBF24]/10 border-[#FBBF24]/20',
    cyan: 'text-[#67E8F9] bg-[#22D3EE]/10 border-[#22D3EE]/20',
    blue: 'text-[#93C5FD] bg-[#60A5FA]/10 border-[#60A5FA]/20',
    purple: 'text-[#D8B4FE] bg-[#C084FC]/10 border-[#C084FC]/20',
  };
  return (
    <article className="relative min-w-0 overflow-hidden rounded-lg border border-[#1C3A4A] bg-[#062E40] p-3 transition-colors hover:border-[#22D3EE]/40 sm:p-5">
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-[#22D3EE]/70 to-transparent"
      />
      <div className="mb-3 flex items-start justify-between gap-2 sm:mb-4">
        <div className="min-w-0">
          <p className="break-words text-[9px] font-bold uppercase tracking-[0.08em] text-[#7A95A3] sm:text-[10px] sm:tracking-[0.12em]">
            {label}
          </p>
          {error && (
            <span
              title={error}
              className="mt-1 inline-flex items-center gap-1 rounded bg-[#EF4444]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#FCA5A5]"
            >
              <AlertTriangle className="size-3" />
              Sync err
            </span>
          )}
        </div>
        <span className={`flex size-7 shrink-0 items-center justify-center rounded-md border sm:size-8 ${colors[tone]}`}>
          <Icon aria-hidden="true" className="size-3.5 sm:size-4" />
        </span>
      </div>

      {isLoading ? (
        <div className="animate-pulse space-y-2 py-1">
          <div className="h-7 w-full max-w-24 rounded bg-[#1C3A4A]/70" />
          {detail && <div className="h-3 w-full max-w-32 rounded bg-[#1C3A4A]/40" />}
        </div>
      ) : (
        <>
          <p className="break-words text-base font-black leading-none tracking-tight text-[#F0F7FA] min-[400px]:text-lg sm:text-[1.7rem]">
            {value}
          </p>
          {error ? (
            <div className="mt-2 flex items-center gap-2">
              <p className="truncate text-[10px] text-[#FCA5A5]">{error}</p>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="shrink-0 text-[10px] text-[#22D3EE] underline hover:text-[#67E8F9]"
                >
                  Retry
                </button>
              )}
            </div>
          ) : (
            detail && <p className="mt-2 text-[10px] leading-snug text-[#93B3C3]">{detail}</p>
          )}
        </>
      )}
    </article>
  );
}

function QuickAction({
  icon: Icon,
  title,
  note,
  highlights,
  actionLabel,
  mobileActionLabel,
  tone,
  onClick,
  compactOnMobile = false,
}: {
  icon: LucideIcon;
  title: string;
  note: string;
  highlights?: string[];
  actionLabel: string;
  mobileActionLabel?: string;
  tone: 'green' | 'amber' | 'cyan' | 'blue' | 'gold';
  onClick: () => void;
  compactOnMobile?: boolean;
}) {
  const color = {
    green: 'bg-[#34D399]/10 text-[#6EE7B7] border-[#34D399]/25 group-hover:bg-[#34D399]/20 group-hover:border-[#34D399]/50',
    amber: 'bg-[#FBBF24]/10 text-[#FCD34D] border-[#FBBF24]/25 group-hover:bg-[#FBBF24]/20 group-hover:border-[#FBBF24]/50',
    cyan: 'bg-[#22D3EE]/10 text-[#67E8F9] border-[#22D3EE]/25 group-hover:bg-[#22D3EE]/20 group-hover:border-[#22D3EE]/50',
    blue: 'bg-[#60A5FA]/10 text-[#93C5FD] border-[#60A5FA]/25 group-hover:bg-[#60A5FA]/20 group-hover:border-[#60A5FA]/50',
    gold: 'bg-[#F3C96A]/10 text-[#F3C96A] border-[#F3C96A]/25 group-hover:bg-[#F3C96A]/20 group-hover:border-[#F3C96A]/50',
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex w-full min-w-0 border border-[#1C3A4A] bg-[#062E40] text-left transition-all duration-200 hover:-translate-y-1.5 hover:border-[#22D3EE]/50 hover:bg-[#09394F] hover:shadow-2xl ${compactOnMobile ? 'min-h-[88px] min-[375px]:min-h-[120px] max-[374px]:min-h-[80px] flex-row items-center justify-start gap-2 rounded-xl px-2 py-2 max-[374px]:px-1 max-[374px]:py-1 md:min-h-[400px] md:flex-col md:items-stretch md:justify-between md:gap-3 md:rounded-2xl md:p-8 lg:min-h-[440px] lg:p-9' : 'min-h-[360px] flex-col justify-between rounded-2xl p-6 sm:min-h-[400px] sm:p-8 lg:min-h-[440px] lg:p-9'}`}
    >
      <div className={compactOnMobile ? 'shrink-0 md:w-full' : ''}>
        <div className={`flex items-start justify-between gap-4 ${compactOnMobile ? 'w-auto md:w-full' : 'w-full'}`}>
          <span className={`flex items-center justify-center border transition-all duration-200 group-hover:scale-105 ${compactOnMobile ? `size-9 rounded-lg max-[374px]:size-8 md:size-[4.5rem] md:rounded-xl ${color[tone]}` : `size-16 rounded-xl sm:size-[4.5rem] ${color[tone]}`}`}>
            <Icon className={compactOnMobile ? 'size-4 md:size-9' : 'size-8 sm:size-9'} aria-hidden="true" />
          </span>
          <span className={`items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[#7A95A3] transition-all group-hover:border-[#22D3EE]/40 group-hover:bg-[#22D3EE]/15 group-hover:text-[#22D3EE] ${compactOnMobile ? 'hidden size-9 md:flex' : 'flex size-9'}`}>
            <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
          </span>
        </div>
      </div>

      <div className={compactOnMobile ? 'min-w-0 flex-1 md:mt-6' : 'mt-5 sm:mt-6'}>
        <span className={`block text-lg font-bold text-[#F0F7FA] transition-colors group-hover:text-white ${compactOnMobile ? 'text-xs leading-tight max-[374px]:text-[11px] md:text-xl lg:text-2xl' : 'sm:text-xl lg:text-2xl'}`}>
          {title}
        </span>
        <p className={`mt-2.5 text-sm leading-relaxed text-[#B8CDD8] sm:text-base ${compactOnMobile ? 'hidden md:block' : ''}`}>
          {note}
        </p>
        {compactOnMobile && <span className="mt-0.5 inline-flex items-center gap-1 text-[9px] font-bold text-[#22D3EE] md:hidden">{mobileActionLabel ?? actionLabel}<ArrowRight className="size-3" aria-hidden="true" /></span>}
        {highlights && highlights.length > 0 && (
          <div className={`mt-4 flex flex-wrap gap-1.5 ${compactOnMobile ? 'hidden md:flex' : ''}`}>
            {highlights.map((item) => (
              <span key={item} className="rounded-md border border-[#1C3A4A] bg-[#042230] px-2.5 py-1 text-[10px] font-semibold text-[#B8CDD8] sm:text-[11px]">
                {item}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className={compactOnMobile ? 'mt-6 hidden border-t border-[#1C3A4A]/80 pt-4 md:block' : 'mt-6 border-t border-[#1C3A4A]/80 pt-4'}>
        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#22D3EE] transition-all group-hover:gap-2.5 group-hover:text-[#67E8F9] sm:text-base">
          {actionLabel} <ArrowRight className="size-4" aria-hidden="true" />
        </span>
      </div>
    </button>
  );
}

function EmptyState({ title, note, icon: Icon, actionLabel, onAction }: { title: string; note: string; icon: LucideIcon; actionLabel?: string; onAction?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <div className="mb-3 flex size-16 items-center justify-center rounded-full border border-[#1C3A4A]/60 bg-[#042230]/60">
        <Icon className="size-6 text-[#7A95A3]" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-bold text-[#F0F7FA]">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-[#7A95A3]">{note}</p>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className="mt-5 inline-flex min-h-9 items-center gap-2 rounded-md border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-3 text-[10px] font-bold text-[#67E8F9] hover:bg-[#22D3EE]/20">{actionLabel}</button>
      )}
    </div>
  );
}

function notify(message: string) {
  const el = document.getElementById('vet-toast');
  if (!el) return;
  el.textContent = message;
  el.classList.remove('opacity-0', 'translate-y-4');
  el.classList.add('opacity-100', 'translate-y-0');
  setTimeout(() => { el.classList.remove('opacity-100', 'translate-y-0'); el.classList.add('opacity-0', 'translate-y-4'); }, 3000);
}

function createRecordId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export default function VeterinarianDashboard({
  email,
  initialFirstName,
  initialFullName,
  isPaidActive = true,
}: VetDashboardProps) {
  const [activeSection, setActiveSection] = useState<VetDashboardSection>('overview');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [patientSearch, setPatientSearch] = useState('');
  const [patientFilter, setPatientFilter] = useState('All');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [bookingFilter, setBookingFilter] = useState<'All' | 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled'>('All');
  const [bookingSearch, setBookingSearch] = useState('');
  const [editingListing, setEditingListing] = useState(false);
  const [scheduleFilter, setScheduleFilter] = useState<'all' | ConsultStatus>('all');
  const [scheduleSearch, setScheduleSearch] = useState('');
  const [reportCategory, setReportCategory] = useState<'all' | 'patients' | 'withdrawals' | 'consults' | 'bookings'>('all');
  const [reportStatusFilter, setReportStatusFilter] = useState<'All' | PatientStatus>('All');
  const paidVets = useSyncExternalStore(
    subscribePaidVeterinarians,
    loadPaidVeterinarians,
    getServerPaidVeterinariansSnapshot,
  );
  const myPaidListing = useMemo(
    () => paidVets.find((v) => v.vetEmail.toLowerCase() === email.trim().toLowerCase()) ?? null,
    [paidVets, email],
  );
  const preferredFullName = useMemo(() => {
    if (initialFullName?.trim() && !isEmailDerivedName(initialFullName, email)) {
      return initialFullName.trim();
    }
    if (
      initialFirstName?.trim() &&
      initialFirstName.trim().toLowerCase() !== 'doctor' &&
      !isEmailDerivedName(initialFirstName, email)
    ) {
      return initialFirstName.trim();
    }
    return '';
  }, [initialFullName, initialFirstName, email]);

  const resolvedDirectoryFullName =
    myPaidListing?.fullName && !isEmailDerivedName(myPaidListing.fullName, email)
      ? myPaidListing.fullName
      : preferredFullName || formatVetDisplayNameFromEmail(email);

  const vetFirstName = useMemo(
    () => extractFirstName([myPaidListing?.fullName, initialFirstName, initialFullName], email, 'Doctor'),
    [myPaidListing?.fullName, initialFirstName, initialFullName, email],
  );

  useEffect(() => {
    ensurePaidVeterinarianRegistered(email, isPaidActive, preferredFullName);
  }, [email, isPaidActive, preferredFullName]);

  useEffect(() => {
    let active = true;
    async function hydrateBookingsFromSupabase() {
      const [remoteSlots, remoteBookings] = await Promise.all([
        fetchBookingSlotsFromSupabase(),
        fetchAppointmentBookingsFromSupabase(),
      ]);
      if (!active) return;
      if (remoteSlots.length > 0) {
        const local = loadVetBookingSlots();
        const merged = [...remoteSlots];
        for (const l of local) {
          if (!merged.some((m) => m.id === l.id)) {
            merged.push(l);
          }
        }
        saveVetBookingSlots(merged);
      }
      if (remoteBookings.length > 0) {
        const localB = loadVetBookings();
        const mergedB = [...remoteBookings];
        for (const l of localB) {
          if (!mergedB.some((m) => m.id === l.id)) {
            mergedB.push(l);
          }
        }
        saveVetBookings(mergedB);
      }
    }
    void hydrateBookingsFromSupabase();
    return () => {
      active = false;
    };
  }, []);

  const allBookingSlots = useSyncExternalStore(
    subscribeVetBookingSlots,
    loadVetBookingSlots,
    getServerVetBookingSlotsSnapshot,
  );
  const allBookings = useSyncExternalStore(
    subscribeVetBookings,
    loadVetBookings,
    getServerVetBookingsSnapshot,
  );
  const bookingSlots = useMemo(
    () =>
      allBookingSlots.filter(
        (s) => !s.vetEmail || s.vetEmail.toLowerCase() === email.trim().toLowerCase(),
      ),
    [allBookingSlots, email],
  );
  const bookings = useMemo(
    () =>
      allBookings.filter(
        (b) => !b.vetEmail || b.vetEmail.toLowerCase() === email.trim().toLowerCase(),
      ),
    [allBookings, email],
  );

  const handlePublishBookingSlot = (draft: VetBookingSlotDraft) => {
    const published = publishVetBookingSlot(draft);
    void syncBookingSlotToSupabase(published);
    if (isPaidActive) {
      upsertPaidVeterinarian({
        vetEmail: email,
        fullName: draft.vetName,
        practiceName: draft.practiceName,
        professionalTitle: myPaidListing?.professionalTitle ?? 'Licensed Veterinary Officer',
        specialty: myPaidListing?.specialty ?? 'Dairy, Beef Cattle & Small Ruminants',
        county: draft.location,
        serviceArea: myPaidListing?.serviceArea ?? 'On-farm & clinic consultations',
        phone: draft.phone || myPaidListing?.phone || '+254 700 000 000',
        availabilityHours: myPaidListing?.availabilityHours ?? `${draft.startTime} – ${draft.endTime}`,
        consultationFee: draft.fee,
        isPaidSubscriber: true,
        isVisible: myPaidListing ? myPaidListing.isVisible : true,
      });
    }
    notify(`Booking slot published for ${draft.date} (${draft.startTime}–${draft.endTime}). Visible to farmers.`);
    setDialog(null);
  };

  const handleBookingStatusChange = (bookingId: string, status: VetBookingStatus) => {
    updateVetBookingStatus(bookingId, status);
    void updateAppointmentBookingStatusInSupabase(bookingId, status);
    notify(`Booking marked as ${status}.`);
  };

  const handleRemoveBooking = (bookingId: string) => {
    deleteVetBooking(bookingId);
    void deleteAppointmentBookingFromSupabase(bookingId);
    notify('Booking removed.');
  };

  const handleToggleSlotStatus = (slotId: string, currentStatus: 'open' | 'booked' | 'closed') => {
    const nextStatus = currentStatus === 'closed' ? 'open' : 'closed';
    updateVetBookingSlotStatus(slotId, nextStatus);
    void updateBookingSlotStatusInSupabase(slotId, nextStatus);
    notify(nextStatus === 'open' ? 'Booking slot reopened for farmers.' : 'Booking slot closed.');
  };

  const handleDeleteSlot = (slotId: string) => {
    deleteVetBookingSlot(slotId);
    void deleteBookingSlotFromSupabase(slotId);
    notify('Booking slot deleted.');
  };
  const getPatientsSnapshot = useCallback(() => loadStoredVetPatients(email), [email]);
  const patients = useSyncExternalStore(
    subscribeVetPatients,
    getPatientsSnapshot,
    getServerVetPatientsSnapshot,
  );
  const setPatients = useCallback(
    (updater: (current: VetPatient[]) => VetPatient[]) => {
      const next = updater(loadStoredVetPatients(email));
      saveStoredVetPatients(email, next);
    },
    [email],
  );

  const getConsultsSnapshot = useCallback(() => loadStoredVetConsults(email), [email]);
  const consults = useSyncExternalStore(
    subscribeVetConsults,
    getConsultsSnapshot,
    getServerVetConsultsSnapshot,
  );
  const setConsults = useCallback(
    (updater: (current: VetConsult[]) => VetConsult[]) => {
      const next = updater(loadStoredVetConsults(email));
      saveStoredVetConsults(email, next);
    },
    [email],
  );

  const savedOwners = useMemo(() => extractSavedOwners(patients), [patients]);

  const handleSaveConsult = (draft: VetConsultDraft, existingConsultId?: string) => {
    const today = getLocalIsoDate();
    const { updatePatientStatus, ...consultFields } = draft;

    const consultRecord: VetConsult = existingConsultId
      ? { id: existingConsultId, ...consultFields }
      : {
          id: createRecordId('C'),
          ...consultFields,
        };

    if (existingConsultId) {
      setConsults((current) =>
        current.map((item) => (item.id === existingConsultId ? consultRecord : item)),
      );
      notify(`Consultation for ${consultFields.patient} updated (${consultFields.status}).`);
    } else {
      setConsults((current) => [consultRecord, ...current]);
      notify(`Consultation logged for ${consultFields.patient} (${consultFields.status}).`);
    }

    const syncTasks: Promise<unknown>[] = [syncConsultToSupabase(consultRecord)];

    if (consultFields.patientId && (consultFields.followUpDate || updatePatientStatus || consultFields.status === 'completed')) {
      setPatients((current) =>
        current.map((patient) => {
          if (patient.id !== consultFields.patientId) return patient;
          const nextStatus = updatePatientStatus ?? patient.status;
          const statusChanged = nextStatus !== patient.status;
          const nextHistory = statusChanged
            ? [
                createStatusEvent(
                  nextStatus,
                  consultFields.diagnosis
                    ? `Consult (${consultFields.type}): ${consultFields.diagnosis}`
                    : `Updated during ${consultFields.type}.`,
                  patient.status,
                ),
                ...patient.statusHistory,
              ]
            : patient.statusHistory;

          const updatedPatient = {
            ...patient,
            status: nextStatus,
            statusUpdatedAt: statusChanged ? today : patient.statusUpdatedAt,
            statusHistory: nextHistory,
            lastVisit: consultFields.status === 'completed' ? consultFields.date : patient.lastVisit,
            nextDue: consultFields.followUpDate || patient.nextDue,
            updatedAt: today,
          };
          syncTasks.push(syncPatientToSupabase(updatedPatient));
          return updatedPatient;
        }),
      );
    }

    void Promise.all(syncTasks).finally(() => {
      void supabaseMetrics.refetch();
    });

    setDialog(null);
  };

  const handleConsultStatusQuickUpdate = (consultId: string, nextStatus: ConsultStatus) => {
    setConsults((current) =>
      current.map((item) =>
        item.id === consultId ? { ...item, status: nextStatus } : item,
      ),
    );
    void updateConsultStatusInSupabase(consultId, nextStatus).finally(() => {
      void supabaseMetrics.refetch();
    });
    notify(`Schedule entry marked as ${nextStatus}.`);
  };

  const handleDeleteConsult = (consultId: string) => {
    setConsults((current) => current.filter((item) => item.id !== consultId));
    void deleteConsultFromSupabase(consultId).finally(() => {
      void supabaseMetrics.refetch();
    });
    notify('Consultation entry removed.');
  };

  const handleLogout = async () => {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    navigateWithSessionReload('/login?authError=logged_out');
  };

  const selectSection = (section: VetDashboardSection) => {
    setActiveSection(section);
  };

  const handleHeaderSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && patientSearch.trim()) {
      selectSection('patients');
    }
  };

  const handleSavePatient = (draft: VetPatientDraft, existingId?: string) => {
    const today = getLocalIsoDate();
    const { statusNote, ...fields } = draft;

    if (existingId) {
      let updatedRecord: VetPatient | null = null;
      setPatients((current) =>
        current.map((patient) => {
          if (patient.id !== existingId) return patient;
          const statusChanged = patient.status !== fields.status;
          const shouldAppendEvent = statusChanged || Boolean(statusNote);
          const nextHistory = shouldAppendEvent
            ? [
                createStatusEvent(
                  fields.status,
                  statusNote ||
                    `Status updated to ${getPatientStatusMeta(fields.status).label} during record edit.`,
                  patient.status,
                ),
                ...patient.statusHistory,
              ]
            : patient.statusHistory;

          updatedRecord = {
            ...patient,
            ...fields,
            statusUpdatedAt: shouldAppendEvent ? today : patient.statusUpdatedAt,
            statusHistory: nextHistory,
            updatedAt: today,
          };
          return updatedRecord;
        }),
      );
      if (updatedRecord) {
        void syncPatientToSupabase(updatedRecord).finally(() => {
          void supabaseMetrics.refetch();
        });
      }
      notify(`${fields.name}'s record updated (${getPatientStatusMeta(fields.status).label}).`);
      setDialog(null);
      return;
    }

    const newId = createRecordId('P');
    const newRecord: VetPatient = {
      id: newId,
      ...fields,
      statusUpdatedAt: today,
      statusHistory: [
        createStatusEvent(
          fields.status,
          statusNote ||
            (fields.primaryDiagnosis
              ? `Initial intake: ${fields.primaryDiagnosis}`
              : `Patient registered as ${getPatientStatusMeta(fields.status).label}.`),
        ),
      ],
      lastVisit: today,
      createdAt: today,
      updatedAt: today,
    };

    setPatients((current) => [newRecord, ...current]);
    void syncPatientToSupabase(newRecord).finally(() => {
      void supabaseMetrics.refetch();
    });
    notify(`${fields.name} registered as a patient (${getPatientStatusMeta(fields.status).label}).`);
    setDialog(null);
  };

  const handleDeletePatient = (patientId: string) => {
    setPatients((current) => current.filter((p) => p.id !== patientId));
    void deletePatientFromSupabase(patientId).finally(() => {
      void supabaseMetrics.refetch();
    });
    notify('Patient record deleted.');
    setDialog(null);
  };

  const handlePatientStatusUpdate = (patientId: string, status: PatientStatus, note: string) => {
    const today = getLocalIsoDate();
    let updatedRecord: VetPatient | null = null;
    setPatients((current) =>
      current.map((patient) => {
        if (patient.id !== patientId) return patient;
        updatedRecord = {
          ...patient,
          status,
          statusUpdatedAt: today,
          statusHistory: [
            createStatusEvent(status, note, patient.status),
            ...patient.statusHistory,
          ],
          updatedAt: today,
        };
        return updatedRecord;
      }),
    );
    if (updatedRecord) {
      void syncPatientToSupabase(updatedRecord).finally(() => {
        void supabaseMetrics.refetch();
      });
    }
    notify(`Status updated to ${getPatientStatusMeta(status).label}.`);
  };

  const filteredPatients = useMemo(() => {
    return patients.filter((p) => {
      const matchSearch =
        p.name.toLowerCase().includes(patientSearch.toLowerCase()) ||
        p.tag.toLowerCase().includes(patientSearch.toLowerCase()) ||
        p.owner.toLowerCase().includes(patientSearch.toLowerCase()) ||
        p.location.toLowerCase().includes(patientSearch.toLowerCase());
      const normalizedFilter = patientFilter.toLowerCase().replace(/\s+/g, '-');
      const matchFilter =
        patientFilter === 'All' ||
        p.status === normalizedFilter ||
        (patientFilter === 'Attention' && p.status === 'attention') ||
        (patientFilter === 'Needs attention' && p.status === 'attention');
      return matchSearch && matchFilter;
    });
  }, [patients, patientSearch, patientFilter]);

  const activePatients = useMemo(() => patients.filter((p) => p.status !== 'healthy').length, [patients]);
  const todaysConsults = useMemo(
    () => consults.filter((c) => c.date === getLocalIsoDate()).length,
    [consults],
  );
  const totalEarnings = useMemo(
    () =>
      consults
        .filter((c) => c.status === 'completed')
        .reduce((sum, c) => sum + (Number.isFinite(c.fee) ? c.fee : 0), 0),
    [consults],
  );
  const pendingFollowUps = useMemo(
    () => patients.filter((p) => p.nextDue === getLocalIsoDate()).length,
    [patients],
  );

  const supabaseMetrics = useVetMetrics({
    fallbackActivePatients: activePatients,
    fallbackTodaysConsults: todaysConsults,
    fallbackMonthEarnings: totalEarnings,
    fallbackFollowUpsDue: pendingFollowUps,
  });

  const practiceCounty = useMemo(() => {
    const clean = (myPaidListing?.county ?? '').trim();
    return clean || 'Bomet County';
  }, [myPaidListing?.county]);

  const weatherLocationLabel = useMemo(() => {
    const stripped = practiceCounty.replace(/\s+county$/i, '').trim();
    return stripped || 'Bomet';
  }, [practiceCounty]);

  const healthyPatientsCount = useMemo(
    () => patients.filter((p) => p.status === 'healthy' || p.status === 'recovered').length,
    [patients],
  );
  const needsCarePatientsCount = Math.max(0, patients.length - healthyPatientsCount);
  const healthyPatientPercent = patients.length
    ? (healthyPatientsCount / patients.length) * 100
    : 0;

  const renderOverview = () => {
    const todayLocal = getLocalIsoDate();
    const todayList = consults.filter((c) => c.date === todayLocal);
    const activityItems = [
      ...consults.map((c) => ({
        id: `consult-${c.id}`,
        icon: Stethoscope,
        tone:
          c.status === 'completed'
            ? 'border-[#34D399]/25 bg-[#34D399]/10 text-[#6EE7B7]'
            : c.status === 'missed'
            ? 'border-[#FB7185]/25 bg-[#FB7185]/10 text-[#FDA4AF]'
            : 'border-[#22D3EE]/25 bg-[#22D3EE]/10 text-[#67E8F9]',
        title: `${c.type} · ${c.patient} (${c.owner})`,
        time: `${c.date} · ${c.time}`,
        badge: c.fee > 0 ? `KSh ${c.fee.toLocaleString('en-KE')}` : c.status,
        sortKey: `${c.date}T${c.time}`,
      })),
      ...patients.map((p) => {
        const latest = p.statusHistory[0];
        return {
          id: `patient-${p.id}`,
          icon: UserRound,
          tone: 'border-[#22D3EE]/25 bg-[#22D3EE]/10 text-[#67E8F9]',
          title: `${latest ? `Patient ${getPatientStatusMeta(latest.status).label}` : 'Registered'} · ${p.name} (${p.owner})`,
          time: latest ? `${latest.date} · ${latest.time}` : p.updatedAt,
          badge: p.tag,
          sortKey: `${latest?.date || p.updatedAt}T${latest?.time || '00:00'}`,
        };
      }),
    ]
      .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
      .slice(0, 6);

    return (
      <div className="flex flex-col">
        <div className="order-1">
          <SectionHeading
            eyebrow="PRACTICE OVERVIEW / LIVE CLINICAL DATA"
            title={`Welcome back, ${vetFirstName}.`}
            description={`${practiceCounty} · Your practice at a glance`}
            compactMobile
            prominentMobile
            action={
              <div className="flex flex-row items-stretch gap-2 max-[374px]:gap-1.5 sm:flex-col sm:items-stretch lg:flex-row lg:items-center">
                <div
                  role="group"
                  aria-label="Practice weather forecast"
                  className="flex min-h-12 min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-[#22D3EE]/20 bg-gradient-to-r from-[#062E40] via-[#062738] to-[#083347] px-2 py-1.5 shadow-[0_8px_24px_rgba(34,211,238,0.07)] sm:min-h-14 sm:px-2.5 sm:py-2"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-[#22D3EE]/20 bg-[#22D3EE]/10 text-[#67E8F9] sm:size-9">
                    <CloudSun aria-hidden="true" className="size-4 sm:size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[9px] font-bold tracking-[0.08em] text-[#67E8F9]">
                      {weatherLocationLabel.toUpperCase()}
                      <span className="hidden sm:inline"> · SAMPLE FORECAST</span>
                    </p>
                    <p className="truncate text-[10px] font-semibold text-[#F0F7FA] sm:text-[11px]">
                      Partly cloudy
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-black tracking-tight text-[#F0F7FA]">
                      24<span className="text-xs text-[#67E8F9]">°C</span>
                    </p>
                    <p className="hidden text-[8px] font-semibold text-[#93B3C3] sm:block">
                      L 18° · H 27°
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDialog({ kind: 'add-patient' })}
                  className="inline-flex min-h-11 shrink-0 self-center items-center gap-1.5 rounded-md bg-[#22D3EE] px-2.5 text-sm font-bold text-[#031A26] transition-colors hover:bg-[#67E8F9] max-[374px]:min-h-10 max-[374px]:gap-1.5 max-[374px]:px-2 max-[374px]:text-[11px] sm:min-h-10 sm:px-4 sm:text-sm"
                >
                  <Plus className="size-4 max-[374px]:size-3.5" /> Add patient
                </button>
              </div>
            }
          />
        </div>

        <section
          aria-label="Practice and patient health summary"
          className="order-3 md:order-2 mb-5 sm:mb-7 rounded-xl border border-[#1C3A4A] bg-[#062E40] p-2.5 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">
                Practice at a glance
              </p>
              <p className="mt-0.5 flex items-baseline gap-1.5">
                <strong className="text-lg font-black leading-none text-[#F0F7FA] sm:text-xl">
                  {patients.length}
                </strong>
                <span className="text-[9px] font-medium text-[#93B3C3] sm:text-[10px]">
                  {patients.length === 1 ? 'patient tracked' : 'patients tracked'}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-[#22D3EE]/20 bg-[#22D3EE]/[0.06] px-1.5 py-1.5 sm:gap-2 sm:px-2.5">
              <CalendarDays aria-hidden="true" className="size-3.5 text-[#67E8F9] sm:size-4" />
              <span className="text-[8px] font-bold uppercase tracking-wide text-[#93B3C3] sm:text-[9px]">
                Consults today
              </span>
              <strong className="text-xs font-black text-[#F0F7FA] sm:text-sm">
                {supabaseMetrics.todaysConsults.data}
              </strong>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 text-[9px] font-bold uppercase tracking-wide text-[#7A95A3]">
            <span>Patient health</span>
            <span>
              {patients.length ? `${Math.round(healthyPatientPercent)}% healthy` : 'No patient data yet'}
            </span>
          </div>
          <div
            role="img"
            aria-label={`Patient health: ${healthyPatientsCount} healthy and ${needsCarePatientsCount} needing care out of ${patients.length} patients.`}
            className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-[#1C3A4A]"
          >
            {patients.length > 0 && (
              <>
                <span
                  aria-hidden="true"
                  className="h-full bg-[#34D399] transition-[width]"
                  style={{ width: `${healthyPatientPercent}%` }}
                />
                <span
                  aria-hidden="true"
                  className="h-full bg-[#FBBF24] transition-[width]"
                  style={{ width: `${100 - healthyPatientPercent}%` }}
                />
              </>
            )}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-[10px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#B8CDD8]">
              <span aria-hidden="true" className="size-2 rounded-full bg-[#34D399]" />
              Healthy <strong className="text-[#F0F7FA]">{healthyPatientsCount}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#B8CDD8]">
              <span aria-hidden="true" className="size-2 rounded-full bg-[#FBBF24]" />
              Needs care <strong className="text-[#F0F7FA]">{needsCarePatientsCount}</strong>
            </span>
          </div>
        </section>

        <div className="order-4 md:order-3 mb-5 grid grid-cols-2 gap-2 sm:mb-7 sm:gap-4 lg:grid-cols-4">
          <MetricCard
            label="Active patients"
            value={String(supabaseMetrics.activePatients.data)}
            detail="Needs follow-up or care"
            icon={AlertTriangle}
            tone="amber"
            isLoading={supabaseMetrics.activePatients.isLoading}
            error={supabaseMetrics.activePatients.error}
            onRetry={supabaseMetrics.refetch}
          />
          <MetricCard
            label="Consults today"
            value={String(supabaseMetrics.todaysConsults.data)}
            detail="Scheduled for today"
            icon={CalendarDays}
            tone="cyan"
            isLoading={supabaseMetrics.todaysConsults.isLoading}
            error={supabaseMetrics.todaysConsults.error}
            onRetry={supabaseMetrics.refetch}
          />
          <MetricCard
            label="Earnings this month"
            value={`KSh ${supabaseMetrics.monthEarnings.data.toLocaleString('en-KE')}`}
            detail="Completed consultations"
            icon={Coins}
            tone="green"
            isLoading={supabaseMetrics.monthEarnings.isLoading}
            error={supabaseMetrics.monthEarnings.error}
            onRetry={supabaseMetrics.refetch}
          />
          <MetricCard
            label="Follow-ups due"
            value={String(supabaseMetrics.followUpsDue.data)}
            detail="Due today"
            icon={Clock}
            tone="blue"
            isLoading={supabaseMetrics.followUpsDue.isLoading}
            error={supabaseMetrics.followUpsDue.error}
            onRetry={supabaseMetrics.refetch}
          />
        </div>

        <section aria-label="Veterinarian quick actions" className="order-2 md:order-4 mb-7">
          <SectionHeading
            eyebrow="PRACTICE TOOLS"
            title="Quick actions"
            description="Pick up a common task without leaving your overview."
            compactMobile
          />
          <div className="grid grid-cols-2 gap-2 md:gap-5">
            <QuickAction
              icon={UserRound}
              title="My patients"
              note="Open every patient record, update health status, and track treatment and follow-up history."
              highlights={['Health status', 'Patient records', 'Follow-ups']}
              actionLabel="Open patients"
              mobileActionLabel="Patients"
              tone="cyan"
              compactOnMobile
              onClick={() => selectSection('patients')}
            />
            <QuickAction
              icon={CalendarDays}
              title="Schedule & follow-ups"
              note="Review today's visits, upcoming consultations, and patients that are due for follow-up care."
              highlights={["Today's visits", 'Due follow-ups', 'Upcoming care']}
              actionLabel="Open schedule"
              mobileActionLabel="Schedule"
              tone="blue"
              compactOnMobile
              onClick={() => selectSection('schedule')}
            />
            <QuickAction
              icon={Stethoscope}
              title="Bookings"
              note="Confirm farmer visit requests, publish booking slots, and keep your appointment calendar organised."
              highlights={['Visit requests', 'Open slots', 'Farm locations']}
              actionLabel="Manage bookings"
              mobileActionLabel="Bookings"
              tone="amber"
              compactOnMobile
              onClick={() => selectSection('booking')}
            />
            <QuickAction
              icon={Beaker}
              title="Clinical intelligence"
              note="Track common livestock diseases, veterinary drug utilization, and antimicrobial stewardship trends."
              highlights={['Disease trends', 'Drug usage', 'Outbreak watch']}
              actionLabel="Open intelligence"
              mobileActionLabel="Clinical intel"
              tone="blue"
              compactOnMobile
              onClick={() => selectSection('intelligence')}
            />
            <QuickAction
              icon={FileText}
              title="Practice reports"
              note="Generate clinical health summaries, drug withdrawal alerts, and consultation revenue reports."
              highlights={['Health summary', 'Withdrawal alerts', 'CSV export']}
              actionLabel="Open reports"
              mobileActionLabel="Reports"
              tone="green"
              compactOnMobile
              onClick={() => selectSection('reports')}
            />
            <QuickAction
              icon={Plus}
              title="Record consultation"
              note="Log a field visit, clinical diagnosis, prescribed treatment, fee, and next follow-up date."
              highlights={['Clinical notes', 'Treatment log', 'Follow-up date']}
              actionLabel="Record consult"
              mobileActionLabel="New consult"
              tone="gold"
              compactOnMobile
              onClick={() => setDialog({ kind: 'record-consult' })}
            />
          </div>
        </section>

        <Panel
          title="Today's schedule"
          icon={CalendarDays}
          className="order-5 mt-2"
          action={
            <button
              type="button"
              onClick={() => selectSection('schedule')}
              className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9] hover:text-white"
            >
              View all
            </button>
          }
        >
          {todayList.length ? (
            <div className="divide-y divide-[#1C3A4A]">
              {todayList.map((c) => (
                <div key={c.id} className="flex items-start gap-2.5 py-3 first:pt-0 last:pb-0 sm:items-center sm:gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-[#22D3EE]/25 bg-[#22D3EE]/10 text-[#67E8F9]">
                    <CalendarDays aria-hidden="true" className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <p className="min-w-0 break-words text-xs font-semibold text-[#F0F7FA]">{c.patient}</p>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                          c.status === 'completed'
                            ? 'border-[#34D399]/30 bg-[#34D399]/10 text-[#6EE7B7]'
                            : c.status === 'missed'
                            ? 'border-[#FB7185]/30 bg-[#FB7185]/10 text-[#FDA4AF]'
                            : 'border-[#22D3EE]/30 bg-[#22D3EE]/10 text-[#67E8F9]'
                        }`}
                      >
                        {c.status === 'completed' ? 'Done' : c.status === 'missed' ? 'Missed' : 'Upcoming'}
                      </span>
                    </div>
                    <p className="mt-0.5 break-words text-[10px] text-[#93B3C3]">
                      {c.owner} · {c.type} · {c.time}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No recorded activity"
              note="No consultations scheduled for today. Use Record consultation to schedule a visit."
              icon={CalendarDays}
            />
          )}
        </Panel>

        <Panel
          title="Recent activity"
          icon={Activity}
          className="order-6 mt-5 sm:mt-6"
          action={
            <span className="shrink-0 whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">
              Live · practice
            </span>
          }
        >
          {activityItems.length ? (
            <div className="divide-y divide-[#1C3A4A]">
              {activityItems.map((item) => (
                <div key={item.id} className="flex items-start gap-2.5 py-3 first:pt-0 last:pb-0 sm:items-center sm:gap-3">
                  <span className={`flex size-9 shrink-0 items-center justify-center rounded-md border ${item.tone}`}>
                    <item.icon aria-hidden="true" className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 break-words text-xs font-semibold text-[#F0F7FA]">{item.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <p className="text-[10px] text-[#7A95A3]">{item.time}</p>
                      {item.badge && (
                        <span className="shrink-0 rounded-full border border-[#1C3A4A] bg-[#042230] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#93B3C3]">
                          {item.badge}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No recorded activity"
              note="No recorded activity yet. Activity will appear here automatically as you add patients, update statuses, or record consultations."
              icon={Activity}
            />
          )}
        </Panel>

        <div className="order-7 mt-4 flex items-center gap-3 rounded-lg border border-[#F3C96A]/30 bg-[#F3C96A]/[0.06] p-3 sm:mt-5 sm:gap-4 sm:p-6">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#E49B0F]/15 text-[#F3C96A] sm:size-11">
            <Sparkles aria-hidden="true" className="size-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#F3C96A]">
              Pro Tip of the Day
            </p>
            <p className="mt-1 text-xs leading-snug text-[#D9E7EE] sm:text-base sm:leading-relaxed">
              Record milk and meat withdrawal end dates right after administering antimicrobials so farmers receive clear food-safety timelines during follow-ups.
            </p>
          </div>
        </div>
      </div>
    );
  };


  const renderPatients = () => {
    return (
      <>
        <SectionHeading
          eyebrow="PRACTICE / PATIENTS"
          title="My patients"
          description="Manage your patient records, vaccination schedules, and visit history."
          action={
            <button
              type="button"
              onClick={() => setDialog({ kind: 'add-patient' })}
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[#22D3EE] px-4 text-sm font-bold text-[#031A26] transition-colors hover:bg-[#67E8F9]"
            >
              <Plus className="size-4" /> Add patient
            </button>
          }
        />

        <div className="mb-4 flex flex-col gap-3 rounded-lg border border-[#1C3A4A] bg-[#062E40] p-3">
          <label className="relative block">
            <span className="sr-only">Search patients</span>
            <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#7A95A3]" />
            <input
              value={patientSearch}
              onChange={(e) => setPatientSearch(e.target.value)}
              placeholder="Search by name, tag, owner, or location…"
              className="h-10 w-full rounded-md border border-[#1C3A4A] bg-[#042230] pl-9 pr-3 text-xs text-[#F0F7FA] outline-none placeholder:text-[#7A95A3] focus:border-[#22D3EE]"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {['All', 'Healthy', 'Under care', 'Needs attention', 'Critical', 'Quarantined', 'Recovered'].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setPatientFilter(status)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
                  patientFilter === status
                    ? 'border-[#22D3EE]/50 bg-[#22D3EE]/10 text-[#67E8F9]'
                    : 'border-[#1C3A4A] bg-[#042230] text-[#93B3C3] hover:text-white'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile card list (full visibility — zero clipped columns) */}
        <div className="space-y-2.5 md:hidden">
          {filteredPatients.length ? (
            filteredPatients.map((p) => {
              const meta = getPatientStatusMeta(p.status as PatientStatus);
              return (
                <article
                  key={p.id}
                  className="rounded-lg border border-[#1C3A4A] bg-[#062E40] p-3 transition-colors hover:border-[#22D3EE]/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#1C3A4A] bg-[#042230]/80 text-xs font-bold text-[#67E8F9]">
                        {p.photoDataUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.photoDataUrl} alt={p.name} className="size-full object-cover" />
                        ) : (
                          (p.tag || p.name || 'P').charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#F0F7FA]">{p.name}</p>
                        <p className="truncate text-[11px] text-[#93B3C3]">
                          {p.breed} · {p.species}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 whitespace-nowrap inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-[#1C3A4A]/70 pt-2.5 text-xs">
                    <div className="min-w-0">
                      <dt className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">Owner</dt>
                      <dd className="mt-0.5 truncate font-medium text-[#F0F7FA]">{p.owner}</dd>
                      {p.ownerPhone && (
                        <dd className="truncate text-[10px] text-[#93B3C3]">{p.ownerPhone}</dd>
                      )}
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">Location</dt>
                      <dd className="mt-0.5 break-words text-[#B8CDD8]">{p.location || 'Not set'}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">Tag / ID</dt>
                      <dd className="mt-0.5 truncate font-mono text-[11px] text-[#67E8F9]">{p.tag || '—'}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">Next due</dt>
                      <dd className="mt-0.5 font-mono text-[11px] text-[#B8CDD8]">{p.nextDue || '—'}</dd>
                    </div>
                  </dl>

                  <div className="mt-3 border-t border-[#1C3A4A]/70 pt-2.5">
                    <button
                      type="button"
                      onClick={() => setDialog({ kind: 'patient-details', patientId: p.id })}
                      className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-md border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-3 text-xs font-semibold text-[#67E8F9] hover:bg-[#22D3EE]/20 hover:text-white"
                    >
                      View patient chart <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="rounded-lg border border-[#1C3A4A] bg-[#062E40] px-4 py-10 text-center text-xs text-[#7A95A3]">
              {patients.length === 0
                ? 'No patients registered yet. Click Add patient to record your first patient.'
                : 'No patients match your filters.'}
            </div>
          )}
        </div>

        {/* Desktop & tablet table */}
        <div className="hidden overflow-x-auto rounded-lg border border-[#1C3A4A] bg-[#062E40] md:block">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#1C3A4A] bg-[#042230]/50">
                <th className="whitespace-nowrap px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Patient</th>
                <th className="whitespace-nowrap px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Owner</th>
                <th className="whitespace-nowrap px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Location</th>
                <th className="whitespace-nowrap px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Status</th>
                <th className="whitespace-nowrap px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Next due</th>
                <th className="whitespace-nowrap px-4 py-3 text-right text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C3A4A]/60">
              {filteredPatients.length ? (
                filteredPatients.map((p) => (
                  <tr key={p.id} className="hover:bg-[#1C3A4A]/10 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#1C3A4A] bg-[#042230]/80 text-xs font-bold text-[#67E8F9]">
                          {p.photoDataUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.photoDataUrl} alt={p.name} className="size-full object-cover" />
                          ) : (
                            (p.tag || p.name || 'P').charAt(0).toUpperCase()
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-[#F0F7FA]">{p.name}</p>
                          <p className="text-[10px] text-[#93B3C3]">{p.breed} · {p.species}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm font-medium text-[#F0F7FA]">{p.owner}</p>
                      <p className="text-[10px] text-[#93B3C3]">{p.ownerPhone}</p>
                    </td>
                    <td className="px-4 py-3 text-sm text-[#B8CDD8]">{p.location}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {(() => {
                        const meta = getPatientStatusMeta(p.status as PatientStatus);
                        return (
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[9px] font-bold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-sm text-[#B8CDD8]">{p.nextDue}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDialog({ kind: 'patient-details', patientId: p.id })}
                        className="text-xs font-semibold text-[#67E8F9] hover:text-white"
                      >
                        View <ArrowRight className="ml-1 inline size-3" />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-xs text-[#7A95A3]">
                    {patients.length === 0
                      ? 'No patients registered yet. Click Add patient to record your first patient.'
                      : 'No patients match your filters.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </>
    );
  };


  const renderSchedule = () => {
    const today = getLocalIsoDate();
    const upcomingCount = consults.filter((c) => c.status === 'upcoming').length;
    const completedCount = consults.filter((c) => c.status === 'completed').length;
    const missedCount = consults.filter((c) => c.status === 'missed').length;

    const filteredConsults = consults.filter((c) => {
      const matchStatus = scheduleFilter === 'all' || c.status === scheduleFilter;
      const q = scheduleSearch.trim().toLowerCase();
      const matchQuery =
        !q ||
        c.patient.toLowerCase().includes(q) ||
        c.owner.toLowerCase().includes(q) ||
        c.type.toLowerCase().includes(q) ||
        (c.diagnosis ?? '').toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });

    const scheduledFollowUps = consults
      .filter((c) => Boolean(c.followUpDate))
      .sort((a, b) => (a.followUpDate || '').localeCompare(b.followUpDate || ''));

    const statusBadgeClass = (status: ConsultStatus) =>
      status === 'completed'
        ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]'
        : status === 'missed'
        ? 'border-[#FB7185]/35 bg-[#FB7185]/10 text-[#FDA4AF]'
        : 'border-[#22D3EE]/35 bg-[#22D3EE]/10 text-[#67E8F9]';

    const statusLabel = (status: ConsultStatus) =>
      status.charAt(0).toUpperCase() + status.slice(1);

    return (
      <>
        <SectionHeading
          eyebrow="PRACTICE / SCHEDULE"
          title="Schedule & follow-ups"
          description="Log consultations, categorize visits as upcoming, completed, or missed, and track clinical follow-ups."
          action={
            <button
              type="button"
              onClick={() => setDialog({ kind: 'record-consult' })}
              className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#22D3EE] px-4 py-2 text-xs font-bold text-[#031A26] shadow-[0_4px_12px_rgba(34,211,238,0.2)] hover:bg-[#67E8F9]"
            >
              <Stethoscope className="size-4" /> Record consult
            </button>
          }
        />

        <div className="mb-5 grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
          <MetricCard label="Total consults" value={String(consults.length)} detail="All logged & scheduled" icon={Stethoscope} tone="cyan" />
          <MetricCard label="Upcoming" value={String(upcomingCount)} detail="Planned visits" icon={Clock} tone="blue" />
          <MetricCard label="Completed" value={String(completedCount)} detail="Finished consultations" icon={Check} tone="green" />
          <MetricCard label="Missed" value={String(missedCount)} detail="Needs rescheduling" icon={AlertTriangle} tone="amber" />
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: `All (${consults.length})` },
                { id: 'upcoming', label: `Upcoming (${upcomingCount})` },
                { id: 'completed', label: `Completed (${completedCount})` },
                { id: 'missed', label: `Missed (${missedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScheduleFilter(tab.id)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
                  scheduleFilter === tab.id
                    ? 'border-[#22D3EE]/50 bg-[#22D3EE]/10 text-[#67E8F9]'
                    : 'border-[#1C3A4A] bg-[#062E40] text-[#93B3C3] hover:border-[#22D3EE]/40 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            value={scheduleSearch}
            onChange={(e) => setScheduleSearch(e.target.value)}
            placeholder="Search patient, owner, or diagnosis…"
            className="w-full sm:w-64 rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
          />
        </div>

        <div className="space-y-3">
          {filteredConsults.length ? (
            filteredConsults.map((c) => (
              <div
                key={c.id}
                className="flex flex-col gap-3 rounded-xl border border-[#1C3A4A] bg-[#042230] p-4 transition-colors hover:border-[#26536B] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-[#F0F7FA]">{c.patient}</p>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${statusBadgeClass(c.status)}`}
                    >
                      {statusLabel(c.status)}
                    </span>
                    <span className="rounded border border-[#1C3A4A] bg-[#062E40] px-2 py-0.5 text-[10px] font-medium text-[#93B3C3]">
                      {c.type}
                    </span>
                  </div>
                  <p className="text-xs text-[#93B3C3]">
                    {c.owner}{c.location ? ` · ${c.location}` : ''} · <span className="font-mono text-[#B8CDD8]">{c.date} {c.time}</span> · Fee:{' '}
                    <span className="font-mono font-semibold text-[#67E8F9]">KSh {c.fee.toLocaleString('en-KE')}</span>
                  </p>
                  {(c.diagnosis || c.treatment) && (
                    <p className="text-xs text-[#B8CDD8]">
                      {c.diagnosis ? <strong className="text-[#F0F7FA]">{c.diagnosis}</strong> : null}
                      {c.diagnosis && c.treatment ? ' — ' : ''}
                      {c.treatment}
                    </p>
                  )}
                  {c.followUpDate && (
                    <p className="text-[11px] text-[#FCD34D]">
                      Next follow-up: <span className="font-mono font-semibold">{c.followUpDate}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                  {c.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => handleConsultStatusQuickUpdate(c.id, 'completed')}
                      className="rounded-md border border-[#34D399]/30 bg-[#34D399]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#6EE7B7] hover:bg-[#34D399]/20"
                    >
                      Mark completed
                    </button>
                  )}
                  {c.status !== 'missed' && (
                    <button
                      type="button"
                      onClick={() => handleConsultStatusQuickUpdate(c.id, 'missed')}
                      className="rounded-md border border-[#FB7185]/30 bg-[#FB7185]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#FDA4AF] hover:bg-[#FB7185]/20"
                    >
                      Mark missed
                    </button>
                  )}
                  {c.status === 'missed' && (
                    <button
                      type="button"
                      onClick={() => handleConsultStatusQuickUpdate(c.id, 'upcoming')}
                      className="rounded-md border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#67E8F9] hover:bg-[#22D3EE]/20"
                    >
                      Reschedule
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDialog({ kind: 'record-consult', consultId: c.id, patientId: c.patientId })}
                    className="rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-1.5 text-[11px] font-semibold text-[#67E8F9] hover:border-[#22D3EE]/50 hover:text-white"
                  >
                    Edit / Log <ArrowRight className="ml-1 inline size-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteConsult(c.id)}
                    className="rounded-md border border-[#1C3A4A] bg-[#062E40] px-2.5 py-1.5 text-[11px] font-semibold text-[#93B3C3] hover:border-[#FB7185]/40 hover:text-[#FDA4AF]"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))
          ) : (
            <EmptyState
              title={consults.length === 0 ? 'No consultations recorded yet' : 'No consultations match'}
              note={
                consults.length === 0
                  ? 'All schedule metrics start at zero. Click Record consult to log your first visit or schedule a follow-up.'
                  : 'Try another schedule status filter or click Record consult to log a visit.'
              }
              icon={CalendarDays}
              actionLabel="Record consult"
              onAction={() => setDialog({ kind: 'record-consult' })}
            />
          )}
        </div>

        <div className="mt-5 rounded-xl border border-[#1C3A4A] bg-[#042230] p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
              Follow-ups scheduled from consults
            </p>
            <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-[#93B3C3]">
              {scheduledFollowUps.length} follow-up{scheduledFollowUps.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="mt-3 space-y-2">
            {scheduledFollowUps.length ? (
              scheduledFollowUps.map((c) => {
                const isOverdue = Boolean(c.followUpDate && c.followUpDate <= today);
                return (
                  <div
                    key={`followup-${c.id}`}
                    className="flex flex-col gap-2.5 rounded-lg border border-[#1C3A4A]/60 bg-[#062E40]/60 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="break-words text-sm font-semibold text-[#F0F7FA]">{c.patient}</p>
                        <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[9px] font-bold ${statusBadgeClass(c.status)}`}>
                          {statusLabel(c.status)}
                        </span>
                      </div>
                      <p className="mt-0.5 break-words text-[11px] text-[#93B3C3]">
                        {c.owner} · {c.diagnosis || c.notes || c.type}
                      </p>
                    </div>
                    <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
                      <div className="text-left sm:text-right">
                        <span className={`block font-mono text-xs font-bold ${isOverdue ? 'text-[#FDA4AF]' : 'text-[#FCD34D]'}`}>
                          {c.followUpDate}
                        </span>
                        {isOverdue && (
                          <span className="text-[9px] font-bold uppercase tracking-wider text-[#FB7185]">Due / Overdue</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setDialog({ kind: 'record-consult', patientId: c.patientId })}
                        className="shrink-0 rounded-md border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#67E8F9] hover:bg-[#22D3EE]/20"
                      >
                        Record consult
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="py-4 text-center text-xs text-[#7A95A3]">
                No follow-ups scheduled yet. Add a follow-up date when recording a consultation.
              </p>
            )}
          </div>
        </div>
      </>
    );
  };


  const renderBookings = () => {
    const statusLabel = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    const openSlotsCount = bookingSlots.filter((s) => s.status === 'open').length;
    const pendingCount = bookings.filter((b) => b.status === 'pending').length;
    const confirmedCount = bookings.filter((b) => b.status === 'confirmed').length;
    const completedCount = bookings.filter((b) => b.status === 'completed').length;

    const q = bookingSearch.trim().toLowerCase();
    const filtered = bookings.filter((b) => {
      const matchStatus = bookingFilter === 'All' || statusLabel(b.status) === bookingFilter;
      const matchQuery =
        !q ||
        b.owner.toLowerCase().includes(q) ||
        b.patient.toLowerCase().includes(q) ||
        b.location.toLowerCase().includes(q) ||
        b.type.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });

    const bookingBadgeClass = (status: VetBookingStatus) =>
      status === 'confirmed'
        ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]'
        : status === 'pending'
        ? 'border-[#FBBF24]/35 bg-[#FBBF24]/10 text-[#FCD34D]'
        : status === 'cancelled'
        ? 'border-[#FB7185]/35 bg-[#FB7185]/10 text-[#FDA4AF]'
        : 'border-[#22D3EE]/35 bg-[#22D3EE]/10 text-[#67E8F9]';

    return (
      <>
        <SectionHeading
          eyebrow="PRACTICE / BOOKINGS"
          title="Appointment bookings"
          description="Publish available vet booking slots for farmers and manage incoming appointment requests."
          action={
            <button
              type="button"
              onClick={() => setDialog({ kind: 'publish-booking-slot' })}
              className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#22D3EE] px-4 py-2 text-xs font-bold text-[#031A26] shadow-[0_4px_12px_rgba(34,211,238,0.2)] hover:bg-[#67E8F9]"
            >
              <Plus className="size-4" /> Publish booking slot
            </button>
          }
        />

        <div className="mb-5 grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
          <MetricCard label="Open slots" value={String(openSlotsCount)} detail="Visible on Farmer Vet & Advisory" icon={CalendarDays} tone="cyan" />
          <MetricCard label="Pending requests" value={String(pendingCount)} detail="Awaiting your confirmation" icon={Clock} tone="amber" />
          <MetricCard label="Confirmed visits" value={String(confirmedCount)} detail="Approved appointments" icon={Check} tone="green" />
          <MetricCard label="Completed" value={String(completedCount)} detail="Finished bookings" icon={Stethoscope} tone="blue" />
        </div>

        {/* Active Veterinarian Farmer Directory & Direct Call Visibility */}
        {isPaidActive && (
          <Panel
            title="Farmer directory visibility (active workspace access)"
            icon={ShieldCheck}
            className="mb-5"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingListing((prev) => !prev)}
                  className="rounded-md border border-[#26536B] bg-[#042230] px-2.5 py-1 text-[11px] font-semibold text-[#67E8F9] hover:border-[#22D3EE] hover:text-white"
                >
                  {editingListing ? 'Done' : 'Edit contact & details'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextVisible = !(myPaidListing?.isVisible ?? true);
                    upsertPaidVeterinarian({
                      vetEmail: email,
                      fullName: resolvedDirectoryFullName,
                      practiceName: myPaidListing?.practiceName ?? 'Olerai Veterinary Practice',
                      professionalTitle: myPaidListing?.professionalTitle ?? 'Licensed Veterinary Officer',
                      specialty: myPaidListing?.specialty ?? 'Dairy, Beef Cattle & Small Ruminants',
                      county: myPaidListing?.county ?? 'Bomet County',
                      serviceArea: myPaidListing?.serviceArea ?? 'On-farm & clinic consultations',
                      phone: myPaidListing?.phone ?? '+254 700 000 000',
                      availabilityHours: myPaidListing?.availabilityHours ?? 'Mon–Sat · 08:00 – 17:00',
                      consultationFee: myPaidListing?.consultationFee ?? 2500,
                      isPaidSubscriber: true,
                      isVisible: nextVisible,
                    });
                    notify(
                      nextVisible
                        ? 'Your profile is now visible to farmers for bookings and calls.'
                        : 'Your profile visibility on Farmer Vet & Advisory is paused.',
                    );
                  }}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    (myPaidListing?.isVisible ?? true)
                      ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#6EE7B7] hover:bg-[#34D399]/20'
                      : 'border-[#1C3A4A] bg-[#042230] text-[#93B3C3] hover:text-white'
                  }`}
                >
                  {(myPaidListing?.isVisible ?? true) ? 'Visible to farmers' : 'Hidden'}
                </button>
              </div>
            }
          >
            <div className="rounded-xl border border-[#1C3A4A] bg-[#042230] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[#F0F7FA]">
                    {vetFirstName}{' '}
                    <span className="font-normal text-[#93B3C3]">
                      · {myPaidListing?.practiceName ?? 'Olerai Veterinary Practice'}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-[#B8CDD8]">
                    {myPaidListing?.specialty ?? 'Dairy, Beef Cattle & Small Ruminants'} ·{' '}
                    {myPaidListing?.county ?? 'Bomet County'} · Direct call:{' '}
                    <span className="font-mono text-[#67E8F9]">
                      {myPaidListing?.phone ?? '+254 700 000 000'}
                    </span>
                  </p>
                </div>
                <span className="font-mono text-xs font-bold text-[#67E8F9]">
                  Standard fee: KSh {(myPaidListing?.consultationFee ?? 2500).toLocaleString('en-KE')}
                </span>
              </div>

              {editingListing && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    const parsedFee = Number(fd.get('consultationFee'));
                    upsertPaidVeterinarian({
                      vetEmail: email,
                      fullName: String(fd.get('fullName') || '').trim() || resolvedDirectoryFullName,
                      practiceName: String(fd.get('practiceName') || '').trim() || 'Olerai Veterinary Practice',
                      professionalTitle: 'Licensed Veterinary Officer',
                      specialty: String(fd.get('specialty') || '').trim() || 'Livestock & Dairy Care',
                      county: String(fd.get('county') || '').trim() || 'Bomet County',
                      serviceArea: String(fd.get('serviceArea') || '').trim() || 'On-farm & clinic visits',
                      phone: String(fd.get('phone') || '').trim() || '+254 700 000 000',
                      availabilityHours: String(fd.get('availabilityHours') || '').trim() || 'Mon–Sat · 08:00 – 17:00',
                      consultationFee: Number.isFinite(parsedFee) && parsedFee >= 0 ? parsedFee : 2500,
                      isPaidSubscriber: true,
                      isVisible: myPaidListing?.isVisible ?? true,
                    });
                    setEditingListing(false);
                    notify('Farmer directory listing & call details updated.');
                  }}
                  className="mt-4 grid gap-3 border-t border-[#1C3A4A] pt-4 sm:grid-cols-3"
                >
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Display name
                    </label>
                    <input
                      name="fullName"
                      defaultValue={resolvedDirectoryFullName}
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-1.5 text-xs text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Practice name
                    </label>
                    <input
                      name="practiceName"
                      defaultValue={myPaidListing?.practiceName ?? 'Olerai Veterinary Practice'}
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-1.5 text-xs text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Direct call phone
                    </label>
                    <input
                      name="phone"
                      defaultValue={myPaidListing?.phone ?? '+254 700 000 000'}
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-1.5 text-xs text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      County
                    </label>
                    <input
                      name="county"
                      defaultValue={myPaidListing?.county ?? 'Bomet County'}
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-1.5 text-xs text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Specialty
                    </label>
                    <input
                      name="specialty"
                      defaultValue={myPaidListing?.specialty ?? 'Dairy, Beef Cattle & Small Ruminants'}
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-1.5 text-xs text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Standard fee (KSh)
                    </label>
                    <input
                      type="number"
                      name="consultationFee"
                      defaultValue={String(myPaidListing?.consultationFee ?? 2500)}
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-1.5 text-xs font-mono text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Service coverage
                    </label>
                    <input
                      name="serviceArea"
                      defaultValue={myPaidListing?.serviceArea ?? 'On-farm & clinic consultations'}
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-1.5 text-xs text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Availability hours
                    </label>
                    <input
                      name="availabilityHours"
                      defaultValue={myPaidListing?.availabilityHours ?? 'Mon–Sat · 08:00 – 17:00'}
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-1.5 text-xs text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <div className="flex items-end justify-end">
                    <button
                      type="submit"
                      className="min-h-9 rounded-md bg-[#22D3EE] px-4 text-xs font-bold text-[#031A26] hover:bg-[#67E8F9]"
                    >
                      Save listing
                    </button>
                  </div>
                </form>
              )}
            </div>
          </Panel>
        )}

        {/* Published Slots visible to Farmers */}
        <Panel
          title="Published booking slots (visible to farmers)"
          icon={CalendarDays}
          className="mb-5"
          action={
            <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-[#7A95A3]">
              {bookingSlots.length} slot{bookingSlots.length === 1 ? '' : 's'}
            </span>
          }
        >
          {bookingSlots.length === 0 ? (
            <EmptyState
              title="No booking slots published yet"
              note="Publish a booking slot so farmers can see your availability and book appointments under Vet & advisory."
              icon={CalendarDays}
              actionLabel="Publish booking slot"
              onAction={() => setDialog({ kind: 'publish-booking-slot' })}
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {bookingSlots.map((slot) => (
                <div
                  key={slot.id}
                  className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-[#1C3A4A] bg-[#042230] p-3 transition-colors hover:border-[#22D3EE]/40 sm:p-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#F0F7FA]">{slot.serviceType}</span>
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                          slot.status === 'open'
                            ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]'
                            : slot.status === 'booked'
                            ? 'border-[#22D3EE]/35 bg-[#22D3EE]/10 text-[#67E8F9]'
                            : 'border-[#7A95A3]/35 bg-[#7A95A3]/10 text-[#B8CDD8]'
                        }`}
                      >
                        {slot.status === 'open' ? 'Open for farmers' : slot.status === 'booked' ? 'Booked' : 'Closed'}
                      </span>
                    </div>
                    <p className="text-xs text-[#B8CDD8]">
                      {slot.vetName} · {slot.practiceName}
                    </p>
                    <p className="font-mono text-xs text-[#93B3C3]">
                      {slot.date} · {slot.startTime}–{slot.endTime} · <span className="font-bold text-[#67E8F9]">KSh {slot.fee.toLocaleString('en-KE')}</span>
                    </p>
                    <p className="text-[11px] text-[#7A95A3]">
                      {slot.location}{slot.phone ? ` · ${slot.phone}` : ''}
                    </p>
                    {slot.notes && (
                      <p className="text-xs leading-relaxed text-[#93B3C3]">{slot.notes}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#1C3A4A] pt-3">
                    {slot.status !== 'booked' && (
                      <button
                        type="button"
                        onClick={() => handleToggleSlotStatus(slot.id, slot.status)}
                        className="rounded-md border border-[#26536B] bg-[#062E40] px-2.5 py-1.5 text-[11px] font-semibold text-[#B8CDD8] hover:border-[#22D3EE]/50 hover:text-white"
                      >
                        {slot.status === 'closed' ? 'Reopen slot' : 'Close slot'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteSlot(slot.id)}
                      className="rounded-md border border-[#1C3A4A] bg-[#062E40] px-2.5 py-1.5 text-[11px] font-semibold text-[#93B3C3] hover:border-[#FB7185]/40 hover:text-[#FDA4AF]"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        {/* Incoming Farmer Bookings */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'All', label: `All (${bookings.length})` },
                { id: 'Pending', label: `Pending (${pendingCount})` },
                { id: 'Confirmed', label: `Confirmed (${confirmedCount})` },
                { id: 'Completed', label: `Completed (${completedCount})` },
                { id: 'Cancelled', label: `Cancelled (${bookings.filter((b) => b.status === 'cancelled').length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBookingFilter(tab.id)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
                  bookingFilter === tab.id
                    ? 'border-[#22D3EE] bg-[#22D3EE]/10 text-white'
                    : 'border-[#1C3A4A] bg-[#062E40] text-[#93B3C3] hover:border-[#22D3EE]/50 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            value={bookingSearch}
            onChange={(e) => setBookingSearch(e.target.value)}
            placeholder="Search farmer, animal, or county…"
            className="w-full sm:w-64 rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title={bookings.length === 0 ? 'No farmer booking requests yet' : 'No bookings match'}
            note={
              bookings.length === 0
                ? 'When farmers book one of your published slots from Vet & advisory, their requests will appear here.'
                : 'No appointment requests match this filter.'
            }
            icon={CalendarDays}
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((b) => (
              <div
                key={b.id}
                className="flex flex-col gap-3 rounded-xl border border-[#1C3A4A] bg-[#062E40] p-4 transition-colors hover:border-[#22D3EE]/40 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-[#F0F7FA]">{b.patient}</p>
                    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${bookingBadgeClass(b.status)}`}>
                      {statusLabel(b.status)}
                    </span>
                    <span className="rounded border border-[#1C3A4A] bg-[#042230] px-2 py-0.5 text-[10px] font-medium text-[#B8CDD8]">
                      {b.type}
                    </span>
                  </div>
                  <p className="text-xs text-[#B8CDD8]">
                    {b.owner} · {b.phone} · {b.location}
                  </p>
                  <p className="text-xs text-[#93B3C3]">
                    {b.animal} · <span className="font-mono text-[#F0F7FA]">{b.date} {b.time}</span> · Fee:{' '}
                    <span className="font-mono font-semibold text-[#67E8F9]">KSh {b.fee.toLocaleString('en-KE')}</span>
                  </p>
                  {b.notes && (
                    <p className="text-xs text-[#93B3C3]">{b.notes}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                  {b.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleBookingStatusChange(b.id, 'confirmed')}
                      className="rounded-md border border-[#34D399]/35 bg-[#34D399]/10 px-3 py-1.5 text-[11px] font-semibold text-[#6EE7B7] hover:bg-[#34D399]/20"
                    >
                      Confirm <Check className="ml-1 inline size-3" />
                    </button>
                  )}
                  {b.status === 'confirmed' && (
                    <button
                      type="button"
                      onClick={() => handleBookingStatusChange(b.id, 'completed')}
                      className="rounded-md border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-3 py-1.5 text-[11px] font-semibold text-[#67E8F9] hover:bg-[#22D3EE]/20"
                    >
                      Mark complete
                    </button>
                  )}
                  {(b.status === 'pending' || b.status === 'confirmed') && (
                    <button
                      type="button"
                      onClick={() => handleBookingStatusChange(b.id, 'cancelled')}
                      className="rounded-md border border-[#FB7185]/35 bg-[#FB7185]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#FDA4AF] hover:bg-[#FB7185]/20"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveBooking(b.id)}
                    className="rounded-md border border-[#1C3A4A] bg-[#042230] px-2.5 py-1.5 text-[11px] font-semibold text-[#93B3C3] hover:border-[#FB7185]/40 hover:text-[#FDA4AF]"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </>
    );
  };


  const renderEarnings = () => {
    const completedConsults = consults.filter((c) => c.status === 'completed');
    const pendingTotal = consults
      .filter((c) => c.status === 'upcoming')
      .reduce((sum, c) => sum + (Number.isFinite(c.fee) ? c.fee : 0), 0);
    const totalCompletedRevenue = completedConsults.reduce(
      (sum, c) => sum + (Number.isFinite(c.fee) ? c.fee : 0),
      0,
    );
    const totalConsults = completedConsults.length;
    const byDate = new Map<string, { date: string; amount: number; consults: number }>();
    for (const c of completedConsults) {
      const existing = byDate.get(c.date) ?? { date: c.date, amount: 0, consults: 0 };
      existing.amount += Number.isFinite(c.fee) ? c.fee : 0;
      existing.consults += 1;
      byDate.set(c.date, existing);
    }
    const dailyPayments = Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));

    return (
      <>
        <SectionHeading
          eyebrow="CLIENTS / EARNINGS"
          title="Practice earnings"
          description="Consultation revenue and payment activity across your practice."
        />

        <div className="mb-5 grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
          <MetricCard label="Completed total" value={`KSh ${totalCompletedRevenue.toLocaleString('en-KE')}`} detail={`${totalConsults} consult${totalConsults === 1 ? '' : 's'}`} icon={Coins} tone="green" />
          <MetricCard label="Total consults" value={String(totalConsults)} detail="Completed count" icon={Activity} tone="cyan" />
          <MetricCard label="Avg per consult" value={`KSh ${totalConsults > 0 ? Math.round(totalCompletedRevenue / totalConsults).toLocaleString('en-KE') : '0'}`} detail="Completed average" icon={CreditCard} tone="blue" />
          <MetricCard label="Scheduled fees" value={`KSh ${pendingTotal.toLocaleString('en-KE')}`} detail="Upcoming visits" icon={AlertTriangle} tone="amber" />
        </div>

        <Panel title="Recent payments" icon={Activity} action={<span className="shrink-0 whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Live ledger</span>}>
          {dailyPayments.length > 0 ? (
            <div className="space-y-2">
              {dailyPayments.map((e) => (
                <div key={e.date} className="flex items-center justify-between gap-3 rounded-md border border-[#1C3A4A]/60 bg-[#042230]/50 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#F0F7FA]">{e.consults} consultation{e.consults === 1 ? '' : 's'}</p>
                    <p className="text-[10px] text-[#93B3C3]">{e.date}</p>
                  </div>
                  <span className="shrink-0 whitespace-nowrap font-mono text-sm font-bold text-[#6EE7B7]">KSh {e.amount.toLocaleString('en-KE')}</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No recorded activity"
              note="No completed consultation payments recorded yet. Mark consultations as completed with a fee to track revenue here."
              icon={Coins}
            />
          )}
        </Panel>

        <div className="mt-5 rounded-lg border border-[#1C3A4A] bg-[#042230] p-4">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">Payout summary</p>
          <div className="grid grid-cols-1 gap-3 text-center sm:grid-cols-2">
            <div className="rounded-lg border border-[#1C3A4A] bg-[#042230]/60 p-3">
              <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">Completed fees</p>
              <p className="mt-1 font-mono text-sm font-bold text-[#F0F7FA]">KSh {totalCompletedRevenue.toLocaleString('en-KE')}</p>
            </div>
            <div className="rounded-lg border border-[#1C3A4A] bg-[#042230]/60 p-3">
              <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">Upcoming scheduled</p>
              <p className="mt-1 font-mono text-sm font-bold text-[#F0F7FA]">KSh {pendingTotal.toLocaleString('en-KE')}</p>
            </div>
          </div>
        </div>
      </>
    );
  };

  const renderReviews = () => {
    const avgRating =
      VET_REVIEWS.length > 0
        ? (VET_REVIEWS.reduce((sum, r) => sum + r.rating, 0) / VET_REVIEWS.length).toFixed(1)
        : '—';
    return (
      <>
        <SectionHeading
          eyebrow="CLIENTS / REVIEWS"
          title="Client reviews"
          description="Feedback from farmers you have served."
        />

        {VET_REVIEWS.length > 0 ? (
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {VET_REVIEWS.map((r) => (
              <div key={r.id} className="min-w-0 rounded-lg border border-[#1C3A4A] bg-[#042230] p-4">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 text-[#FCD34D]">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star key={star} className="size-3.5" fill={star <= r.rating ? '#FCD34D' : 'none'} stroke={star <= r.rating ? '#FCD34D' : '#1C3A4A'} strokeWidth={1.5} />
                    ))}
                  </div>
                  <span className="text-[10px] text-[#7A95A3]">{r.time}</span>
                </div>
                <p className="mb-2 text-sm leading-relaxed text-[#B8CDD8]">&ldquo;{r.comment}&rdquo;</p>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-[#F0F7FA]">{r.farmer}</p>
                  <p className="text-[10px] text-[#93B3C3]">{r.location}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mb-4 rounded-lg border border-[#1C3A4A] bg-[#042230] p-4">
            <EmptyState
              title="No recorded activity"
              note="No farmer reviews recorded yet. Verified feedback will appear here after farmers rate completed consultations."
              icon={Star}
            />
          </div>
        )}

        <div className="rounded-lg border border-[#1C3A4A] bg-[#042230]/60 p-4">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">Practice rating</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-2xl font-black text-[#F0F7FA]">{avgRating}</span>
            <span className="text-xs text-[#7A95A3]">
              {VET_REVIEWS.length > 0 ? `(${VET_REVIEWS.length} reviews)` : '(0 reviews · No recorded activity)'}
            </span>
          </div>
        </div>
      </>
    );
  };




  const renderAnalytics = () => {
    const todayDate = new Date();
    const last7Days = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(todayDate);
      d.setDate(todayDate.getDate() - (6 - idx));
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const dayConsults = consults.filter((c) => c.status === 'completed' && c.date === iso);
      return {
        date: iso,
        amount: dayConsults.reduce((sum, c) => sum + (Number.isFinite(c.fee) ? c.fee : 0), 0),
        consults: dayConsults.length,
      };
    });
    const weekEarnings = last7Days.reduce((sum, e) => sum + e.amount, 0);
    const weekConsults = last7Days.reduce((sum, e) => sum + e.consults, 0);
    const maxDayAmount = Math.max(...last7Days.map((e) => e.amount), 0);
    return (
      <>
        <SectionHeading
          eyebrow="INSIGHTS / ANALYTICS"
          title="Practice analytics"
          description="Consultation volume, revenue trends, and patient mix."
          action={
            <button type="button" onClick={() => selectSection('reports')} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-[#26536B] px-3 text-xs font-semibold text-[#B8CDD8] hover:border-[#22D3EE] hover:text-white">
              <DownloadIcon className="size-4" /> Open reports
            </button>
          }
        />

        <div className="mb-5 grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
          <MetricCard label="Week revenue" value={`KSh ${weekEarnings.toLocaleString('en-KE')}`} detail="Last 7 days" icon={Coins} tone="green" />
          <MetricCard label="Week consults" value={String(weekConsults)} detail="Completed" icon={Activity} tone="cyan" />
          <MetricCard label="Active patients" value={String(patients.length)} detail="On your roster" icon={UserRound} tone="blue" />
          <MetricCard label="Follow-ups due" value={String(pendingFollowUps)} detail="Due today" icon={Clock} tone="amber" />
        </div>

        <Panel title="Revenue by day" icon={TrendingUp} className="mb-5">
          {weekEarnings > 0 ? (
            <div className="mt-3 grid grid-cols-7 gap-1 sm:gap-2">
              {last7Days.map((e) => (
                <div key={e.date} className="flex min-w-0 flex-col items-center gap-1">
                  <span className="truncate text-[8px] text-[#7A95A3] sm:text-[9px]">{e.date.slice(5)}</span>
                  <div className="flex h-24 w-4 flex-col items-end justify-end gap-0.5 rounded-t-lg bg-[#22D3EE]/10 sm:h-28 sm:w-6">
                    <div
                      className="w-full rounded-t-lg bg-[#22D3EE]"
                      style={{ height: e.amount > 0 ? `${Math.max(12, Math.round((e.amount / maxDayAmount) * 100))}%` : '0%' }}
                    />
                  </div>
                  <span className="truncate font-mono text-[8px] font-bold text-[#B8CDD8] sm:hidden">
                    {e.amount >= 1000 ? `${(e.amount / 1000).toFixed(1)}k` : e.amount}
                  </span>
                  <span className="hidden truncate font-mono text-[9px] font-bold text-[#B8CDD8] sm:inline">
                    KSh {e.amount.toLocaleString('en-KE')}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No recorded activity"
              note="No completed consultation revenue recorded in the last 7 days."
              icon={TrendingUp}
            />
          )}
        </Panel>

        <Panel title="Patient mix" icon={Activity}>
          <div className="mt-3 space-y-3">
            {['Dairy cow', 'Beef cattle', 'Goat', 'Calf'].map((species) => {
              const count = patients.filter((p) => p.species === species).length;
              const maxCount = Math.max(...['Dairy cow', 'Beef cattle', 'Goat', 'Calf'].map((s) => patients.filter((p) => p.species === s).length));
              return (
                <div key={species} className="flex items-center gap-3 rounded-md border border-[#1C3A4A]/60 bg-[#042230]/50 px-3 py-2">
                  <span className="w-24 shrink-0 text-xs text-[#B8CDD8] sm:text-sm">{species}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full border border-[#1C3A4A] bg-[#042230]">
                    <div className="h-full bg-[#22D3EE]" style={{ width: `${maxCount ? (count / maxCount) * 100 : 0}%` }}></div>
                  </div>
                  <span className="w-8 shrink-0 text-right font-mono text-xs font-bold text-[#F0F7FA]">{count}</span>
                </div>
              );
            })}
          </div>
        </Panel>
      </>
    );
  };

  const renderReports = () => {
    const today = getLocalIsoDate();

    const patientRows = patients
      .filter((p) => reportStatusFilter === 'All' || p.status === reportStatusFilter)
      .map((p) => {
        const withdrawal = getActiveWithdrawalSummary(p.medications, today);
        const withdrawalNote = [
          withdrawal.milkClearDate ? `Milk clear ${withdrawal.milkClearDate}` : '',
          withdrawal.meatClearDate ? `Meat clear ${withdrawal.meatClearDate}` : '',
        ]
          .filter(Boolean)
          .join(' · ');
        return {
          id: p.id,
          category: 'Patient' as const,
          date: p.nextDue || p.lastVisit,
          subject: `${p.name} (${p.tag})`,
          subtext: `${p.species} · ${p.breed}`,
          owner: p.owner,
          location: p.location,
          statusLabel: getPatientStatusMeta(p.status).label,
          statusClass: getPatientStatusMeta(p.status).badgeClass,
          details: p.primaryDiagnosis || p.notes || 'Routine clinical record',
          metric: withdrawalNote || (p.weight ? `${p.weight} kg` : 'Cleared'),
          hasWithdrawal: withdrawal.hasActiveWithdrawal,
          patientId: p.id,
        };
      });

    const withdrawalRows = patientRows.filter((row) => row.hasWithdrawal);

    const consultRows = consults.map((c) => ({
      id: c.id,
      category: 'Consult' as const,
      date: c.date,
      subject: c.patient,
      subtext: `${c.type} · ${c.time}`,
      owner: c.owner,
      location: c.location || 'Practice',
      statusLabel:
        c.status === 'completed'
          ? 'Completed'
          : c.status === 'missed'
            ? 'Missed'
            : 'Upcoming',
      statusClass:
        c.status === 'completed'
          ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]'
          : c.status === 'missed'
            ? 'border-[#FB7185]/35 bg-[#FB7185]/10 text-[#FDA4AF]'
            : 'border-[#22D3EE]/35 bg-[#22D3EE]/10 text-[#67E8F9]',
      details: c.diagnosis || c.treatment || `${c.type} consultation`,
      metric: `KSh ${c.fee.toLocaleString('en-KE')}`,
      hasWithdrawal: false,
      patientId: c.patientId,
    }));

    const bookingRows = bookings.map((b) => ({
      id: b.id,
      category: 'Booking' as const,
      date: b.date,
      subject: b.patient,
      subtext: `${b.animal} · ${b.time}`,
      owner: b.owner,
      location: b.location,
      statusLabel: b.status.charAt(0).toUpperCase() + b.status.slice(1),
      statusClass:
        b.status === 'confirmed'
          ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]'
          : b.status === 'pending'
          ? 'border-[#FBBF24]/35 bg-[#FBBF24]/10 text-[#FCD34D]'
          : 'border-[#FB7185]/35 bg-[#FB7185]/10 text-[#FDA4AF]',
      details: b.notes,
      metric: `KSh ${b.fee.toLocaleString('en-KE')}`,
      hasWithdrawal: false,
      patientId: undefined,
    }));

    const activeRows =
      reportCategory === 'patients'
        ? patientRows
        : reportCategory === 'withdrawals'
        ? withdrawalRows
        : reportCategory === 'consults'
        ? consultRows
        : reportCategory === 'bookings'
        ? bookingRows
        : [...patientRows, ...consultRows, ...bookingRows];

    const handleExportCsv = () => {
      const headers = ['Category', 'ID', 'Date / Next Due', 'Subject', 'Details', 'Owner', 'Location', 'Status', 'Notes', 'Metric / Clearance'];
      const escapeCsv = (val: string) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      const csvLines = [
        headers.map(escapeCsv).join(','),
        ...activeRows.map((r) =>
          [r.category, r.id, r.date, r.subject, r.subtext, r.owner, r.location, r.statusLabel, r.details, r.metric]
            .map(escapeCsv)
            .join(','),
        ),
      ];
      const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `olerai-vet-report-${reportCategory}-${today}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notify(`Exported ${activeRows.length} report record${activeRows.length === 1 ? '' : 's'} to CSV.`);
    };

    return (
      <>
        <SectionHeading
          eyebrow="INSIGHTS / REPORTS"
          title="Clinical & practice reports"
          description="Review patient health distribution, active medication withdrawals, consultations, and export CSV summaries."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[#26536B] px-3 text-xs font-semibold text-[#B8CDD8] hover:border-[#22D3EE] hover:text-white"
              >
                <Printer className="size-4" /> Print
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#22D3EE] px-4 text-xs font-bold text-[#031A26] hover:bg-[#67E8F9]"
              >
                <DownloadIcon className="size-4" /> Export CSV
              </button>
            </div>
          }
        />

        <div className="mb-5 grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
          <MetricCard label="Total patients" value={String(patients.length)} detail="Registered livestock" icon={UserRound} tone="cyan" />
          <MetricCard label="Needs care / attention" value={String(activePatients)} detail="Under care, attention, or critical" icon={AlertTriangle} tone="amber" />
          <MetricCard label="Withdrawal alerts" value={String(withdrawalRows.length)} detail="Active milk/meat holds" icon={Pill} tone="purple" />
          <MetricCard label="Consult revenue" value={`KSh ${totalEarnings.toLocaleString('en-KE')}`} detail="Recorded practice earnings" icon={Coins} tone="green" />
        </div>

        <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Panel title="Clinical status breakdown" icon={HeartPulse}>
            <div className="mt-2 space-y-2.5">
              {PATIENT_STATUS_ORDER.map((status) => {
                const meta = PATIENT_STATUS_META[status];
                const count = patients.filter((p) => p.status === status).length;
                const pct = patients.length ? Math.round((count / patients.length) * 100) : 0;
                return (
                  <div key={status} className="flex flex-col gap-1.5 rounded-md border border-[#1C3A4A]/60 bg-[#042230]/50 px-3 py-2 sm:flex-row sm:items-center sm:gap-3">
                    <div className="flex items-center justify-between gap-2 sm:w-36 sm:shrink-0 sm:justify-start">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={`size-2 shrink-0 rounded-full ${meta.dotClass}`} />
                        <span className="truncate text-xs font-semibold text-[#F0F7FA]">{meta.label}</span>
                      </div>
                      <span className="shrink-0 whitespace-nowrap font-mono text-xs font-bold text-[#B8CDD8] sm:hidden">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full border border-[#1C3A4A] bg-[#042230] sm:flex-1">
                      <div className="h-full bg-[#22D3EE]" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="hidden shrink-0 whitespace-nowrap text-right font-mono text-xs font-bold text-[#B8CDD8] sm:inline sm:min-w-[4.25rem]">
                      {count} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </Panel>

          <Panel title="Active medication withdrawal alerts" icon={ShieldCheck}>
            {withdrawalRows.length ? (
              <div className="mt-2 space-y-2.5">
                {withdrawalRows.map((row) => (
                  <div key={row.id} className="flex items-center justify-between gap-3 rounded-md border border-[#FBBF24]/30 bg-[#FBBF24]/[0.05] px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#FDE68A]">{row.subject}</p>
                      <p className="truncate text-[11px] text-[#B8CDD8]">
                        {row.owner} · {row.location}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-[#FCD34D]">{row.metric}</p>
                    </div>
                    {row.patientId && (
                      <button
                        type="button"
                        onClick={() => setDialog({ kind: 'patient-details', patientId: row.patientId! })}
                        className="shrink-0 rounded-md border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-2.5 py-1 text-[11px] font-semibold text-[#67E8F9] hover:bg-[#22D3EE]/20"
                      >
                        Chart
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No active withdrawal holds" note="All registered patients are currently clear of milk and meat withdrawal periods." icon={Check} />
            )}
          </Panel>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: 'All records' },
                { id: 'patients', label: 'Patient health' },
                { id: 'withdrawals', label: 'Withdrawals' },
                { id: 'consults', label: 'Consultations' },
                { id: 'bookings', label: 'Bookings' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReportCategory(tab.id)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
                  reportCategory === tab.id
                    ? 'border-[#22D3EE]/50 bg-[#22D3EE]/10 text-[#67E8F9]'
                    : 'border-[#1C3A4A] bg-[#062E40] text-[#93B3C3] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {(reportCategory === 'all' || reportCategory === 'patients' || reportCategory === 'withdrawals') && (
            <select
              aria-label="Filter report by clinical status"
              value={reportStatusFilter}
              onChange={(e) => setReportStatusFilter(e.target.value as 'All' | PatientStatus)}
              className="w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs font-semibold text-[#F0F7FA] outline-none focus:border-[#22D3EE] sm:w-auto"
            >
              <option value="All">All patient statuses</option>
              {PATIENT_STATUS_ORDER.map((status) => (
                <option key={status} value={status}>
                  {PATIENT_STATUS_META[status].label}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Mobile report cards (full visibility — zero clipped columns) */}
        <div className="space-y-2.5 md:hidden">
          {activeRows.length ? (
            activeRows.map((row) => (
              <article
                key={`${row.category}-${row.id}`}
                className="rounded-lg border border-[#1C3A4A] bg-[#062E40] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded border border-[#1C3A4A] bg-[#042230] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#93B3C3]">
                      {row.category}
                    </span>
                    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${row.statusClass}`}>
                      {row.statusLabel}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-[#93B3C3]">{row.date || '—'}</span>
                </div>

                <div className="mt-2">
                  <p className="break-words text-sm font-bold text-[#F0F7FA]">{row.subject}</p>
                  <p className="mt-0.5 break-words text-[11px] text-[#93B3C3]">{row.subtext}</p>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[#1C3A4A]/70 pt-2 text-xs">
                  <div className="min-w-0">
                    <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">Owner</p>
                    <p className="mt-0.5 break-words text-[#F0F7FA]">{row.owner}</p>
                    <p className="break-words text-[10px] text-[#93B3C3]">{row.location}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">Metric / Clearance</p>
                    <p className="mt-0.5 break-words font-mono text-[11px] font-semibold text-[#67E8F9]">{row.metric}</p>
                  </div>
                </div>

                {row.details && (
                  <p className="mt-2 border-t border-[#1C3A4A]/70 pt-2 break-words text-xs leading-relaxed text-[#B8CDD8]">
                    {row.details}
                  </p>
                )}

                {row.patientId && (
                  <div className="mt-2.5 border-t border-[#1C3A4A]/70 pt-2.5">
                    <button
                      type="button"
                      onClick={() => setDialog({ kind: 'patient-details', patientId: row.patientId! })}
                      className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-md border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-3 text-xs font-semibold text-[#67E8F9] hover:bg-[#22D3EE]/20 hover:text-white"
                    >
                      View patient chart <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                )}
              </article>
            ))
          ) : (
            <div className="rounded-lg border border-[#1C3A4A] bg-[#062E40] px-4 py-10 text-center text-xs text-[#7A95A3]">
              {patients.length === 0 && consults.length === 0 && bookings.length === 0
                ? 'No report records yet. Records will appear here as you add patients, record consultations, or receive bookings.'
                : 'No report records match the selected filters.'}
            </div>
          )}
        </div>

        {/* Desktop & tablet report table */}
        <div className="hidden overflow-x-auto rounded-lg border border-[#1C3A4A] bg-[#062E40] md:block">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#1C3A4A] bg-[#042230]/50">
                <th className="whitespace-nowrap px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Type</th>
                <th className="whitespace-nowrap px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Record / Patient</th>
                <th className="whitespace-nowrap px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Owner</th>
                <th className="whitespace-nowrap px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Status</th>
                <th className="whitespace-nowrap px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Clinical / Summary Notes</th>
                <th className="whitespace-nowrap px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Date</th>
                <th className="whitespace-nowrap px-4 py-3 text-right text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Metric / Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C3A4A]/60">
              {activeRows.length ? (
                activeRows.map((row) => (
                  <tr key={`${row.category}-${row.id}`} className="hover:bg-[#1C3A4A]/10 transition-colors">
                    <td className="px-4 py-3 text-xs font-mono font-bold text-[#7A95A3]">{row.category}</td>
                    <td className="px-4 py-3">
                      <p className="text-sm font-semibold text-[#F0F7FA]">{row.subject}</p>
                      <p className="text-[10px] text-[#93B3C3]">{row.subtext}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-[#F0F7FA]">{row.owner}</p>
                      <p className="text-[10px] text-[#93B3C3]">{row.location}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${row.statusClass}`}>
                        {row.statusLabel}
                      </span>
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-xs text-[#B8CDD8]" title={row.details}>
                      {row.details}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#B8CDD8]">{row.date}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-3">
                        <span className="font-mono text-xs font-semibold text-[#67E8F9]">{row.metric}</span>
                        {row.patientId && (
                          <button
                            type="button"
                            onClick={() => setDialog({ kind: 'patient-details', patientId: row.patientId! })}
                            className="text-xs font-semibold text-[#67E8F9] hover:text-white"
                          >
                            View <ArrowRight className="ml-0.5 inline size-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-[#7A95A3]">
                    {patients.length === 0 && consults.length === 0 && bookings.length === 0
                      ? 'No report records yet. Records will appear here as you add patients, record consultations, or receive bookings.'
                      : 'No report records match the selected filters.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  const renderProfile = () => (
    <VetProfileSection
      email={email}
      initialFullName={preferredFullName}
      isPaidActive={isPaidActive}
      completedConsultsCount={consults.filter((c) => c.status === 'completed').length}
      patientsCount={patients.length}
      onNotify={notify}
    />
  );



  const renderSettings = () => (
    <VetSettingsSection
      email={email}
      isPaidActive={isPaidActive}
      onLogout={handleLogout}
      onNotify={notify}
    />
  );


  const pendingBookingsCount = useMemo(
    () => bookings.filter((b) => b.status === 'pending').length,
    [bookings],
  );
  const vetNotifications = useMemo(() => {
    const today = getLocalIsoDate();
    const items: Array<{
      id: string;
      title: string;
      detail: string;
      time: string;
      section: VetDashboardSection;
      tone: string;
    }> = [];

    for (const b of bookings) {
      if (b.status === 'pending') {
        items.push({
          id: `notif-booking-${b.id}`,
          title: `Pending booking · ${b.patient}`,
          detail: `${b.owner} (${b.location}) · ${b.type} · ${b.date} ${b.time}`,
          time: b.date,
          section: 'booking',
          tone: 'border-[#FBBF24]/30 bg-[#FBBF24]/10 text-[#FCD34D]',
        });
      }
    }

    for (const p of patients) {
      if (p.nextDue === today) {
        items.push({
          id: `notif-followup-${p.id}`,
          title: `Follow-up due today · ${p.name}`,
          detail: `${p.owner} (${p.location}) · ${p.species}`,
          time: today,
          section: 'schedule',
          tone: 'border-[#22D3EE]/30 bg-[#22D3EE]/10 text-[#67E8F9]',
        });
      }
      const withdrawal = getActiveWithdrawalSummary(p.medications, today);
      if (withdrawal.hasActiveWithdrawal) {
        items.push({
          id: `notif-withdrawal-${p.id}`,
          title: `Active withdrawal hold · ${p.name}`,
          detail: [
            withdrawal.milkClearDate ? `Milk clear ${withdrawal.milkClearDate}` : '',
            withdrawal.meatClearDate ? `Meat clear ${withdrawal.meatClearDate}` : '',
          ]
            .filter(Boolean)
            .join(' · '),
          time: 'Active',
          section: 'reports',
          tone: 'border-[#FB7185]/30 bg-[#FB7185]/10 text-[#FDA4AF]',
        });
      }
    }

    return items;
  }, [bookings, patients]);
  const notificationsCount = vetNotifications.length;

  return (
    <div className="min-h-dvh overflow-x-clip bg-[#071018] text-[#F0F7FA]">
      <aside
        id="vet-dashboard-navigation"
        className="fixed inset-y-0 left-0 z-50 hidden w-[264px] flex-col overflow-y-auto border-r border-[#1C3A4A] bg-[#051A26] lg:flex"
      >
        <Link href="/dashboard/veterinarian" className="flex items-center border-b border-white/[0.07] px-4 py-4">
          <BrandLogo theme="veterinarian" size={44} subtitle="VETERINARIAN WORKSPACE" />
        </Link>
        <RoleSwitcher activeRole="veterinarian" />
        <nav aria-label="Veterinarian dashboard" className="flex-1 px-3 py-4">
          {navigation.map((group) => (
            <div key={group.group} className="mb-4">
              <p className="px-3 pb-2 text-[9px] font-bold uppercase tracking-[0.18em] text-[#5F7F90]">{group.group}</p>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectSection(item.id)}
                    aria-current={activeSection === item.id ? 'page' : undefined}
                    className={`group flex min-h-10 w-full items-center gap-3 border-l-2 px-3 text-left text-xs font-semibold transition-colors ${
                      activeSection === item.id
                        ? 'border-[#22D3EE] bg-[#22D3EE]/10 text-white'
                        : 'border-transparent text-[#93B3C3] hover:bg-white/[0.04] hover:text-white'
                    }`}
                  >
                    <item.icon aria-hidden="true" className={`size-4 ${activeSection === item.id ? 'text-[#22D3EE]' : 'text-[#7A95A3] group-hover:text-white'}`} />
                    <span className="flex-1">{item.label}</span>
                    {item.id === 'patients' && (
                      <span className="rounded-full bg-[#22D3EE]/15 px-2 py-0.5 text-[9px] font-bold text-[#67E8F9]">
                        {patients.length}
                      </span>
                    )}
                    {item.id === 'booking' && pendingBookingsCount > 0 && (
                      <span className="rounded-full bg-[#FBBF24]/15 px-2 py-0.5 text-[9px] font-bold text-[#FCD34D]">
                        {pendingBookingsCount}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t border-white/[0.07] p-3">
          <div className="mb-2 flex items-center gap-2 rounded-md border border-[#22D3EE]/20 bg-[#22D3EE]/[0.06] px-3 py-2 text-[10px] font-bold text-[#67E8F9]">
            <ShieldCheck className="size-3.5" /> Secure account
          </div>
          <div className="truncate px-2 pb-2 text-[10px] text-[#7A95A3]">{email}</div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-10 w-full items-center gap-3 rounded-md border border-[#1C3A4A] px-3 text-xs font-semibold text-[#B8CDD8] hover:border-[#FB7185]/40 hover:text-[#FDA4AF]"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </aside>

      <div className="min-h-dvh min-w-0 overflow-x-clip lg:pl-[264px]">
        <header className="sticky top-0 z-30 flex min-h-14 items-center gap-3 border-b border-[#1C3A4A] bg-[#061D2A]/95 px-3 backdrop-blur sm:min-h-[64px] sm:px-5 lg:px-7">
          <div className={`${mobileSearchOpen ? 'flex' : 'hidden'} relative min-w-0 flex-1 md:flex`}>
            <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#7A95A3]" />
            <input
              value={patientSearch}
              onChange={(event) => setPatientSearch(event.target.value)}
              onKeyDown={handleHeaderSearchKeyDown}
              placeholder="Search patients, owners, locations…"
              className="h-10 w-full min-w-0 rounded-md border border-[#1C3A4A] bg-[#062E40] pl-9 pr-3 text-xs text-[#F0F7FA] outline-none placeholder:text-[#7A95A3] focus:border-[#22D3EE]"
            />
          </div>
          <button
            type="button"
            aria-label={mobileSearchOpen ? 'Close search' : 'Toggle search'}
            onClick={() => setMobileSearchOpen((value) => !value)}
            className="flex size-9 shrink-0 items-center justify-center rounded-md border border-[#1C3A4A] text-[#B8CDD8] hover:text-white md:hidden"
          >
            {mobileSearchOpen ? <X className="size-4" /> : <Search className="size-4" />}
          </button>
          <div className="hidden items-center gap-2 rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-2 text-[10px] text-[#93B3C3] sm:flex">
            <CloudSun className="size-4 text-[#67E8F9]" />
            <span>
              <strong className="text-[#F0F7FA]">24°C</strong> · {weatherLocationLabel}
            </span>
          </div>
          <div className={`${mobileSearchOpen ? 'hidden md:flex' : 'flex'} ml-auto shrink-0 items-center gap-2`}>
            <button
              type="button"
              onClick={() => setNotificationsOpen((open) => !open)}
              aria-label="Notifications"
              className="relative flex size-9 items-center justify-center rounded-md border border-[#1C3A4A] bg-[#062E40] text-[#93B3C3] hover:text-white"
            >
              <Bell className="size-4" />
              {notificationsCount > 0 && (
                <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-[#F97362] px-1 text-center text-[9px] font-bold text-white">
                  {notificationsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => selectSection('profile')}
              aria-label="Open my profile"
              title="Open my profile"
              className="flex size-9 items-center justify-center rounded-md bg-gradient-to-br from-[#22D3EE] to-[#0891B2] text-xs font-black text-[#031A26] transition-opacity hover:opacity-90"
            >
              {vetFirstName.slice(0, 2).toUpperCase()}
            </button>
          </div>
        </header>

        <div className="flex min-w-0 items-start">
          <nav
            aria-label="Veterinarian dashboard pages"
            className="mt-2 w-14 shrink-0 border-r border-[#1C3A4A] px-1 py-2 lg:hidden"
          >
            <div className="mb-1">
              <RoleSwitcher activeRole="veterinarian" compact />
            </div>
            <div className="flex flex-col gap-1">
              {navigation.flatMap((group) => group.items).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectSection(item.id)}
                  aria-label={item.label}
                  aria-current={activeSection === item.id ? 'page' : undefined}
                  title={item.label}
                  className={`flex min-h-11 w-full flex-col items-center justify-center gap-0.5 rounded-md border px-0 py-1 text-center text-[8.5px] font-semibold leading-none tracking-tight transition-colors ${
                    activeSection === item.id
                      ? 'border-[#22D3EE]/35 bg-[#22D3EE]/10 text-white'
                      : 'border-transparent text-[#93B3C3] hover:border-[#1C3A4A] hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <item.icon
                    aria-hidden="true"
                    className={`size-4 shrink-0 ${activeSection === item.id ? 'text-[#22D3EE]' : 'text-[#7A95A3]'}`}
                  />
                  <span className="max-w-full truncate px-0.5">{item.mobileLabel}</span>
                  {item.id === 'patients' && <span className="sr-only">{patients.length} patients</span>}
                </button>
              ))}
            </div>
          </nav>

          <main className="my-2 ml-1 mr-1 min-w-0 flex-1">
            <div className="mb-4 hidden items-center justify-between gap-3 rounded-md border border-[#22D3EE]/20 bg-[#22D3EE]/[0.06] px-3 py-2 text-[10px] text-[#B8CDD8] sm:flex">
              <span className="flex items-center gap-2">
                <Sparkles className="size-3.5 text-[#22D3EE]" /> Account dashboard
              </span>
              <span className="hidden sm:inline">
                Patient records, consultations, and bookings sync to your account.
              </span>
            </div>

            {activeSection === 'overview' && renderOverview()}
            {activeSection === 'patients' && renderPatients()}
            {activeSection === 'schedule' && renderSchedule()}
            {activeSection === 'booking' && renderBookings()}
            {activeSection === 'intelligence' && (
              <VetClinicalIntelligence
                email={email}
                patients={patients}
                consults={consults}
                onNotify={notify}
              />
            )}
            {activeSection === 'earnings' && renderEarnings()}
            {activeSection === 'reviews' && renderReviews()}
            {activeSection === 'analytics' && renderAnalytics()}
            {activeSection === 'reports' && renderReports()}
            {activeSection === 'profile' && renderProfile()}
            {activeSection === 'settings' && renderSettings()}

            <footer className="mt-10 flex flex-col justify-between gap-2 border-t border-[#1C3A4A] pt-4 text-[10px] text-[#7A95A3] sm:flex-row">
              <span>Olerai Ranchly · Veterinarian workspace</span>
              <span>Live clinical data · Synced to your account</span>
            </footer>
          </main>
        </div>
      </div>

      {dialog && (
        <>
          {dialog.kind === 'patient-details' && (() => {
            const selectedPatient = patients.find((item) => item.id === dialog.patientId);
            return selectedPatient ? (
              <VetPatientDetailsModal
                patient={selectedPatient}
                consults={consults.map((c) => ({
                  id: c.id,
                  patientId: c.patientId,
                  patient: c.patient,
                  owner: c.owner,
                  date: c.date,
                  time: c.time,
                  type: c.type,
                  status: c.status,
                  fee: c.fee,
                }))}
                onClose={() => setDialog(null)}
                onEdit={(id) => setDialog({ kind: 'edit-patient', patientId: id })}
                onDelete={handleDeletePatient}
                onRecordConsult={(id) => setDialog({ kind: 'record-consult', patientId: id })}
                onStatusUpdate={handlePatientStatusUpdate}
              />
            ) : null;
          })()}
          {dialog.kind === 'add-patient' && (
            <VetPatientDialog
              savedOwners={savedOwners}
              onClose={() => setDialog(null)}
              onSave={handleSavePatient}
            />
          )}
          {dialog.kind === 'edit-patient' && (() => {
            const patientToEdit = patients.find((item) => item.id === dialog.patientId);
            return patientToEdit ? (
              <VetPatientDialog
                patientToEdit={patientToEdit}
                savedOwners={savedOwners}
                onClose={() => setDialog(null)}
                onSave={handleSavePatient}
              />
            ) : null;
          })()}
          {dialog.kind === 'record-consult' && (
            <VetRecordConsultModal
              patients={patients}
              initialPatientId={dialog.patientId}
              consultToEdit={
                dialog.consultId
                  ? consults.find((c) => c.id === dialog.consultId) ?? null
                  : null
              }
              onClose={() => setDialog(null)}
              onSave={handleSaveConsult}
            />
          )}
          {dialog.kind === 'publish-booking-slot' && (
            <VetBookingSlotModal
              vetEmail={email}
              defaultVetName={resolvedDirectoryFullName}
              defaultPracticeName={myPaidListing?.practiceName || 'Olerai Veterinary Practice'}
              defaultLocation={myPaidListing?.county || ''}
              defaultPhone={myPaidListing?.phone || ''}
              onClose={() => setDialog(null)}
              onPublish={handlePublishBookingSlot}
            />
          )}
        </>
      )}

      {notificationsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-4"
          onClick={() => setNotificationsOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Clinical notifications"
            className="my-auto flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-[#1C3A4A] bg-[#051F2D] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#1C3A4A] px-4 py-3.5 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <Bell className="size-4 shrink-0 text-[#22D3EE]" aria-hidden="true" />
                <h2 className="truncate text-sm font-bold text-[#F0F7FA]">
                  Notifications ({vetNotifications.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                aria-label="Close notifications"
                className="flex size-8 shrink-0 items-center justify-center rounded-md border border-[#1C3A4A] text-[#93B3C3] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              {vetNotifications.length > 0 ? (
                <div className="space-y-2.5">
                  {vetNotifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false);
                        selectSection(item.section);
                      }}
                      className="w-full rounded-lg border border-[#1C3A4A] bg-[#042230] p-3 text-left transition-colors hover:border-[#22D3EE]/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 break-words text-xs font-bold text-[#F0F7FA]">{item.title}</span>
                        <span className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[9px] font-bold ${item.tone}`}>
                          {item.time}
                        </span>
                      </div>
                      <p className="mt-1 break-words text-[11px] text-[#93B3C3]">{item.detail}</p>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No recorded activity"
                  note="No clinical notifications recorded yet. Real alerts appear here when farmer bookings arrive, follow-ups become due, or medication withdrawals are active."
                  icon={Bell}
                />
              )}
            </div>
          </section>
        </div>
      )}

      <div
        id="vet-toast"
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed bottom-5 left-1/2 z-[100] w-[calc(100vw-1.5rem)] max-w-md -translate-x-1/2 rounded-md border border-[#22D3EE]/30 bg-[#051F2D] px-4 py-3 text-center text-xs font-semibold text-[#F0F7FA] shadow-2xl opacity-0 translate-y-4 transition-all"
      ></div>
    </div>
  );
}

function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" x2="12" y1="15" y2="3" />
    </svg>
  );
}
