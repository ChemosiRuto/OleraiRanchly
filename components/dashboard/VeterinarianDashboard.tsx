'use client';

import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity, AlertTriangle, ArrowRight, ArrowUpRight, Beaker, Bell,
  CalendarDays, Check, ChevronDown, Clock, CloudSun, Coins, CreditCard,
  Droplets, Eye, FileText, Filter, HeartPulse, Home, Info, KeyRound, Leaf, LogOut,
  Mail, MapPin, Menu, MessageCircle, MessageSquareText, Pill, Plus, Printer,
  RotateCcw, Search, Settings, ShieldCheck, Star, Stethoscope, TrendingUp,
  Truck, UserRound, Users, X, type LucideIcon,
} from 'lucide-react';
import RoleSwitcher from './RoleSwitcher';
import VetPatientDialog from './VetPatientDialog';
import VetPatientDetailsModal from './VetPatientDetailsModal';
import VetRecordConsultModal, {
  type ConsultStatus,
  type VetConsult,
  type VetConsultDraft,
} from './VetRecordConsultModal';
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
import logo from '../../images/logoF.png';

type VetDashboardSection = 'overview' | 'patients' | 'schedule' | 'booking' | 'messages' | 'earnings' | 'reviews' | 'analytics' | 'reports' | 'profile' | 'settings';

type DialogState =
  | { kind: 'patient-details'; patientId: string }
  | { kind: 'add-patient' }
  | { kind: 'edit-patient'; patientId: string }
  | { kind: 'record-consult'; patientId?: string; consultId?: string }
  | { kind: 'message-farmer'; farmerId: string }
  | null;

type VetDashboardProps = { email: string };

const navigation: {
  group: string;
  items: { id: VetDashboardSection; label: string; icon: LucideIcon }[];
}[] = [
  { group: 'Practice', items: [{ id: 'overview', label: 'Overview', icon: Activity }, { id: 'patients', label: 'My patients', icon: UserRound }, { id: 'schedule', label: 'Schedule & follow-ups', icon: CalendarDays }, { id: 'booking', label: 'Bookings', icon: CalendarDays }, { id: 'reports', label: 'Reports', icon: FileText }] },
  { group: 'Account', items: [{ id: 'profile', label: 'My profile', icon: UserRound }, { id: 'settings', label: 'Settings', icon: Settings }] },
];

const dateToday = new Date().toISOString().split('T')[0];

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
type VetBooking = {
  id: string;
  patient: string;
  owner: string;
  animal: string;
  date: string;
  time: string;
  type: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  fee: number;
  phone: string;
  location: string;
  notes: string;
};

const bookings: VetBooking[] = [];

const messages = [
  { id: 'M-1', farmer: 'James Kiprop', location: 'Bomet', preview: 'My Jersey cow has not eaten since morning. Can you come by?', time: '2h ago', unread: true, patient: 'Jersey Cow #402' },
  { id: 'M-2', farmer: 'Mary Chebet', location: 'Kericho', preview: 'Thanks for the hoof treatment. The bull is walking better now.', time: '1d ago', unread: false, patient: 'Friesian Bull #118' },
  { id: 'M-3', farmer: 'Grace Rotich', location: 'Narok', preview: 'When is the next vaccination round for dairy cows?', time: '2d ago', unread: false, patient: 'Dairy Cow #219' },
];

const earnings = [
  { date: '2025-09-09', amount: 4500, consults: 3 },
  { date: '2025-09-10', amount: 7200, consults: 5 },
  { date: '2025-09-11', amount: 3100, consults: 2 },
  { date: '2025-09-12', amount: 9800, consults: 6 },
  { date: '2025-09-13', amount: 5400, consults: 4 },
  { date: '2025-09-14', amount: 6700, consults: 5 },
  { date: '2025-09-15', amount: 4000, consults: 3 },
];

const reviews = [
  { id: 'R-1', farmer: 'James Kiprop', location: 'Bomet', rating: 5, comment: 'Professional and kind with my animals. Highly recommend.', time: '3 days ago' },
  { id: 'R-2', farmer: 'Mary Chebet', location: 'Kericho', rating: 5, comment: 'Quick response during emergency. Saved my bull.', time: '1 week ago' },
  { id: 'R-3', farmer: 'Peter Kirui', location: 'Bomet', rating: 4, comment: 'Good service, fair pricing for deworming.', time: '2 weeks ago' },
];

function SectionHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
      <div>
        <p className="text-[10px] font-bold tracking-[0.18em] text-[#67E8F9]">{eyebrow}</p>
        <h2 className="mt-1 text-xl font-bold text-[#F0F7FA] sm:text-2xl">{title}</h2>
        {description && <p className="mt-2 text-sm leading-relaxed text-[#93B3C3]">{description}</p>}
      </div>
      {action && <div className="flex-shrink-0">{action}</div>}
    </div>
  );
}

function Panel({ title, icon: Icon, action, className, children }: { title: string; icon: LucideIcon; action?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={`rounded-lg border border-[#1C3A4A] bg-[#062E40] p-4 sm:p-5 ${className ?? ''}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className="size-4 text-[#22D3EE]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#F0F7FA]">{title}</h3>
        </div>
        {action}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function MetricCard({ label, value, detail, icon: Icon, tone = 'cyan' }: { label: string; value: string; detail?: string; icon: LucideIcon; tone?: 'cyan' | 'green' | 'amber' | 'blue' | 'purple' }) {
  const iconToneMap: Record<string, string> = {
    cyan: 'text-[#22D3EE]',
    green: 'text-[#67E8F9]',
    amber: 'text-[#22D3EE]',
    blue: 'text-[#67E8F9]',
    purple: 'text-[#22D3EE]',
  };
  return (
    <div className="rounded-lg border border-[#1C3A4A] bg-[#062E40] p-4 transition-colors hover:border-[#22D3EE]/40">
      <div className="mb-2 flex items-center gap-2">
        <Icon className={`size-4 ${iconToneMap[tone]}`} aria-hidden="true" />
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">{label}</p>
      </div>
      <p className="text-2xl font-bold text-[#F0F7FA]">{value}</p>
      {detail && <p className="mt-1 text-xs leading-relaxed text-[#B8CDD8]">{detail}</p>}
    </div>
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
  const badgeClass =
    tone === 'cyan' || tone === 'blue' || tone === 'green' || tone === 'amber' || tone === 'gold'
      ? 'bg-[#22D3EE]/10 text-[#22D3EE] border-[#22D3EE]/30 group-hover:bg-[#22D3EE]/20 group-hover:border-[#22D3EE]/60'
      : 'bg-[#22D3EE]/10 text-[#22D3EE] border-[#22D3EE]/30';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex w-full min-w-0 border border-[#1C3A4A] bg-[#062E40] text-left transition-all duration-200 hover:-translate-y-1.5 hover:border-[#22D3EE]/50 hover:bg-[#09394F] hover:shadow-2xl ${compactOnMobile ? 'min-h-[88px] min-[375px]:min-h-[120px] max-[374px]:min-h-[80px] flex-row items-center justify-start gap-2 rounded-xl px-2 py-2 max-[374px]:px-1 max-[374px]:py-1 md:min-h-[400px] md:flex-col md:items-stretch md:justify-between md:gap-3 md:rounded-2xl md:p-8 lg:min-h-[440px] lg:p-9' : 'min-h-[360px] flex-col justify-between rounded-2xl p-6 sm:min-h-[400px] sm:p-8 lg:min-h-[440px] lg:p-9'}`}
    >
      <div className={compactOnMobile ? 'shrink-0 md:w-full' : ''}>
        <div className={`flex items-start justify-between gap-4 ${compactOnMobile ? 'w-auto md:w-full' : 'w-full'}`}>
          <span className={`flex items-center justify-center border transition-all duration-200 group-hover:scale-105 ${compactOnMobile ? `size-9 rounded-lg max-[374px]:size-8 md:size-[4.5rem] md:rounded-xl ${badgeClass}` : `size-16 rounded-xl sm:size-[4.5rem] ${badgeClass}`}`}>
            <Icon className={compactOnMobile ? 'size-4 md:size-9' : 'size-8 sm:size-9'} aria-hidden="true" />
          </span>
          <span className={`items-center justify-center rounded-full border border-[#1C3A4A] bg-[#042230] text-[#7A95A3] transition-all group-hover:border-[#22D3EE]/50 group-hover:bg-[#22D3EE]/15 group-hover:text-[#22D3EE] ${compactOnMobile ? 'hidden size-9 md:flex' : 'flex size-9'}`}>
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

      <div className={compactOnMobile ? 'mt-6 hidden border-t border-[#1C3A4A] pt-4 md:block' : 'mt-6 border-t border-[#1C3A4A] pt-4'}>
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

export default function VeterinarianDashboard({ email }: VetDashboardProps) {
  const router = useRouter();
  const [activeSection, setActiveSection] = useState<VetDashboardSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [patientSearch, setPatientSearch] = useState('');
  const [patientFilter, setPatientFilter] = useState('All');
  const [messageFilter, setMessageFilter] = useState('All');
  const [bookingFilter, setBookingFilter] = useState<'All' | 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled'>('All');
  const [scheduleFilter, setScheduleFilter] = useState<'all' | ConsultStatus>('all');
  const [scheduleSearch, setScheduleSearch] = useState('');
  const [reportCategory, setReportCategory] = useState<'all' | 'patients' | 'withdrawals' | 'consults' | 'bookings'>('all');
  const [reportStatusFilter, setReportStatusFilter] = useState<'All' | PatientStatus>('All');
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

    if (existingConsultId) {
      setConsults((current) =>
        current.map((item) =>
          item.id === existingConsultId ? { id: item.id, ...consultFields } : item,
        ),
      );
      notify(`Consultation for ${consultFields.patient} updated (${consultFields.status}).`);
    } else {
      const newConsult: VetConsult = {
        id: `C-${Date.now()}`,
        ...consultFields,
      };
      setConsults((current) => [newConsult, ...current]);
      notify(`Consultation logged for ${consultFields.patient} (${consultFields.status}).`);
    }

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

          return {
            ...patient,
            status: nextStatus,
            statusUpdatedAt: statusChanged ? today : patient.statusUpdatedAt,
            statusHistory: nextHistory,
            lastVisit: consultFields.status === 'completed' ? consultFields.date : patient.lastVisit,
            nextDue: consultFields.followUpDate || patient.nextDue,
            updatedAt: today,
          };
        }),
      );
    }

    setDialog(null);
  };

  const handleConsultStatusQuickUpdate = (consultId: string, nextStatus: ConsultStatus) => {
    setConsults((current) =>
      current.map((item) =>
        item.id === consultId ? { ...item, status: nextStatus } : item,
      ),
    );
    notify(`Schedule entry marked as ${nextStatus}.`);
  };

  const handleDeleteConsult = (consultId: string) => {
    setConsults((current) => current.filter((item) => item.id !== consultId));
    notify('Consultation entry removed.');
  };

  const handleLogout = () => {
    router.push('/login?authError=logged_out');
  };

  const selectSection = (section: VetDashboardSection) => {
    setActiveSection(section);
    setSidebarOpen(false);
  };

  const handleSavePatient = (draft: VetPatientDraft, existingId?: string) => {
    const today = getLocalIsoDate();
    const { statusNote, ...fields } = draft;

    if (existingId) {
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

          return {
            ...patient,
            ...fields,
            statusUpdatedAt: shouldAppendEvent ? today : patient.statusUpdatedAt,
            statusHistory: nextHistory,
            updatedAt: today,
          };
        }),
      );
      notify(`${fields.name}'s record updated (${getPatientStatusMeta(fields.status).label}).`);
      setDialog(null);
      return;
    }

    const newId = `P-${Date.now()}`;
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
    notify(`${fields.name} registered as a patient (${getPatientStatusMeta(fields.status).label}).`);
    setDialog(null);
  };

  const handleDeletePatient = (patientId: string) => {
    setPatients((current) => current.filter((p) => p.id !== patientId));
    notify('Patient record deleted.');
    setDialog(null);
  };

  const handlePatientStatusUpdate = (patientId: string, status: PatientStatus, note: string) => {
    const today = getLocalIsoDate();
    setPatients((current) =>
      current.map((patient) => {
        if (patient.id !== patientId) return patient;
        return {
          ...patient,
          status,
          statusUpdatedAt: today,
          statusHistory: [
            createStatusEvent(status, note, patient.status),
            ...patient.statusHistory,
          ],
          updatedAt: today,
        };
      }),
    );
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

  const renderOverview = () => {
    return (
      <>
        <SectionHeading
          eyebrow="PRACTICE / OVERVIEW"
          title="Practice overview"
          description="Today's consultations, active patients, and earnings at a glance."
          action={
            <button
              type="button"
              onClick={() => setDialog({ kind: 'add-patient' })}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#22D3EE]/30 bg-gradient-to-r from-[#062E40] to-[#042230] py-1 pl-1 pr-4 text-sm font-semibold text-[#67E8F9] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_4px_12px_rgba(34,211,238,0.16)] transition-all hover:-translate-y-0.5 hover:border-[#22D3EE]/60 hover:from-[#09394F]"
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-[#22D3EE]/15 ring-1 ring-[#22D3EE]/30 transition-colors group-hover:bg-[#22D3EE]/25">
                <Plus className="size-4" />
              </span>
              Add patient
            </button>
          }
        />

        <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard label="Active patients" value={String(activePatients)} detail="Needs follow-up or care" icon={AlertTriangle} tone="amber" />
          <MetricCard label="Consults today" value={String(todaysConsults)} detail="Scheduled for today" icon={CalendarDays} tone="cyan" />
          <MetricCard label="Earnings this month" value={`KSh ${totalEarnings.toLocaleString('en-KE')}`} detail="Completed consultations" icon={Coins} tone="green" />
          <MetricCard label="Follow-ups due" value={String(pendingFollowUps)} detail="Due today" icon={Clock} tone="blue" />
        </div>

        <section aria-label="Veterinarian quick actions" className="mb-7">
          <SectionHeading eyebrow="PRACTICE TOOLS" title="Quick actions" description="Jump straight to the pages you use most across your veterinary workspace." />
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
              highlights={['Today\'s visits', 'Due follow-ups', 'Upcoming care']}
              actionLabel="Open schedule"
              mobileActionLabel="Schedule"
              tone="amber"
              compactOnMobile
              onClick={() => selectSection('schedule')}
            />
            <QuickAction
              icon={Stethoscope}
              title="Bookings"
              note="Confirm farmer visit requests, review booking details, and keep your appointment calendar organised."
              highlights={['Visit requests', 'Confirmations', 'Farm locations']}
              actionLabel="Manage bookings"
              mobileActionLabel="Bookings"
              tone="blue"
              compactOnMobile
              onClick={() => selectSection('booking')}
            />
            <QuickAction
              icon={TrendingUp}
              title="Earnings & analytics"
              note="Monitor consultation income, practice performance, and patient trends over time."
              highlights={['Revenue', 'Consultations', 'Performance']}
              actionLabel="View analytics"
              mobileActionLabel="Analytics"
              tone="gold"
              compactOnMobile
              onClick={() => selectSection('analytics')}
            />
            <QuickAction
              icon={FileText}
              title="Practice reports"
              note="Generate clinical health summaries, drug withdrawal alerts, and consultation revenue reports."
              highlights={['Health summary', 'Withdrawal alerts', 'CSV export']}
              actionLabel="Open reports"
              mobileActionLabel="Reports"
              tone="blue"
              compactOnMobile
              onClick={() => selectSection('reports')}
            />
            <QuickAction
              icon={Settings}
              title="Profile & settings"
              note="Update your practice profile, availability, notifications, and service preferences."
              highlights={['Practice profile', 'Availability', 'Preferences']}
              actionLabel="Open profile"
              mobileActionLabel="Profile"
              tone="cyan"
              compactOnMobile
              onClick={() => selectSection('profile')}
            />
          </div>
        </section>

        <div className="mb-5 grid gap-4">
          <Panel title="Today's schedule" icon={CalendarDays} className="lg:col-span-1">
            {consults.filter((c) => c.date === dateToday).length ? (
              <div className="space-y-3">
                {consults.filter((c) => c.date === dateToday).map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-[#1C3A4A] bg-[#042230]">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[#F0F7FA]">{c.patient}</p>
                      <p className="text-[10px] text-[#93B3C3]">{c.owner} Â· {c.type}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1 text-right">
                      <span className="text-xs font-mono font-bold">{c.time}</span>
                      <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[9px] font-bold ${c.status === 'completed' ? 'border-[#34D399]/30 bg-[#34D399]/10 text-[#6EE7B7]' : 'border-[#22D3EE]/30 bg-[#22D3EE]/10 text-[#67E8F9]'}`}>
                        {c.status === 'completed' ? 'Done' : 'Upcoming'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No consults today" note="Your schedule is clear. Use Add patient to schedule a visit." icon={CalendarDays} />
            )}
          </Panel>
        </div>

        <Panel title="Recent activity" icon={Activity}>
          {(() => {
            const activityItems = [
              ...consults.map((c) => ({
                id: `consult-${c.id}`,
                action: `${c.type} (${c.status.charAt(0).toUpperCase() + c.status.slice(1)})`,
                subject: `${c.patient} · ${c.owner}`,
                metric: c.fee > 0 ? `KSh ${c.fee.toLocaleString('en-KE')}` : 'No fee',
                dateLabel: `${c.date} ${c.time}`,
                sortKey: `${c.date}T${c.time}`,
              })),
              ...patients.map((p) => {
                const latest = p.statusHistory[0];
                return {
                  id: `patient-${p.id}`,
                  action: latest ? `Patient ${getPatientStatusMeta(latest.status).label}` : 'Patient registered',
                  subject: `${p.name} · ${p.owner}`,
                  metric: p.tag,
                  dateLabel: latest ? `${latest.date} ${latest.time}` : p.updatedAt,
                  sortKey: `${latest?.date || p.updatedAt}T${latest?.time || '00:00'}`,
                };
              }),
            ]
              .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
              .slice(0, 6);

            return activityItems.length ? (
              <div className="space-y-3">
                {activityItems.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-[#1C3A4A]/60 bg-[#042230]/50">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[#F0F7FA]">{item.action}</p>
                      <p className="text-[10px] text-[#93B3C3]">{item.subject}</p>
                    </div>
                    <div className="flex items-end gap-2 text-right">
                      <span className="font-mono text-xs font-bold text-[#67E8F9]">{item.metric}</span>
                      <span className="text-[10px] text-[#7A95A3]">{item.dateLabel}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No recent activity"
                note="Activity will appear here automatically as you add patients, update statuses, or record consultations."
                icon={Activity}
              />
            );
          })()}
        </Panel>
      </>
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
              className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-3 py-2 text-xs font-semibold text-[#67E8F9] hover:bg-[#22D3EE]/20"
            >
              <Plus className="size-3.5" /> Add patient
            </button>
          }
        />

        <div className="mb-4 flex flex-wrap gap-2">
          <input
            value={patientSearch}
            onChange={(e) => setPatientSearch(e.target.value)}
            placeholder="Search by name, tag, owner, or location…"
            className="w-full sm:w-72 rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
          />
          {['All', 'Healthy', 'Under care', 'Needs attention', 'Critical', 'Quarantined', 'Recovered'].map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setPatientFilter(status)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
                patientFilter === status
                  ? 'border-[#22D3EE]/50 bg-[#22D3EE]/10 text-[#67E8F9]'
                  : 'border-[#1C3A4A] bg-[#062E40] text-[#93B3C3] hover:text-white'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="rounded-lg border border-[#1C3A4A] bg-[#062E40] overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#1C3A4A] bg-[#042230]/50">
                <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Patient</th>
                <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Owner</th>
                <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Location</th>
                <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Status</th>
                <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Next due</th>
                <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3] text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C3A4A]/60">
              {filteredPatients.length ? (
                filteredPatients.map((p) => (
                  <tr key={p.id} className="hover:bg-[#1C3A4A]/10 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-[#042230]/60 text-xs font-bold text-[#B8CDD8]">
                          {p.tag.charAt(0)}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-[#F0F7FA]">{p.name}</p>
                          <p className="text-[10px] text-[#93B3C3]">{p.breed} Â· {p.species}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm font-medium text-[#F0F7FA]">{p.owner}</p>
                      <p className="text-[10px] text-[#93B3C3]">{p.ownerPhone}</p>
                    </td>
                    <td className="px-4 py-3 text-sm text-[#B8CDD8]">{p.location}</td>
                    <td className="px-4 py-3">
                      {(() => {
                        const meta = getPatientStatusMeta(p.status as PatientStatus);
                        return (
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[9px] font-bold border ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3 text-sm font-mono text-[#B8CDD8]">{p.nextDue}</td>
                    <td className="px-4 py-3 text-right">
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

        <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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

        <div className="mt-5 rounded-xl border border-[#1C3A4A] bg-[#042230] p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
              Follow-ups scheduled from consults
            </p>
            <span className="font-mono text-[11px] text-[#93B3C3]">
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
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1C3A4A]/60 bg-[#062E40]/60 px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-[#F0F7FA]">{c.patient}</p>
                        <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[9px] font-bold ${statusBadgeClass(c.status)}`}>
                          {statusLabel(c.status)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[#93B3C3]">
                        {c.owner} · {c.diagnosis || c.notes || c.type}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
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
                        className="rounded-md border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#67E8F9] hover:bg-[#22D3EE]/20"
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
    const filtered = bookings.filter((b) => bookingFilter === 'All' || statusLabel(b.status) === bookingFilter);

    return (
      <>
        <SectionHeading
          eyebrow="PRACTICE / BOOKINGS"
          title="Appointment bookings"
          description="Incoming appointment requests from farmers. Confirm, reschedule, or mark complete."
        />

        <div className="mb-4 flex flex-wrap gap-2">
          {(['All', 'Pending', 'Confirmed', 'Completed', 'Cancelled'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setBookingFilter(status)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
                bookingFilter === status
                  ? 'border-[#22D3EE] bg-[#22D3EE]/10 text-white'
                  : 'border-[#1C3A4A] bg-[#062E40] text-[#93B3C3] hover:border-[#22D3EE]/50 hover:text-white'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <EmptyState title="No bookings" note="No appointment requests match this filter." icon={CalendarDays} />
        ) : (
          <div className="space-y-3">
            {filtered.map((b) => (
              <div key={b.id} className="flex items-center justify-between gap-3 p-4 rounded-lg border border-[#1C3A4A] bg-[#042230]">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#F0F7FA]">{b.patient}</p>
                      <p className="text-[10px] text-[#93B3C3]">{b.owner} Â· {b.animal}</p>
                    </div>
                    <div className="flex items-end gap-2 text-right">
                      <span className="font-mono text-xs font-bold text-[#F0F7FA]">{b.time}</span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[9px] font-bold ${
                          b.status === 'confirmed'
                            ? 'border-[#34D399]/30 bg-[#34D399]/10 text-[#6EE7B7]'
                            : b.status === 'pending'
                            ? 'border-[#FCD34D]/30 bg-[#FCD34D]/10 text-[#FCD34D]'
                            : b.status === 'cancelled'
                            ? 'border-[#F87171]/30 bg-[#F87171]/10 text-[#F87171]'
                            : 'border-[#22D3EE]/30 bg-[#22D3EE]/10 text-[#67E8F9]'
                        }`}
                      >
                        {statusLabel(b.status)}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-[#7A95A3]">
                    {b.type} Â· {b.date} Â· Fee: KSh {b.fee.toLocaleString('en-KE')}
                  </p>
                  {b.notes && (
                    <p className="mt-1 text-[10px] text-[#93B3C3] truncate md:max-w-[320px]">{b.notes}</p>
                  )}
                </div>
                <div className="flex items-end gap-2">
                  {b.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => notify(`Booking ${b.id} confirmed for ${b.owner}`)}
                      className="text-xs font-semibold text-[#34D399] hover:text-white"
                    >
                      Confirm <Check className="ml-1 inline size-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => notify(`Opened details for ${b.patient}`)}
                    className="text-xs font-semibold text-[#22D3EE] hover:text-white"
                  >
                    Details <ArrowRight className="ml-1 inline size-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </>
    );
  };


  const renderMessages = () => {
    return (
      <>
        <SectionHeading
          eyebrow="CLIENTS / MESSAGES"
          title="Farmer messages"
          description="Chat with farmers about their animals, bookings, and follow-up care."
        />

        <div className="mb-4 flex flex-wrap gap-2">
          {['All', 'Unread', 'Read'].map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setMessageFilter(status.toLowerCase() === 'all' ? 'All' : status.toLowerCase())}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
                messageFilter === status.toLowerCase() || (messageFilter === 'All' && status === 'All')
                  ? 'border-[#22D3EE]/50 bg-[#22D3EE]/10 text-[#67E8F9]'
                  : 'border-[#1C3A4A] bg-[#062E40] text-[#93B3C3] hover:text-white'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          {messages
            .filter((m) => messageFilter === 'All' || (messageFilter === 'Unread' ? m.unread : !m.unread))
            .map((m) => (
              <div
                key={m.id}
                onClick={() => setDialog({ kind: 'message-farmer', farmerId: m.id })}
                className={`flex items-center justify-between gap-3 p-3 rounded-lg border transition-colors hover:bg-[#1C3A4A]/10 cursor-pointer ${
                  m.unread ? 'border-[#22D3EE]/40 bg-[#22D3EE]/10' : 'border-transparent'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[#F0F7FA]">{m.farmer}</p>
                    <span className="text-[10px] text-[#7A95A3]">{m.time}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#93B3C3] truncate">{m.preview}</p>
                  <p className="text-[10px] text-[#7A95A3]">{m.location} Â· {m.patient}</p>
                </div>
                {m.unread && (
                  <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#22D3EE] text-[#071018] text-[9px] font-bold">
                    1
                  </div>
                )}
              </div>
            ))}
        </div>

        {messages.filter((m) => messageFilter === 'All' || (messageFilter === 'Unread' ? m.unread : !m.unread)).length === 0 && (
          <EmptyState
            title={messageFilter === 'Unread' ? 'No unread messages' : 'No messages yet'}
            note="Farmer inquiries will appear here."
            icon={MessageCircle}
          />
        )}
      </>
    );
  };

  const renderEarnings = () => {
    const weekTotal = earnings.reduce((sum, e) => sum + e.amount, 0);
    const totalConsults = earnings.reduce((sum, e) => sum + e.consults, 0);
    return (
      <>
        <SectionHeading
          eyebrow="CLIENTS / EARNINGS"
          title="Practice earnings"
          description="Consultation revenue and payment activity across your practice."
        />

        <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard label="This week" value={`KSh ${weekTotal.toLocaleString('en-KE')}`} detail={totalConsults + ' consults'} icon={Coins} tone="green" />
          <MetricCard label="Total consults" value={String(totalConsults)} detail="All-time count" icon={Activity} tone="cyan" />
          <MetricCard label="Avg per consult" value={`KSh ${Math.round(weekTotal / Math.max(totalConsults, 1)).toLocaleString('en-KE')}`} detail="7-day average" icon={CreditCard} tone="blue" />
          <MetricCard label="Pending" value="KSh 0" detail="Awaiting payment" icon={AlertTriangle} tone="amber" />
        </div>

        <Panel title="Recent payments" icon={Activity} action={<span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">This week</span>}>
          <div className="space-y-2">
            {earnings.map((e) => (
              <div key={e.date} className="flex items-center justify-between gap-3 px-3 py-2 rounded-md border border-[#1C3A4A]/60 bg-[#042230]/50">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#F0F7FA]">{e.consults} consultations</p>
                  <p className="text-[10px] text-[#93B3C3]">{e.date}</p>
                </div>
                <span className="font-mono text-sm font-bold text-[#6EE7B7]">KSh {e.amount.toLocaleString('en-KE')}</span>
              </div>
            ))}
          </div>
        </Panel>

        <div className="mt-5 rounded-lg border border-[#1C3A4A] bg-[#042230] p-4">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">Payout summary</p>
          <div className="grid gap-3 sm:grid-cols-2 text-center">
            <div className="rounded-lg border border-[#1C3A4A] bg-[#042230]/60 p-3">
              <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">M-Pesa</p>
              <p className="mt-1 font-mono text-sm font-bold text-[#F0F7FA]">KSh 12,400</p>
            </div>
            <div className="rounded-lg border border-[#1C3A4A] bg-[#042230]/60 p-3">
              <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">Bank transfer</p>
              <p className="mt-1 font-mono text-sm font-bold text-[#F0F7FA]">KSh 8,600</p>
            </div>
          </div>
        </div>
      </>
    );
  };

  const renderReviews = () => {
    return (
      <>
        <SectionHeading
          eyebrow="CLIENTS / REVIEWS"
          title="Client reviews"
          description="Feedback from farmers you have served."
        />

        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {reviews.map((r) => (
            <div key={r.id} className="rounded-lg border border-[#1C3A4A] bg-[#042230] p-4">
              <div className="mb-2 flex items-center gap-2">
                <div className="flex items-center gap-1 text-[#FCD34D]">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star key={star} className="size-3.5" fill={star <= r.rating ? '#FCD34D' : 'none'} stroke={star <= r.rating ? '#FCD34D' : '#1C3A4A'} strokeWidth={1.5} />
                  ))}
                </div>
                <span className="text-[10px] text-[#7A95A3]">{r.time}</span>
              </div>
              <p className="mb-2 text-sm leading-relaxed text-[#B8CDD8]">&ldquo;{r.comment}&rdquo;</p>
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold text-[#F0F7FA]">{r.farmer}</p>
                <p className="text-[10px] text-[#93B3C3]">{r.location}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-lg border border-[#1C3A4A] bg-[#042230]/60 p-4">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">Practice rating</p>
          <div className="flex items-center gap-2">
            <span className="text-2xl font-black text-[#F0F7FA]">4.7</span>
            <span className="text-xs text-[#7A95A3]">(12 reviews Â· 98% positive)</span>
          </div>
        </div>
      </>
    );
  };




  const renderAnalytics = () => {
    const weekEarnings = earnings.slice(-7).reduce((sum, e) => sum + e.amount, 0);
    const weekConsults = earnings.slice(-7).reduce((sum, e) => sum + e.consults, 0);
    return (
      <>
        <SectionHeading
          eyebrow="INSIGHTS / ANALYTICS"
          title="Practice analytics"
          description="Consultation volume, revenue trends, and patient mix."
          action={
            <button type="button" onClick={() => selectSection('reports')} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[#26536B] px-3 text-xs font-semibold text-[#B8CDD8] hover:border-[#22D3EE] hover:text-white">
              <DownloadIcon className="size-4" /> Open reports
            </button>
          }
        />

        <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard label="Week revenue" value={`KSh ${weekEarnings.toLocaleString('en-KE')}`} detail="Last 7 days" icon={Coins} tone="green" />
          <MetricCard label="Week consults" value={String(weekConsults)} detail="Completed" icon={Activity} tone="cyan" />
          <MetricCard label="Active patients" value={String(patients.length)} detail="On your roster" icon={UserRound} tone="blue" />
          <MetricCard label="Follow-ups due" value={String(pendingFollowUps)} detail="This week" icon={Clock} tone="amber" />
        </div>

        <Panel title="Revenue by day" icon={TrendingUp}>
          <div className="mt-3 grid grid-cols-7 gap-2">
            {earnings.map((e) => (
              <div key={e.date} className="flex flex-col items-center gap-1">
                <span className="text-[9px] text-[#7A95A3]">{e.date.slice(5)}</span>
                <div className="flex size-5 flex-col items-end justify-end gap-0.5 rounded-t-lg bg-[#22D3EE]/10">
                  <div className="w-full rounded-t-lg bg-[#22D3EE]" style={{ height: Math.max(20, (e.amount / 9800) * 100) + '%' }}></div>
                </div>
                <span className="text-[9px] font-mono font-bold text-[#B8CDD8]">KSh {e.amount}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Patient mix" icon={Activity}>
          <div className="mt-3 space-y-3">
            {['Dairy cow', 'Beef cattle', 'Goat', 'Calf'].map((species) => {
              const count = patients.filter((p) => p.species === species).length;
              const maxCount = Math.max(...['Dairy cow', 'Beef cattle', 'Goat', 'Calf'].map((s) => patients.filter((p) => p.species === s).length));
              return (
                <div key={species} className="flex items-center justify-between gap-3 px-3 py-2 rounded-md border border-[#1C3A4A]/60 bg-[#042230]/50">
                  <span className="text-sm text-[#B8CDD8]">{species}</span>
                  <div className="flex-1 h-1.5 w-full overflow-hidden rounded-full border border-[#1C3A4A] bg-[#042230] ml-3">
                    <div className="h-full bg-[#22D3EE]" style={{ width: maxCount ? (count / maxCount) * 100 : 0 }}></div>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#F0F7FA]">{count}</span>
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
      location: 'Practice',
      statusLabel: c.status === 'completed' ? 'Completed' : 'Upcoming',
      statusClass:
        c.status === 'completed'
          ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]'
          : 'border-[#22D3EE]/35 bg-[#22D3EE]/10 text-[#67E8F9]',
      details: `${c.type} consultation`,
      metric: `KSh ${c.fee.toLocaleString('en-KE')}`,
      hasWithdrawal: false,
      patientId: undefined,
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

        <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard label="Total patients" value={String(patients.length)} detail="Registered livestock" icon={UserRound} tone="cyan" />
          <MetricCard label="Needs care / attention" value={String(activePatients)} detail="Under care, attention, or critical" icon={AlertTriangle} tone="amber" />
          <MetricCard label="Withdrawal alerts" value={String(withdrawalRows.length)} detail="Active milk/meat holds" icon={Pill} tone="purple" />
          <MetricCard label="Consult revenue" value={`KSh ${totalEarnings.toLocaleString('en-KE')}`} detail="Recorded practice earnings" icon={Coins} tone="green" />
        </div>

        <div className="mb-5 grid gap-4 lg:grid-cols-2">
          <Panel title="Clinical status breakdown" icon={HeartPulse}>
            <div className="mt-2 space-y-2.5">
              {PATIENT_STATUS_ORDER.map((status) => {
                const meta = PATIENT_STATUS_META[status];
                const count = patients.filter((p) => p.status === status).length;
                const pct = patients.length ? Math.round((count / patients.length) * 100) : 0;
                return (
                  <div key={status} className="flex items-center gap-3 rounded-md border border-[#1C3A4A]/60 bg-[#042230]/50 px-3 py-2">
                    <span className={`size-2 shrink-0 rounded-full ${meta.dotClass}`} />
                    <span className="w-32 text-xs font-semibold text-[#F0F7FA]">{meta.label}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full border border-[#1C3A4A] bg-[#042230]">
                      <div className="h-full bg-[#22D3EE]" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-12 text-right font-mono text-xs font-bold text-[#B8CDD8]">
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
              className="rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs font-semibold text-[#F0F7FA] outline-none focus:border-[#22D3EE]"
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

        <div className="rounded-lg border border-[#1C3A4A] bg-[#062E40] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#1C3A4A] bg-[#042230]/50">
                <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Type</th>
                <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Record / Patient</th>
                <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Owner</th>
                <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Status</th>
                <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Clinical / Summary Notes</th>
                <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Date</th>
                <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3] text-right">Metric / Action</th>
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

  const renderProfile = () => {
    const name = 'Dr. Samuel Otieno';
    const roleTitle = 'Licensed Veterinary Officer';
    const regNo = 'KVB/2019/04521';
    const location = 'Bomet County';
    return (
      <>
        <SectionHeading
          eyebrow="ACCOUNT / PROFILE"
          title="My profile"
          description="Manage how farmers see you across the veterinary network."
          action={
            <span className="inline-flex items-center gap-2 rounded-full border border-[#22D3EE]/30 bg-[#22D3EE]/[0.07] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
              <ShieldCheck className="size-3.5" /> Verified vet
            </span>
          }
        />

        <div className="rounded-lg border border-[#1C3A4A] bg-[#042230] p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <div className="flex size-20 items-center justify-center rounded-full bg-gradient-to-br from-[#22D3EE] to-[#0891B2] text-2xl font-black text-[#031A26] shadow-lg shadow-[#22D3EE]/20 ring-4 ring-[#22D3EE]/15 sm:size-24 sm:text-3xl">
                  {name.split(' ').map((n) => n.charAt(0)).join('').toUpperCase() || 'DV'}
                </div>
                <span className="absolute -bottom-1 -right-1 flex size-7 items-center justify-center rounded-full border-2 border-[#062E40] bg-[#22D3EE] text-[#031A26]">
                  <Check className="size-3.5" />
                </span>
              </div>
              <div className="min-w-0">
                <div className="mb-1.5 flex items-center gap-2">
                  <h2 className="text-xl font-bold text-[#F0F7FA] sm:text-2xl">{name}</h2>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#67E8F9]">
                    Verified
                  </span>
                </div>
                <p className="text-sm text-[#93B3C3]">{roleTitle}</p>
                <p className="text-[10px] text-[#7A95A3]">Registration: {regNo}</p>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="text-right sm:text-left">
                <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">County</p>
                <p className="text-sm font-medium text-[#B8CDD8]">{location}</p>
              </div>
              <div className="text-right sm:text-left">
                <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">Consults this month</p>
                <p className="text-sm font-bold text-[#F0F7FA]">24</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 rounded-lg border border-[#1C3A4A] bg-[#042230] p-4 sm:p-6">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">Contact & availability</p>
          <div className="space-y-3">
            <div className="flex items-center gap-3 text-sm text-[#B8CDD8]">
              <Phone className="size-4 shrink-0 text-[#7A95A3]" />
              <div className="flex-1">
                <p className="font-medium text-[#F0F7FA]">+254 700 000 000</p>
                <p className="text-[10px] text-[#7A95A3]">Practice line</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-sm text-[#B8CDD8]">
              <Mail className="size-4 shrink-0 text-[#7A95A3]" />
              <div className="flex-1">
                <p className="font-medium text-[#F0F7FA]">samuel.otieno@vetcare.co.ke</p>
                <p className="text-[10px] text-[#7A95A3]">Professional email</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-sm text-[#B8CDD8]">
              <MapPin className="size-4 shrink-0 text-[#7A95A3]" />
              <div className="flex-1">
                <p className="font-medium text-[#F0F7FA]">Bomet town, near A104 junction</p>
                <p className="text-[10px] text-[#7A95A3]">Practice location</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-sm text-[#B8CDD8]">
              <Clock className="size-4 shrink-0 text-[#7A95A3]" />
              <div className="flex-1">
                <p className="font-medium text-[#F0F7FA]">Monâ€“Sat, 8:00 â€“ 17:00</p>
                <p className="text-[10px] text-[#7A95A3]">Consulting hours</p>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  };



  const renderSettings = () => {
    return (
      <>
        <SectionHeading
          eyebrow="ACCOUNT / SETTINGS"
          title="Settings"
          description="Configure notifications, availability, and practice preferences."
        />

        <div className="rounded-lg border border-[#1C3A4A] bg-[#042230] p-4 sm:p-6">
          <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">Notifications</p>
          <div className="space-y-3">
            {[
              { label: 'New consultation requests', description: 'Get notified when a farmer books a visit.', checked: true },
              { label: 'Follow-up reminders', description: 'Alerts for patients due for care.', checked: true },
              { label: 'Messages from farmers', description: 'Push notifications for new chats.', checked: false },
              { label: 'Weekly practice summary', description: 'Email report every Monday.', checked: true },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-3 p-3 rounded-md border border-[#1C3A4A]/60 bg-[#042230]/50">
                <div className="flex-1">
                  <p className="text-sm font-medium text-[#F0F7FA]">{item.label}</p>
                  <p className="text-[10px] text-[#7A95A3]">{item.description}</p>
                </div>
                <button
                  type="button"
                  className={`relative inline-flex size-5 shrink-0 cursor-pointer select-none rounded-full border-2 ${
                    item.checked
                      ? 'border-[#22D3EE] bg-[#22D3EE] after:absolute after:inset-0 after:rounded-full after:bg-white after:transition-colors'
                      : 'border-[#26536B] bg-transparent'
                  }`}
                >
                  <span className="sr-only">{item.label}</span>
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 rounded-lg border border-[#1C3A4A] bg-[#042230] p-4 sm:p-6">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">Availability</p>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 p-3 rounded-md border border-[#1C3A4A]/60 bg-[#042230]/50">
              <div className="flex-1">
                <p className="text-sm font-medium text-[#F0F7FA]">Available for consults</p>
                <p className="text-[10px] text-[#7A95A3]">Farmers can book you when online.</p>
              </div>
              <button type="button" className="relative inline-flex size-5 shrink-0 cursor-pointer select-none rounded-full border-2 border-[#22D3EE] bg-[#22D3EE] after:absolute after:inset-0 after:rounded-full after:bg-white after:transition-colors">
                <span className="sr-only">Available toggle</span>
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 p-3 rounded-md border border-[#1C3A4A]/60 bg-[#042230]/50">
              <div className="flex-1">
                <p className="text-sm font-medium text-[#F0F7FA]">Emergency on-call</p>
                <p className="text-[10px] text-[#7A95A3]">Receive urgent after-hours requests.</p>
              </div>
              <button type="button" className="relative inline-flex size-5 shrink-0 cursor-pointer select-none rounded-full border-2 border-[#26536B] bg-transparent">
                <span className="sr-only">On-call toggle</span>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-5 rounded-lg border border-[#1C3A4A] bg-[#042230] p-4 sm:p-6">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">Practice preferences</p>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 p-3 rounded-md border border-[#1C3A4A]/60 bg-[#042230]/50">
              <div className="flex-1">
                <p className="text-sm font-medium text-[#F0F7FA]">Service radius</p>
                <p className="text-[10px] text-[#7A95A3]">50 km from Bomet town</p>
              </div>
              <button type="button" className="text-xs font-semibold text-[#22D3EE] hover:text-white">Edit</button>
            </div>
            <div className="flex items-center justify-between gap-3 p-3 rounded-md border border-[#1C3A4A]/60 bg-[#042230]/50">
              <div className="flex-1">
                <p className="text-sm font-medium text-[#F0F7FA]">Consultation fee</p>
                <p className="text-[10px] text-[#7A95A3]">Standard on-farm visit rate</p>
              </div>
              <button type="button" className="text-xs font-semibold text-[#22D3EE] hover:text-white">Edit</button>
            </div>
          </div>
        </div>
      </>
    );
  };


  const renderMessageFarmer = (farmerId: string) => {
    const m = messages.find((x) => x.id === farmerId);
    if (!m) return null;
    return (
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={() => setDialog(null)}>
        <div className="absolute inset-0 flex items-center justify-center p-4">
          <div className="relative z-10 w-full max-w-md rounded-xl border border-[#1C3A4A] bg-[#042230] shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-[#1C3A4A]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <MessageCircle className="size-5 text-[#22D3EE]" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-[#F0F7FA]">Message {m.farmer}</h3>
                </div>
                <button type="button" onClick={() => setDialog(null)} className="text-[#93B3C3] hover:text-white">
                  <X className="size-5" />
                </button>
              </div>
            </div>
            <form onClick={(e) => e.stopPropagation()} className="p-5 space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-[0.14em] text-[#7A95A3]">From</label>
                <p className="mt-1 text-sm font-medium text-[#F0F7FA]">{m.farmer} Â· {m.location}</p>
              </div>
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Their message</label>
                <p className="mt-1 p-3 rounded-md border border-[#1C3A4A] bg-[#042230] text-sm text-[#B8CDD8]">{m.preview}</p>
              </div>
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-[0.14em] text-[#7A95A3]">Your reply</label>
                <textarea rows={4} placeholder="Type your replyâ€¦" className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]" />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#1C3A4A] pt-4">
                <button type="button" onClick={() => setDialog(null)} className="min-h-10 rounded-md border border-[#26536B] px-4 text-xs font-semibold text-[#B8CDD8] hover:text-white">Cancel</button>
                <button type="submit" className="min-h-10 rounded-md bg-[#22D3EE] px-4 text-xs font-bold text-[#031A26]">Send reply</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  };


  return (
    <div className="min-h-dvh bg-[#071018] text-[#F0F7FA]">
      {sidebarOpen && (
        <button type="button" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} className="fixed inset-0 z-40 bg-black/65 lg:hidden" />
      )}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col overflow-y-auto border-r border-[#1C3A4A] bg-[#062E40] transition-transform lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <Link href="/dashboard/veterinarian" className="flex items-center gap-3 border-b border-white/[0.07] px-5 py-4">
          <span className="flex size-10 items-center justify-center rounded-full bg-[#1C3A4A] ring-1 ring-[#22D3EE]/50">
            <Image src={logo} alt="" className="size-9 object-contain" />
          </span>
          <span className="text-base font-extrabold text-white">Olerai<span className="text-[#22D3EE]">Ranchly</span><span className="mt-1 block text-[9px] font-semibold tracking-[0.16em] text-[#7A95A3]">VET WORKSPACE</span></span>
        </Link>
        <RoleSwitcher activeRole="veterinarian" />
        <nav aria-label="Veterinarian dashboard" className="flex-1 px-3 py-4">
          {navigation.map((group) => (
            <div key={group.group} className="mb-4">
              <p className="px-3 pb-2 text-[9px] font-bold uppercase tracking-[0.18em] text-[#7A95A3]">{group.group}</p>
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
                        : 'border-transparent text-[#B8CDD8] hover:bg-white/[0.04] hover:text-white'
                    }`}
                  >
                    <item.icon aria-hidden="true" className={`size-4 ${activeSection === item.id ? 'text-[#22D3EE]' : 'text-[#7A95A3] group-hover:text-white'}`} />
                    <span className="flex-1">{item.label}</span>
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
          <button type="button" onClick={handleLogout} className="flex min-h-10 w-full items-center gap-3 rounded-md border border-[#26536B] px-3 text-xs font-semibold text-[#B8CDD8] hover:border-[#EF4444]/40 hover:text-[#FCA5A5]">
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </aside>

      <div className="min-h-dvh min-w-0 lg:pl-[264px]">
        <main className="w-auto min-w-0 m-[2%]">
          <div className="mb-4 flex items-center justify-between gap-3 rounded-md border border-[#22D3EE]/20 bg-[#22D3EE]/[0.06] px-3 py-2 text-[10px] text-[#B8CDD8]">
            <span className="flex items-center gap-2"><SparklesIcon className="size-3.5 text-[#22D3EE]" /> Account dashboard</span>
            <span className="hidden sm:inline">Patient records save to your account; other preview panels are not connected yet.</span>
          </div>

          {activeSection === 'overview' && renderOverview()}
          {activeSection === 'patients' && renderPatients()}
          {activeSection === 'schedule' && renderSchedule()}
          {activeSection === 'booking' && renderBookings()}
          {activeSection === 'messages' && renderMessages()}
          {activeSection === 'earnings' && renderEarnings()}
          {activeSection === 'reviews' && renderReviews()}
          {activeSection === 'analytics' && renderAnalytics()}
          {activeSection === 'reports' && renderReports()}
          {activeSection === 'profile' && renderProfile()}
          {activeSection === 'settings' && renderSettings()}

          {dialog && (
            <>
              {dialog.kind === 'patient-details' && (() => {
                const selectedPatient = patients.find((item) => item.id === dialog.patientId);
                return selectedPatient ? (
                  <VetPatientDetailsModal
                    patient={selectedPatient}
                    consults={consults.map((c) => ({
                      ...c,
                      status: c.status as 'completed' | 'upcoming',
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
              {dialog.kind === 'message-farmer' && renderMessageFarmer(dialog.farmerId)}
            </>
          )}
        </main>
      </div>

      <div id="vet-toast" className="fixed bottom-4 right-4 z-50 rounded-lg border border-[#1C3A4A] bg-[#042230] px-4 py-3 text-sm text-[#F0F7FA] shadow-2xl opacity-0 translate-y-4 transition-all"></div>
    </div>
  );
}

function SparklesIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M12 1l3 9.55L19.55 17 14 18.45 12 21l-2-2.55L4.45 17 6 18.45 9 10.55 12 1z" />
    </svg>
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

function Phone({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92" />
    </svg>
  );
}
