'use client';

import { type FormEvent, useCallback, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  Bell,
  CalendarDays,
  Check,
  Clock,
  Coins,
  Download,
  KeyRound,
  LogOut,
  MapPin,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Trash2,
} from 'lucide-react';
import {
  formatVetDisplayNameFromEmail,
  loadPaidVeterinarians,
  upsertPaidVeterinarian,
} from '@/lib/vetBookings';

export type VetWorkspaceSettings = {
  // Notifications & Clinical Alerts
  notifyNewBookings: boolean;
  notifyFollowUpDue: boolean;
  notifyWithdrawalAlerts: boolean;
  notifyBiosecurityWatch: boolean;
  notifyWeeklyDigest: boolean;

  // Availability & Scheduling
  availableForConsults: boolean;
  emergencyOnCall: boolean;
  autoConfirmRepeatClients: boolean;
  workingDays: string;
  startHour: string;
  endHour: string;
  defaultSlotMinutes: number;
  followUpLeadDays: number;

  // Practice Rates & Coverage
  baseLocation: string;
  serviceRadiusKm: number;
  clinicConsultFee: number;
  onFarmVisitFee: number;
  emergencyCallFee: number;
  temperatureUnit: 'C' | 'F';
  weightUnit: 'kg' | 'lb';
  updatedAt: string;
};

const DEFAULT_SETTINGS: VetWorkspaceSettings = {
  notifyNewBookings: true,
  notifyFollowUpDue: true,
  notifyWithdrawalAlerts: true,
  notifyBiosecurityWatch: true,
  notifyWeeklyDigest: true,

  availableForConsults: true,
  emergencyOnCall: false,
  autoConfirmRepeatClients: false,
  workingDays: 'Mon – Sat',
  startHour: '08:00',
  endHour: '17:00',
  defaultSlotMinutes: 60,
  followUpLeadDays: 1,

  baseLocation: '',
  serviceRadiusKm: 30,
  clinicConsultFee: 1500,
  onFarmVisitFee: 2500,
  emergencyCallFee: 4000,
  temperatureUnit: 'C',
  weightUnit: 'kg',
  updatedAt: '',
};

function settingsStorageKey(email: string): string {
  return `olerai_vet_settings_v1:${email.trim().toLowerCase() || 'default'}`;
}

const settingsListeners = new Set<() => void>();
const settingsCache = new Map<string, { raw: string | null; data: VetWorkspaceSettings }>();

function getServerSettingsSnapshot(): VetWorkspaceSettings {
  return DEFAULT_SETTINGS;
}

function subscribeVetSettings(callback: () => void): () => void {
  settingsListeners.add(callback);
  if (typeof window === 'undefined') {
    return () => {
      settingsListeners.delete(callback);
    };
  }
  const onStorage = () => callback();
  window.addEventListener('storage', onStorage);
  return () => {
    settingsListeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

function loadVetSettings(email: string): VetWorkspaceSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  const key = settingsStorageKey(email);
  try {
    const raw = window.localStorage.getItem(key);
    const cached = settingsCache.get(key);
    if (cached && cached.raw === raw) return cached.data;

    let data: VetWorkspaceSettings = DEFAULT_SETTINGS;
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VetWorkspaceSettings>;
      data = { ...DEFAULT_SETTINGS, ...parsed };
    }
    settingsCache.set(key, { raw, data });
    return data;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveVetSettings(email: string, next: VetWorkspaceSettings): void {
  if (typeof window === 'undefined') return;
  const key = settingsStorageKey(email);
  try {
    const withTimestamp = { ...next, updatedAt: new Date().toISOString() };
    const raw = JSON.stringify(withTimestamp);
    window.localStorage.setItem(key, raw);
    settingsCache.set(key, { raw, data: withTimestamp });
    settingsListeners.forEach((l) => l());
  } catch {
    // Ignore storage quota errors
  }
}

function SwitchToggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-[#1C3A4A] bg-[#042230] px-4 py-3 transition-colors hover:border-[#26536B]">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[#F0F7FA]">{label}</p>
        <p className="mt-0.5 text-xs text-[#7A95A3]">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
          checked
            ? 'border-[#22D3EE] bg-[#22D3EE]'
            : 'border-[#26536B] bg-[#062E40]'
        }`}
      >
        <span
          className={`inline-block size-4 rounded-full transition-transform ${
            checked
              ? 'translate-x-5 bg-[#031A26]'
              : 'translate-x-1 bg-[#93B3C3]'
          }`}
        />
      </button>
    </div>
  );
}

type VetSettingsSectionProps = {
  email: string;
  isPaidActive: boolean;
  onLogout: () => void;
  onNotify: (message: string) => void;
};

export default function VetSettingsSection({
  email,
  isPaidActive,
  onLogout,
  onNotify,
}: VetSettingsSectionProps) {
  const getSnapshot = useCallback(() => loadVetSettings(email), [email]);
  const settings = useSyncExternalStore(
    subscribeVetSettings,
    getSnapshot,
    getServerSettingsSnapshot,
  );

  const [editingPractice, setEditingPractice] = useState(false);
  const [practiceDraft, setPracticeDraft] = useState<VetWorkspaceSettings>(settings);
  const [confirmClearData, setConfirmClearData] = useState(false);

  const syncPaidDirectoryFromSettings = (next: VetWorkspaceSettings) => {
    if (!isPaidActive) return;
    const existing = loadPaidVeterinarians().find(
      (v) => v.vetEmail.toLowerCase() === email.trim().toLowerCase(),
    );
    upsertPaidVeterinarian({
      vetEmail: email,
      fullName: existing?.fullName || formatVetDisplayNameFromEmail(email),
      practiceName: existing?.practiceName || 'Olerai Veterinary Practice',
      professionalTitle: existing?.professionalTitle || 'Licensed Veterinary Officer',
      specialty: existing?.specialty || 'Dairy, Beef Cattle & Small Ruminants',
      county: next.baseLocation.trim() || existing?.county || 'Local County',
      serviceArea:
        next.serviceRadiusKm > 0
          ? `Within ${next.serviceRadiusKm} km${next.baseLocation ? ` of ${next.baseLocation}` : ''}`
          : existing?.serviceArea || 'On-farm & clinic visits',
      phone: existing?.phone || '+254 700 000 000',
      availabilityHours: `${next.workingDays} · ${next.startHour} – ${next.endHour}`,
      consultationFee: next.onFarmVisitFee,
      isPaidSubscriber: true,
      isVisible: next.availableForConsults,
    });
  };

  const handleToggle = <K extends keyof VetWorkspaceSettings>(
    key: K,
    value: VetWorkspaceSettings[K],
    toastMessage?: string,
  ) => {
    const next = { ...settings, [key]: value };
    saveVetSettings(email, next);
    if (key === 'availableForConsults') {
      syncPaidDirectoryFromSettings(next);
    }
    if (toastMessage) onNotify(toastMessage);
  };

  const handleOpenEditPractice = () => {
    setPracticeDraft(settings);
    setEditingPractice(true);
  };

  const handleSavePractice = (event: FormEvent) => {
    event.preventDefault();
    const cleaned: VetWorkspaceSettings = {
      ...settings,
      workingDays: practiceDraft.workingDays.trim() || 'Mon – Sat',
      startHour: practiceDraft.startHour || '08:00',
      endHour: practiceDraft.endHour || '17:00',
      defaultSlotMinutes: Math.max(15, Number(practiceDraft.defaultSlotMinutes) || 60),
      followUpLeadDays: Number.isFinite(Number(practiceDraft.followUpLeadDays))
        ? Math.max(0, Number(practiceDraft.followUpLeadDays))
        : 1,
      baseLocation: practiceDraft.baseLocation.trim(),
      serviceRadiusKm: Math.max(0, Number(practiceDraft.serviceRadiusKm) || 0),
      clinicConsultFee: Math.max(0, Number(practiceDraft.clinicConsultFee) || 0),
      onFarmVisitFee: Math.max(0, Number(practiceDraft.onFarmVisitFee) || 0),
      emergencyCallFee: Math.max(0, Number(practiceDraft.emergencyCallFee) || 0),
      temperatureUnit: practiceDraft.temperatureUnit,
      weightUnit: practiceDraft.weightUnit,
    };
    saveVetSettings(email, cleaned);
    syncPaidDirectoryFromSettings(cleaned);
    setEditingPractice(false);
    onNotify('Practice preferences, hours, and consultation fees saved.');
  };

  const handleResetDefaults = () => {
    saveVetSettings(email, DEFAULT_SETTINGS);
    syncPaidDirectoryFromSettings(DEFAULT_SETTINGS);
    setEditingPractice(false);
    onNotify('Settings restored to default preferences.');
  };

  const handleExportWorkspaceBackup = () => {
    if (typeof window === 'undefined') return;
    const normalized = email.trim().toLowerCase() || 'default';
    const safeReadJson = <T,>(key: string, fallback: T): T => {
      try {
        const raw = window.localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
      } catch {
        return fallback;
      }
    };
    const payload = {
      exportedAt: new Date().toISOString(),
      account: email,
      settings,
      patients: safeReadJson(`olerai_vet_patients_v4:${normalized}`, []),
      consults: safeReadJson(`olerai_vet_consults_v2:${normalized}`, []),
      surveillance: safeReadJson(`olerai_vet_surveillance_v1:${normalized}`, []),
      profile: safeReadJson(`olerai_vet_personal_profile_v1:${normalized}`, {}),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `olerai-vet-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('Workspace backup downloaded as JSON.');
  };

  const handleClearPracticeRecords = () => {
    if (typeof window === 'undefined') return;
    const normalized = email.trim().toLowerCase() || 'default';
    window.localStorage.removeItem(`olerai_vet_patients_v4:${normalized}`);
    window.localStorage.removeItem(`olerai_vet_consults_v2:${normalized}`);
    window.localStorage.removeItem(`olerai_vet_surveillance_v1:${normalized}`);
    window.dispatchEvent(new Event('storage'));
    setConfirmClearData(false);
    onNotify('Local patient, consultation, and surveillance records cleared.');
  };

  return (
    <>
      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 text-[10px] font-bold tracking-[0.18em] text-[#22D3EE]">
            ACCOUNT / SETTINGS
          </p>
          <h1 className="text-2xl font-bold leading-tight text-[#F0F7FA] sm:text-3xl">Settings</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#93B3C3]">
            Control farmer booking availability, clinical safety notifications, practice rates, and workspace preferences.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportWorkspaceBackup}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#26536B] bg-[#062E40] px-3 text-xs font-semibold text-[#B8CDD8] hover:border-[#22D3EE] hover:text-white"
          >
            <Download className="size-3.5" /> Backup JSON
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 text-xs font-semibold text-[#93B3C3] hover:border-[#22D3EE]/50 hover:text-white"
          >
            <RotateCcw className="size-3.5" /> Reset defaults
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
        {/* 1. Availability & Booking Controls */}
        <section className="min-w-0 space-y-3.5 rounded-xl border border-[#1C3A4A] bg-[#062E40] p-3.5 sm:p-5">
          <div className="flex items-center gap-2">
            <CalendarDays className="size-4 text-[#22D3EE]" />
            <h3 className="text-sm font-semibold text-[#F0F7FA]">
              Availability &amp; booking controls
            </h3>
          </div>

          <SwitchToggle
            label="Available for farmer consultations"
            description="Show your practice as available on Farmer Vet & advisory for bookings and calls."
            checked={settings.availableForConsults}
            onChange={(val) =>
              handleToggle(
                'availableForConsults',
                val,
                val
                  ? 'You are now visible as available to farmers.'
                  : 'Farmer booking visibility paused.',
              )
            }
          />
          <SwitchToggle
            label="Emergency after-hours on-call"
            description="Accept urgent calving, bloat, or acute illness requests outside standard hours."
            checked={settings.emergencyOnCall}
            onChange={(val) =>
              handleToggle(
                'emergencyOnCall',
                val,
                val ? 'Emergency on-call mode enabled.' : 'Emergency on-call mode turned off.',
              )
            }
          />
          <SwitchToggle
            label="Auto-confirm repeat farm clients"
            description="Automatically approve appointment slots booked by existing farm owners."
            checked={settings.autoConfirmRepeatClients}
            onChange={(val) =>
              handleToggle('autoConfirmRepeatClients', val, 'Repeat client booking preference updated.')
            }
          />
        </section>

        {/* 2. Notifications & Clinical Safety Alerts */}
        <section className="min-w-0 space-y-3.5 rounded-xl border border-[#1C3A4A] bg-[#062E40] p-3.5 sm:p-5">
          <div className="flex items-center gap-2">
            <Bell className="size-4 text-[#22D3EE]" />
            <h3 className="text-sm font-semibold text-[#F0F7FA]">
              Notifications &amp; clinical alerts
            </h3>
          </div>

          <SwitchToggle
            label="New consultation & booking requests"
            description="Alert immediately when a farmer submits an appointment request."
            checked={settings.notifyNewBookings}
            onChange={(val) => handleToggle('notifyNewBookings', val)}
          />
          <SwitchToggle
            label="Patient follow-up & vaccination reminders"
            description="Remind ahead of scheduled patient rechecks and booster due dates."
            checked={settings.notifyFollowUpDue}
            onChange={(val) => handleToggle('notifyFollowUpDue', val)}
          />
          <SwitchToggle
            label="Milk & meat withdrawal safety holds"
            description="Highlight active antimicrobial or antiparasitic withdrawal periods."
            checked={settings.notifyWithdrawalAlerts}
            onChange={(val) => handleToggle('notifyWithdrawalAlerts', val)}
          />
          <SwitchToggle
            label="Contagious biosecurity watch"
            description="Flag clustered notifiable conditions in Clinical intelligence."
            checked={settings.notifyBiosecurityWatch}
            onChange={(val) => handleToggle('notifyBiosecurityWatch', val)}
          />
          <SwitchToggle
            label="Weekly practice digest"
            description="Compile weekly patient, consultation, and revenue summary."
            checked={settings.notifyWeeklyDigest}
            onChange={(val) => handleToggle('notifyWeeklyDigest', val)}
          />
        </section>
      </div>

      {/* 3. Practice Preferences, Hours & Standard Rates */}
      <section className="mt-5 min-w-0 rounded-xl border border-[#1C3A4A] bg-[#062E40] p-3.5 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Sliders className="size-4 shrink-0 text-[#22D3EE]" />
            <h3 className="min-w-0 text-sm font-semibold text-[#F0F7FA]">
              Practice rates, schedule hours &amp; coverage preferences
            </h3>
          </div>

          {!editingPractice ? (
            <button
              type="button"
              onClick={handleOpenEditPractice}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#22D3EE] px-3.5 py-1.5 text-xs font-bold text-[#031A26] hover:bg-[#67E8F9]"
            >
              <Pencil className="size-3.5" /> Edit preferences
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setEditingPractice(false)}
              className="rounded-md border border-[#26536B] bg-[#042230] px-3 py-1.5 text-xs font-semibold text-[#B8CDD8] hover:text-white"
            >
              Cancel
            </button>
          )}
        </div>

        {editingPractice ? (
          <form onSubmit={handleSavePractice} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Base town / County hub
                </label>
                <input
                  type="text"
                  value={practiceDraft.baseLocation}
                  onChange={(e) =>
                    setPracticeDraft((p) => ({ ...p, baseLocation: e.target.value }))
                  }
                  placeholder="e.g. Bomet County"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Service radius (km)
                </label>
                <input
                  type="number"
                  min="0"
                  value={String(practiceDraft.serviceRadiusKm)}
                  onChange={(e) =>
                    setPracticeDraft((p) => ({
                      ...p,
                      serviceRadiusKm: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs font-mono text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Default slot duration
                </label>
                <select
                  value={String(practiceDraft.defaultSlotMinutes)}
                  onChange={(e) =>
                    setPracticeDraft((p) => ({
                      ...p,
                      defaultSlotMinutes: Number(e.target.value) || 60,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                >
                  <option value="30">30 minutes</option>
                  <option value="45">45 minutes</option>
                  <option value="60">60 minutes (1 hour)</option>
                  <option value="90">90 minutes</option>
                  <option value="120">120 minutes (2 hours)</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Working days
                </label>
                <input
                  type="text"
                  value={practiceDraft.workingDays}
                  onChange={(e) =>
                    setPracticeDraft((p) => ({ ...p, workingDays: e.target.value }))
                  }
                  placeholder="Mon – Sat"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Opening time
                </label>
                <input
                  type="time"
                  value={practiceDraft.startHour}
                  onChange={(e) =>
                    setPracticeDraft((p) => ({ ...p, startHour: e.target.value }))
                  }
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Closing time
                </label>
                <input
                  type="time"
                  value={practiceDraft.endHour}
                  onChange={(e) =>
                    setPracticeDraft((p) => ({ ...p, endHour: e.target.value }))
                  }
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Clinic consult fee (KSh)
                </label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={String(practiceDraft.clinicConsultFee)}
                  onChange={(e) =>
                    setPracticeDraft((p) => ({
                      ...p,
                      clinicConsultFee: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs font-mono text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  On-farm visit fee (KSh)
                </label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={String(practiceDraft.onFarmVisitFee)}
                  onChange={(e) =>
                    setPracticeDraft((p) => ({
                      ...p,
                      onFarmVisitFee: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs font-mono text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Emergency callout fee (KSh)
                </label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={String(practiceDraft.emergencyCallFee)}
                  onChange={(e) =>
                    setPracticeDraft((p) => ({
                      ...p,
                      emergencyCallFee: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs font-mono text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Follow-up reminder lead time
                </label>
                <select
                  value={String(practiceDraft.followUpLeadDays)}
                  onChange={(e) =>
                    setPracticeDraft((p) => ({
                      ...p,
                      followUpLeadDays: Number(e.target.value) || 0,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                >
                  <option value="0">On the due date</option>
                  <option value="1">1 day before</option>
                  <option value="2">2 days before</option>
                  <option value="3">3 days before</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Temperature unit
                </label>
                <select
                  value={practiceDraft.temperatureUnit}
                  onChange={(e) =>
                    setPracticeDraft((p) => ({
                      ...p,
                      temperatureUnit: e.target.value as 'C' | 'F',
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                >
                  <option value="C">Celsius (°C)</option>
                  <option value="F">Fahrenheit (°F)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Weight unit
                </label>
                <select
                  value={practiceDraft.weightUnit}
                  onChange={(e) =>
                    setPracticeDraft((p) => ({
                      ...p,
                      weightUnit: e.target.value as 'kg' | 'lb',
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                >
                  <option value="kg">Kilograms (kg)</option>
                  <option value="lb">Pounds (lb)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-[#1C3A4A] pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setEditingPractice(false)}
                className="min-h-10 rounded-md border border-[#26536B] px-4 text-xs font-semibold text-[#B8CDD8] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md bg-[#22D3EE] px-5 text-xs font-bold text-[#031A26] hover:bg-[#67E8F9]"
              >
                <Check className="size-4" /> Save preferences
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="min-w-0 rounded-lg border border-[#1C3A4A] bg-[#042230] p-3.5">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                <MapPin className="size-3.5 shrink-0 text-[#22D3EE]" /> Service radius &amp; hub
              </p>
              <p className="mt-1 break-words text-sm font-semibold text-[#F0F7FA]">
                {settings.serviceRadiusKm} km radius
                {settings.baseLocation ? ` · ${settings.baseLocation}` : ' · Hub not set'}
              </p>
            </div>

            <div className="min-w-0 rounded-lg border border-[#1C3A4A] bg-[#042230] p-3.5">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                <Clock className="size-3.5 shrink-0 text-[#22D3EE]" /> Consulting schedule
              </p>
              <p className="mt-1 break-words text-sm font-semibold text-[#F0F7FA]">
                {settings.workingDays} · {settings.startHour} – {settings.endHour}
              </p>
              <p className="mt-0.5 text-[11px] text-[#7A95A3]">
                {settings.defaultSlotMinutes} min default slot
              </p>
            </div>

            <div className="min-w-0 rounded-lg border border-[#1C3A4A] bg-[#042230] p-3.5">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                <Coins className="size-3.5 shrink-0 text-[#22D3EE]" /> Standard rates
              </p>
              <p className="mt-1 break-words font-mono text-xs font-bold text-[#67E8F9]">
                Farm: KSh {settings.onFarmVisitFee.toLocaleString('en-KE')} · Clinic: KSh{' '}
                {settings.clinicConsultFee.toLocaleString('en-KE')}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[#93B3C3]">
                Emergency: KSh {settings.emergencyCallFee.toLocaleString('en-KE')}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* 4. Account Security & Local Data Management */}
      <section className="mt-5 min-w-0 space-y-4 rounded-xl border border-[#1C3A4A] bg-[#062E40] p-3.5 sm:p-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4 shrink-0 text-[#22D3EE]" />
          <h3 className="text-sm font-semibold text-[#F0F7FA]">
            Account security &amp; workspace data
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-[#1C3A4A] bg-[#042230] p-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#F0F7FA]">Signed-in account</p>
              <p className="mt-0.5 truncate text-[11px] text-[#93B3C3]">{email}</p>
            </div>
            <Link
              href="/account/update-password"
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#26536B] bg-[#062E40] px-2.5 py-1.5 text-[11px] font-semibold text-[#67E8F9] hover:border-[#22D3EE] hover:text-white"
            >
              <KeyRound className="size-3.5" /> Password
            </Link>
          </div>

          <div className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-[#1C3A4A] bg-[#042230] p-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#F0F7FA]">Clear local records</p>
              <p className="mt-0.5 text-[11px] text-[#7A95A3]">
                Wipe patients, consults &amp; field logs
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmClearData((prev) => !prev)}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#1C3A4A] bg-[#062E40] px-2.5 py-1.5 text-[11px] font-semibold text-[#93B3C3] hover:border-[#FB7185]/40 hover:text-[#FDA4AF]"
            >
              <Trash2 className="size-3.5" /> Clear
            </button>
          </div>

          <div className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-[#FB7185]/25 bg-[#FB7185]/[0.05] p-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#FDA4AF]">Delete account</p>
              <p className="mt-0.5 text-[11px] text-[#93B3C3]">
                Permanently erase account &amp; data
              </p>
            </div>
            <Link
              href="/account-deletion"
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#FB7185]/40 bg-[#FB7185]/10 px-2.5 py-1.5 text-[11px] font-bold text-[#FDA4AF] hover:bg-[#FB7185]/20"
            >
              <Trash2 className="size-3.5" /> Delete
            </Link>
          </div>

          <div className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-[#1C3A4A] bg-[#042230] p-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#F0F7FA]">Workspace session</p>
              <p className="mt-0.5 text-[11px] text-[#7A95A3]">End current session</p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#FB7185]/35 bg-[#FB7185]/10 px-3 py-1.5 text-[11px] font-bold text-[#FDA4AF] hover:bg-[#FB7185]/20"
            >
              <LogOut className="size-3.5" /> Sign out
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#1C3A4A] pt-3 text-[11px] text-[#93B3C3]">
          <Link href="/privacy" className="underline decoration-[#26536B] underline-offset-4 hover:text-[#67E8F9]">
            Privacy Policy
          </Link>
          <Link href="/terms" className="underline decoration-[#26536B] underline-offset-4 hover:text-[#67E8F9]">
            Terms of Service
          </Link>
          <Link href="/account-deletion" className="underline decoration-[#FB7185]/40 underline-offset-4 text-[#FDA4AF] hover:text-white">
            Account &amp; Data Deletion
          </Link>
        </div>

        {confirmClearData && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-3.5 sm:p-4">
            <div className="min-w-0 flex-1 break-words text-xs text-[#FDA4AF]">
              <p className="break-all font-bold">Clear all local practice records for {email}?</p>
              <p className="mt-0.5 text-[#F0F7FA]/80">
                This permanently clears locally saved patients, consultations, and clinical intelligence logs. Export a JSON backup first if needed.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearData(false)}
                className="rounded-md border border-[#26536B] bg-[#042230] px-3 py-1.5 text-xs font-semibold text-[#B8CDD8] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClearPracticeRecords}
                className="rounded-md bg-[#FB7185] px-3 py-1.5 text-xs font-bold text-[#071018] hover:bg-[#FDA4AF]"
              >
                Yes, clear records
              </button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
