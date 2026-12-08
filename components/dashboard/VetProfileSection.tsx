'use client';

import {
  type ChangeEvent,
  type FormEvent,
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  Award,
  Camera,
  Check,
  Clock,
  Coins,
  FileText,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { syncProfileToSupabase } from '@/lib/vetSupabaseSync';
import {
  formatVetDisplayNameFromEmail,
  upsertPaidVeterinarian,
} from '@/lib/vetBookings';
import { isEmailDerivedName } from '@/lib/userDisplayName';

export type StoredVetPersonalProfile = {
  fullName: string;
  professionalTitle: string;
  regNo: string;
  practiceName: string;
  specialty: string;
  bio: string;
  phone: string;
  emergencyPhone: string;
  contactEmail: string;
  county: string;
  addressLandmark: string;
  serviceArea: string;
  availabilityHours: string;
  consultationFee: number;
  qualifications: string[];
  avatarDataUrl: string;
  isVisibleToFarmers: boolean;
  updatedAt: string;
};

function profileStorageKey(email: string): string {
  return `olerai_vet_personal_profile_v1:${email.trim().toLowerCase() || 'default'}`;
}

function buildEmptyProfile(email: string): StoredVetPersonalProfile {
  return {
    fullName: formatVetDisplayNameFromEmail(email),
    professionalTitle: 'Licensed Veterinary Officer',
    regNo: '',
    practiceName: '',
    specialty: '',
    bio: '',
    phone: '',
    emergencyPhone: '',
    contactEmail: email,
    county: '',
    addressLandmark: '',
    serviceArea: '',
    availabilityHours: '',
    consultationFee: 0,
    qualifications: [],
    avatarDataUrl: '',
    isVisibleToFarmers: true,
    updatedAt: '',
  };
}

const profileListeners = new Set<() => void>();
const profileCache = new Map<string, { raw: string | null; data: StoredVetPersonalProfile }>();
const serverFallbackCache = new Map<string, StoredVetPersonalProfile>();

function getServerProfileSnapshot(email: string): StoredVetPersonalProfile {
  const key = email.trim().toLowerCase() || 'default';
  const existing = serverFallbackCache.get(key);
  if (existing) return existing;
  const created = buildEmptyProfile(email);
  serverFallbackCache.set(key, created);
  return created;
}

function subscribeVetProfile(callback: () => void): () => void {
  profileListeners.add(callback);
  if (typeof window === 'undefined') {
    return () => {
      profileListeners.delete(callback);
    };
  }
  const onStorage = () => callback();
  window.addEventListener('storage', onStorage);
  return () => {
    profileListeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

function loadVetPersonalProfile(email: string): StoredVetPersonalProfile {
  if (typeof window === 'undefined') return getServerProfileSnapshot(email);
  const key = profileStorageKey(email);
  try {
    const raw = window.localStorage.getItem(key);
    const cached = profileCache.get(key);
    if (cached && cached.raw === raw) return cached.data;

    const base = buildEmptyProfile(email);
    let data: StoredVetPersonalProfile = base;
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredVetPersonalProfile>;
      data = {
        ...base,
        ...parsed,
        qualifications: Array.isArray(parsed.qualifications)
          ? parsed.qualifications.filter((q): q is string => typeof q === 'string')
          : [],
        consultationFee:
          typeof parsed.consultationFee === 'number' && Number.isFinite(parsed.consultationFee)
            ? parsed.consultationFee
            : 0,
      };
    }
    profileCache.set(key, { raw, data });
    return data;
  } catch {
    return getServerProfileSnapshot(email);
  }
}

function saveVetPersonalProfile(email: string, profile: StoredVetPersonalProfile): void {
  if (typeof window === 'undefined') return;
  const key = profileStorageKey(email);
  try {
    const raw = JSON.stringify(profile);
    window.localStorage.setItem(key, raw);
    profileCache.set(key, { raw, data: profile });
    profileListeners.forEach((l) => l());
  } catch {
    // Ignore storage quota errors
  }
}

function clearVetPersonalProfile(email: string): StoredVetPersonalProfile {
  const cleared: StoredVetPersonalProfile = {
    fullName: '',
    professionalTitle: '',
    regNo: '',
    practiceName: '',
    specialty: '',
    bio: '',
    phone: '',
    emergencyPhone: '',
    contactEmail: email,
    county: '',
    addressLandmark: '',
    serviceArea: '',
    availabilityHours: '',
    consultationFee: 0,
    qualifications: [],
    avatarDataUrl: '',
    isVisibleToFarmers: false,
    updatedAt: new Date().toISOString(),
  };
  saveVetPersonalProfile(email, cleared);
  return cleared;
}

function compressAvatarImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 320;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result ?? '');
    };
    reader.readAsDataURL(file);
  });
}

type VetProfileSectionProps = {
  email: string;
  initialFullName?: string;
  isPaidActive: boolean;
  completedConsultsCount: number;
  patientsCount: number;
  onNotify: (message: string) => void;
};

export default function VetProfileSection({
  email,
  initialFullName,
  isPaidActive,
  completedConsultsCount,
  patientsCount,
  onNotify,
}: VetProfileSectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const getSnapshot = useCallback(() => loadVetPersonalProfile(email), [email]);
  const getServerSnap = useCallback(() => getServerProfileSnapshot(email), [email]);
  const rawProfile = useSyncExternalStore(subscribeVetProfile, getSnapshot, getServerSnap);
  const cleanInitialFullName =
    initialFullName && !isEmailDerivedName(initialFullName, email) ? initialFullName.trim() : '';
  const profile =
    cleanInitialFullName && isEmailDerivedName(rawProfile.fullName, email)
      ? { ...rawProfile, fullName: cleanInitialFullName }
      : rawProfile;

  const [isEditing, setIsEditing] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);

  // Draft state populated when entering Edit mode
  const [draft, setDraft] = useState<StoredVetPersonalProfile>(profile);
  const [newQualification, setNewQualification] = useState('');

  const syncDirectory = (nextProfile: StoredVetPersonalProfile) => {
    if (!isPaidActive) return;
    upsertPaidVeterinarian({
      vetEmail: email,
      fullName: nextProfile.fullName.trim() || cleanInitialFullName || formatVetDisplayNameFromEmail(email),
      practiceName: nextProfile.practiceName.trim() || 'Veterinary Practice',
      professionalTitle: nextProfile.professionalTitle.trim() || 'Veterinary Officer',
      specialty: nextProfile.specialty.trim() || 'General Livestock Care',
      county: nextProfile.county.trim() || 'Local County',
      serviceArea: nextProfile.serviceArea.trim() || 'On-farm & clinic consultations',
      phone: nextProfile.phone.trim(),
      availabilityHours: nextProfile.availabilityHours.trim() || 'By appointment',
      consultationFee: nextProfile.consultationFee,
      isPaidSubscriber: true,
      isVisible: nextProfile.isVisibleToFarmers,
    });
  };

  const startEditing = () => {
    setDraft(profile);
    setConfirmClearAll(false);
    setIsEditing(true);
  };

  const handlePhotoSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }

    setPhotoUploading(true);
    try {
      const dataUrl = await compressAvatarImage(file);
      if (isEditing) {
        setDraft((prev) => ({ ...prev, avatarDataUrl: dataUrl }));
      } else {
        const next: StoredVetPersonalProfile = {
          ...profile,
          avatarDataUrl: dataUrl,
          updatedAt: new Date().toISOString(),
        };
        saveVetPersonalProfile(email, next);
      }
      onNotify('Profile picture updated.');
    } catch {
      onNotify('Could not process selected photo. Try another image.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleDeletePhoto = () => {
    if (isEditing) {
      setDraft((prev) => ({ ...prev, avatarDataUrl: '' }));
    } else {
      const next: StoredVetPersonalProfile = {
        ...profile,
        avatarDataUrl: '',
        updatedAt: new Date().toISOString(),
      };
      saveVetPersonalProfile(email, next);
    }
    onNotify('Profile picture removed.');
  };

  const handleDeleteSingleDetail = (field: keyof StoredVetPersonalProfile, label: string) => {
    const next: StoredVetPersonalProfile = {
      ...profile,
      [field]:
        field === 'consultationFee'
          ? 0
          : field === 'qualifications'
          ? []
          : '',
      updatedAt: new Date().toISOString(),
    };
    saveVetPersonalProfile(email, next);
    syncDirectory(next);
    onNotify(`${label} removed from your profile.`);
  };

  const handleAddQualification = () => {
    const clean = newQualification.trim();
    if (!clean) return;
    if (!draft.qualifications.includes(clean)) {
      setDraft((prev) => ({
        ...prev,
        qualifications: [...prev.qualifications, clean],
      }));
    }
    setNewQualification('');
  };

  const handleRemoveQualificationDraft = (q: string) => {
    setDraft((prev) => ({
      ...prev,
      qualifications: prev.qualifications.filter((item) => item !== q),
    }));
  };

  const handleSaveSubmit = (event: FormEvent) => {
    event.preventDefault();
    const updated: StoredVetPersonalProfile = {
      ...draft,
      fullName: draft.fullName.trim(),
      professionalTitle: draft.professionalTitle.trim(),
      regNo: draft.regNo.trim(),
      practiceName: draft.practiceName.trim(),
      specialty: draft.specialty.trim(),
      bio: draft.bio.trim(),
      phone: draft.phone.trim(),
      emergencyPhone: draft.emergencyPhone.trim(),
      contactEmail: draft.contactEmail.trim() || email,
      county: draft.county.trim(),
      addressLandmark: draft.addressLandmark.trim(),
      serviceArea: draft.serviceArea.trim(),
      availabilityHours: draft.availabilityHours.trim(),
      consultationFee: Math.max(0, Number(draft.consultationFee) || 0),
      updatedAt: new Date().toISOString(),
    };
    saveVetPersonalProfile(email, updated);
    syncDirectory(updated);
    void syncProfileToSupabase(updated.fullName);
    setIsEditing(false);
    onNotify('Veterinarian profile saved.');
  };

  const handleConfirmClearAll = () => {
    const cleared = clearVetPersonalProfile(email);
    syncDirectory(cleared);
    setDraft(cleared);
    setConfirmClearAll(false);
    setIsEditing(false);
    onNotify('All personal profile details and photo cleared.');
  };

  const activeData = isEditing ? draft : profile;
  const displayName = activeData.fullName || 'Unnamed Veterinarian';
  const initials =
    displayName
      .replace(/^Dr\.?\s+/i, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || 'VT';

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoSelect}
        className="hidden"
      />

      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 text-[10px] font-bold tracking-[0.18em] text-[#22D3EE]">
            ACCOUNT / PROFILE
          </p>
          <h1 className="text-2xl font-bold leading-tight text-[#F0F7FA] sm:text-3xl">My profile</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#93B3C3]">
            Manage your profile photo, personal credentials, practice contact lines, and farmer-facing details.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isEditing ? (
            <>
              <button
                type="button"
                onClick={() => setConfirmClearAll((prev) => !prev)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 text-xs font-semibold text-[#93B3C3] hover:border-[#FB7185]/40 hover:text-[#FDA4AF]"
              >
                <Trash2 className="size-3.5" /> Clear details
              </button>
              <button
                type="button"
                onClick={startEditing}
                className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#22D3EE] px-4 py-2 text-xs font-bold text-[#031A26] shadow-[0_4px_12px_rgba(34,211,238,0.2)] hover:bg-[#67E8F9]"
              >
                <Pencil className="size-3.5" /> Edit profile
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#26536B] bg-[#062E40] px-3 text-xs font-semibold text-[#B8CDD8] hover:text-white"
            >
              <X className="size-4" /> Cancel editing
            </button>
          )}
        </div>
      </div>

      {/* Clear All Confirmation Banner */}
      {confirmClearAll && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-4">
          <div className="text-xs text-[#FDA4AF]">
            <p className="font-bold">Delete all personal profile details and photo?</p>
            <p className="mt-0.5 text-[#F0F7FA]/80">
              This removes your saved name, photo, phone numbers, bio, license, and address from your profile.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmClearAll(false)}
              className="rounded-md border border-[#26536B] bg-[#042230] px-3 py-1.5 text-xs font-semibold text-[#B8CDD8] hover:text-white"
            >
              Keep profile
            </button>
            <button
              type="button"
              onClick={handleConfirmClearAll}
              className="rounded-md bg-[#FB7185] px-3 py-1.5 text-xs font-bold text-[#071018] hover:bg-[#FDA4AF]"
            >
              Yes, delete details
            </button>
          </div>
        </div>
      )}

      {/* Hero Profile Card with Avatar Upload / Delete */}
      <div className="rounded-xl border border-[#1C3A4A] bg-[#062E40] p-3.5 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="relative self-start">
              <div className="flex size-24 items-center justify-center overflow-hidden rounded-full border-2 border-[#22D3EE]/50 bg-gradient-to-br from-[#22D3EE] to-[#0891B2] text-2xl font-black text-[#031A26] shadow-lg shadow-[#22D3EE]/15 sm:size-28 sm:text-3xl">
                {activeData.avatarDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeData.avatarDataUrl}
                    alt={displayName}
                    className="size-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={photoUploading}
                title="Change profile photo"
                className="absolute -bottom-1 -right-1 flex size-9 items-center justify-center rounded-full border-2 border-[#062E40] bg-[#22D3EE] text-[#031A26] shadow-md transition-transform hover:scale-105 hover:bg-[#67E8F9]"
              >
                <Camera className="size-4" />
              </button>
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-bold text-[#F0F7FA] sm:text-2xl">
                  {activeData.fullName || 'Add your name'}
                </h3>
                {activeData.regNo.trim() ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#67E8F9]">
                    <ShieldCheck className="size-3" /> KVB reg. listed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#FBBF24]/35 bg-[#FBBF24]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FCD34D]">
                    Pending KVB reg.
                  </span>
                )}
              </div>
              <p className="text-sm text-[#B8CDD8]">
                {activeData.professionalTitle || 'No professional title set'}
                {activeData.practiceName ? ` · ${activeData.practiceName}` : ''}
              </p>
              <p className="text-xs text-[#7A95A3]">
                {activeData.regNo ? `License / Reg No: ${activeData.regNo}` : 'No KVB license number added yet'}
              </p>

              {/* Photo Action Pills */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={photoUploading}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#26536B] bg-[#042230] px-2.5 py-1 text-[11px] font-semibold text-[#67E8F9] hover:border-[#22D3EE] hover:text-white"
                >
                  <Camera className="size-3.5" />
                  {photoUploading
                    ? 'Uploading…'
                    : activeData.avatarDataUrl
                    ? 'Change photo'
                    : 'Upload photo'}
                </button>
                {activeData.avatarDataUrl && (
                  <button
                    type="button"
                    onClick={handleDeletePhoto}
                    className="inline-flex items-center gap-1 rounded-md border border-[#1C3A4A] bg-[#042230] px-2.5 py-1 text-[11px] font-semibold text-[#93B3C3] hover:border-[#FB7185]/40 hover:text-[#FDA4AF]"
                  >
                    <Trash2 className="size-3" /> Remove photo
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 rounded-xl border border-[#1C3A4A] bg-[#042230] px-4 py-3 sm:text-right">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                Patients
              </p>
              <p className="mt-0.5 font-mono text-lg font-bold text-[#F0F7FA]">{patientsCount}</p>
            </div>
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                Completed consults
              </p>
              <p className="mt-0.5 font-mono text-lg font-bold text-[#67E8F9]">
                {completedConsultsCount}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* EDIT MODE FORM */}
      {isEditing ? (
        <form onSubmit={handleSaveSubmit} className="mt-5 space-y-5">
          {/* Personal & Credentials */}
          <section className="rounded-xl border border-[#1C3A4A] bg-[#062E40] p-5 space-y-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
              01 · Personal &amp; Professional Identity
            </p>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    Full name
                  </label>
                  {draft.fullName && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, fullName: '' }))}
                      className="text-[10px] text-[#7A95A3] hover:text-[#FDA4AF]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={draft.fullName}
                  onChange={(e) => setDraft((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder="e.g. Dr. Samuel Otieno"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    Professional title
                  </label>
                  {draft.professionalTitle && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, professionalTitle: '' }))}
                      className="text-[10px] text-[#7A95A3] hover:text-[#FDA4AF]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={draft.professionalTitle}
                  onChange={(e) => setDraft((p) => ({ ...p, professionalTitle: e.target.value }))}
                  placeholder="e.g. Licensed Veterinary Surgeon"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    KVB License / Reg number
                  </label>
                  {draft.regNo && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, regNo: '' }))}
                      className="text-[10px] text-[#7A95A3] hover:text-[#FDA4AF]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={draft.regNo}
                  onChange={(e) => setDraft((p) => ({ ...p, regNo: e.target.value }))}
                  placeholder="e.g. KVB/2019/04521"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm font-mono text-white outline-none focus:border-[#22D3EE]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    Practice / Clinic name
                  </label>
                  {draft.practiceName && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, practiceName: '' }))}
                      className="text-[10px] text-[#7A95A3] hover:text-[#FDA4AF]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={draft.practiceName}
                  onChange={(e) => setDraft((p) => ({ ...p, practiceName: e.target.value }))}
                  placeholder="e.g. Rift Valley Vet Clinic"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Clinical specialty
                </label>
                {draft.specialty && (
                  <button
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, specialty: '' }))}
                    className="text-[10px] text-[#7A95A3] hover:text-[#FDA4AF]"
                  >
                    Clear
                  </button>
                )}
              </div>
              <input
                type="text"
                value={draft.specialty}
                onChange={(e) => setDraft((p) => ({ ...p, specialty: e.target.value }))}
                placeholder="e.g. Dairy Cattle, Herd Fertility, Small Ruminants & Poultry"
                className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Professional bio / About you
                </label>
                {draft.bio && (
                  <button
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, bio: '' }))}
                    className="text-[10px] text-[#7A95A3] hover:text-[#FDA4AF]"
                  >
                    Clear
                  </button>
                )}
              </div>
              <textarea
                rows={3}
                value={draft.bio}
                onChange={(e) => setDraft((p) => ({ ...p, bio: e.target.value }))}
                placeholder="Share your clinical experience, areas of focus, and how you support local livestock farmers…"
                className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
              />
            </div>

            {/* Qualifications List */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                Degrees, certifications &amp; memberships
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  type="text"
                  value={newQualification}
                  onChange={(e) => setNewQualification(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddQualification();
                    }
                  }}
                  placeholder="e.g. BVM (University of Nairobi), KVA Member"
                  className="min-w-0 flex-1 rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                />
                <button
                  type="button"
                  onClick={handleAddQualification}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#26536B] bg-[#042230] px-3 py-2 text-xs font-semibold text-[#67E8F9] hover:border-[#22D3EE]"
                >
                  <Plus className="size-3.5" /> Add
                </button>
              </div>
              {draft.qualifications.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {draft.qualifications.map((q) => (
                    <span
                      key={q}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#1C3A4A] bg-[#042230] px-2.5 py-1 text-xs text-[#B8CDD8]"
                    >
                      {q}
                      <button
                        type="button"
                        onClick={() => handleRemoveQualificationDraft(q)}
                        aria-label={`Remove ${q}`}
                        className="text-[#7A95A3] hover:text-[#FDA4AF]"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Contact, Location & Rates */}
          <section className="rounded-xl border border-[#1C3A4A] bg-[#062E40] p-5 space-y-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
              02 · Contact Lines, Location &amp; Practice Rates
            </p>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    Primary phone (farmer calls)
                  </label>
                  {draft.phone && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, phone: '' }))}
                      className="text-[10px] text-[#7A95A3] hover:text-[#FDA4AF]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="tel"
                  value={draft.phone}
                  onChange={(e) => setDraft((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+254 7XX XXX XXX"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    Emergency / Secondary phone
                  </label>
                  {draft.emergencyPhone && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, emergencyPhone: '' }))}
                      className="text-[10px] text-[#7A95A3] hover:text-[#FDA4AF]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="tel"
                  value={draft.emergencyPhone}
                  onChange={(e) => setDraft((p) => ({ ...p, emergencyPhone: e.target.value }))}
                  placeholder="Optional backup line"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Professional email
                </label>
                <input
                  type="email"
                  value={draft.contactEmail}
                  onChange={(e) => setDraft((p) => ({ ...p, contactEmail: e.target.value }))}
                  placeholder={email}
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    County
                  </label>
                  {draft.county && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, county: '' }))}
                      className="text-[10px] text-[#7A95A3] hover:text-[#FDA4AF]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={draft.county}
                  onChange={(e) => setDraft((p) => ({ ...p, county: e.target.value }))}
                  placeholder="e.g. Bomet County"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    Clinic / Town landmark
                  </label>
                  {draft.addressLandmark && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, addressLandmark: '' }))}
                      className="text-[10px] text-[#7A95A3] hover:text-[#FDA4AF]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={draft.addressLandmark}
                  onChange={(e) => setDraft((p) => ({ ...p, addressLandmark: e.target.value }))}
                  placeholder="e.g. Bomet town, near A104"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    Service coverage area
                  </label>
                  {draft.serviceArea && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, serviceArea: '' }))}
                      className="text-[10px] text-[#7A95A3] hover:text-[#FDA4AF]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={draft.serviceArea}
                  onChange={(e) => setDraft((p) => ({ ...p, serviceArea: e.target.value }))}
                  placeholder="e.g. Within 40 km radius"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    Consulting hours
                  </label>
                  {draft.availabilityHours && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, availabilityHours: '' }))}
                      className="text-[10px] text-[#7A95A3] hover:text-[#FDA4AF]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={draft.availabilityHours}
                  onChange={(e) => setDraft((p) => ({ ...p, availabilityHours: e.target.value }))}
                  placeholder="e.g. Mon–Sat · 08:00 – 17:00"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Standard consultation fee (KSh)
                </label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={String(draft.consultationFee)}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      consultationFee: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm font-mono text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#1C3A4A] bg-[#042230] px-3.5 py-2.5 text-xs text-[#B8CDD8]">
              <input
                type="checkbox"
                checked={draft.isVisibleToFarmers}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, isVisibleToFarmers: e.target.checked }))
                }
                className="size-4 accent-[#22D3EE]"
              />
              <span>
                Display my contact &amp; practice profile to farmers on <strong>Vet &amp; advisory</strong>
              </span>
            </label>

            <div className="flex flex-col-reverse gap-2 border-t border-[#1C3A4A] pt-4 sm:flex-row sm:items-center sm:justify-end">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="min-h-10 rounded-md border border-[#26536B] px-4 text-xs font-semibold text-[#B8CDD8] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md bg-[#22D3EE] px-5 text-xs font-bold text-[#031A26] hover:bg-[#67E8F9]"
              >
                <Check className="size-4" /> Save profile changes
              </button>
            </div>
          </section>
        </form>
      ) : (
        /* READ VIEW WITH INDIVIDUAL FIELD DELETE / EDIT CONTROLS */
        <div className="mt-5 grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
          {/* Personal & Clinical Summary */}
          <section className="min-w-0 space-y-4 rounded-xl border border-[#1C3A4A] bg-[#062E40] p-3.5 sm:p-5">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
                Personal &amp; clinical details
              </p>
              <button
                type="button"
                onClick={startEditing}
                className="text-xs font-semibold text-[#22D3EE] hover:text-white"
              >
                Edit
              </button>
            </div>

            <div className="space-y-2.5">
              {[
                { key: 'fullName' as const, label: 'Full name', value: profile.fullName, icon: UserRound },
                { key: 'professionalTitle' as const, label: 'Professional title', value: profile.professionalTitle, icon: Stethoscope },
                { key: 'regNo' as const, label: 'KVB License / Reg No.', value: profile.regNo, icon: ShieldCheck },
                { key: 'practiceName' as const, label: 'Practice / Clinic', value: profile.practiceName, icon: Award },
                { key: 'specialty' as const, label: 'Clinical specialty', value: profile.specialty, icon: Stethoscope },
                { key: 'bio' as const, label: 'Professional bio', value: profile.bio, icon: FileText },
              ].map((row) => (
                <div
                  key={row.key}
                  className="flex items-start justify-between gap-3 rounded-lg border border-[#1C3A4A] bg-[#042230] px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <row.icon className="mt-0.5 size-4 shrink-0 text-[#22D3EE]" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                        {row.label}
                      </p>
                      <p className="mt-0.5 break-words text-sm text-[#F0F7FA]">
                        {row.value || <span className="italic text-[#7A95A3]">Not added</span>}
                      </p>
                    </div>
                  </div>
                  {row.value && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSingleDetail(row.key, row.label)}
                      title={`Delete ${row.label}`}
                      className="shrink-0 rounded p-1 text-[#7A95A3] hover:bg-white/5 hover:text-[#FDA4AF]"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              ))}

              {profile.qualifications.length > 0 && (
                <div className="rounded-lg border border-[#1C3A4A] bg-[#042230] px-3.5 py-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Qualifications &amp; memberships
                    </p>
                    <button
                      type="button"
                      onClick={() => handleDeleteSingleDetail('qualifications', 'Qualifications')}
                      className="text-[10px] text-[#7A95A3] hover:text-[#FDA4AF]"
                    >
                      Clear all
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {profile.qualifications.map((q) => (
                      <span
                        key={q}
                        className="rounded-md border border-[#1C3A4A] bg-[#062E40] px-2.5 py-1 text-xs text-[#B8CDD8]"
                      >
                        {q}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Contact & Practice Availability */}
          <section className="rounded-xl border border-[#1C3A4A] bg-[#062E40] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
                Contact, location &amp; rates
              </p>
              <button
                type="button"
                onClick={startEditing}
                className="text-xs font-semibold text-[#22D3EE] hover:text-white"
              >
                Edit
              </button>
            </div>

            <div className="space-y-2.5">
              {[
                { key: 'phone' as const, label: 'Practice phone line', value: profile.phone, icon: Phone },
                { key: 'emergencyPhone' as const, label: 'Emergency / Backup line', value: profile.emergencyPhone, icon: Phone },
                { key: 'contactEmail' as const, label: 'Professional email', value: profile.contactEmail, icon: Mail },
                { key: 'county' as const, label: 'County', value: profile.county, icon: MapPin },
                { key: 'addressLandmark' as const, label: 'Practice location', value: profile.addressLandmark, icon: MapPin },
                { key: 'serviceArea' as const, label: 'Service coverage', value: profile.serviceArea, icon: MapPin },
                { key: 'availabilityHours' as const, label: 'Consulting hours', value: profile.availabilityHours, icon: Clock },
              ].map((row) => (
                <div
                  key={row.key}
                  className="flex items-start justify-between gap-3 rounded-lg border border-[#1C3A4A] bg-[#042230] px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <row.icon className="mt-0.5 size-4 shrink-0 text-[#22D3EE]" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                        {row.label}
                      </p>
                      <p className="mt-0.5 break-words text-sm text-[#F0F7FA]">
                        {row.value || <span className="italic text-[#7A95A3]">Not added</span>}
                      </p>
                    </div>
                  </div>
                  {row.value && row.key !== 'contactEmail' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSingleDetail(row.key, row.label)}
                      title={`Delete ${row.label}`}
                      className="shrink-0 rounded p-1 text-[#7A95A3] hover:bg-white/5 hover:text-[#FDA4AF]"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              ))}

              <div className="flex items-center justify-between gap-3 rounded-lg border border-[#1C3A4A] bg-[#042230] px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <Coins className="size-4 shrink-0 text-[#22D3EE]" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Standard consultation fee
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-[#67E8F9]">
                      {profile.consultationFee > 0
                        ? `KSh ${profile.consultationFee.toLocaleString('en-KE')}`
                        : 'Not set (KSh 0)'}
                    </p>
                  </div>
                </div>
                {profile.consultationFee > 0 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteSingleDetail('consultationFee', 'Consultation fee')}
                    title="Reset consultation fee"
                    className="shrink-0 rounded p-1 text-[#7A95A3] hover:bg-white/5 hover:text-[#FDA4AF]"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
