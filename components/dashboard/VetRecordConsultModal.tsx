'use client';

import { type FormEvent, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Coins,
  FileText,
  MapPin,
  Stethoscope,
  UserRound,
  X,
} from 'lucide-react';
import {
  PATIENT_STATUS_META,
  PATIENT_STATUS_ORDER,
  type PatientStatus,
  type VetPatient,
  getLocalIsoDate,
  getOffsetIsoDate,
} from '@/lib/vetPatients';

export type ConsultStatus = 'upcoming' | 'completed' | 'missed';

export type VetConsult = {
  id: string;
  patientId?: string;
  patient: string;
  owner: string;
  location?: string;
  date: string;
  time: string;
  type: string;
  status: ConsultStatus;
  fee: number;
  diagnosis?: string;
  treatment?: string;
  followUpDate?: string;
  notes?: string;
};

export type VetConsultDraft = Omit<VetConsult, 'id'> & {
  updatePatientStatus?: PatientStatus;
};

type VetRecordConsultModalProps = {
  patients: VetPatient[];
  initialPatientId?: string;
  consultToEdit?: VetConsult | null;
  onClose: () => void;
  onSave: (draft: VetConsultDraft, existingConsultId?: string) => void;
};

const VISIT_TYPES = [
  'On-farm visit',
  'Clinic consult',
  'Emergency call',
  'Follow-up',
  'Vaccination / Deworming',
  'Reproductive / AI check',
] as const;

const CONSULT_STATUS_OPTIONS: {
  value: ConsultStatus;
  label: string;
  hint: string;
  badgeClass: string;
  selectedClass: string;
}[] = [
  {
    value: 'completed',
    label: 'Completed',
    hint: 'Visit finished; log findings & fee',
    badgeClass: 'border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]',
    selectedClass: 'border-[#34D399] bg-[#34D399]/15 text-[#6EE7B7] ring-1 ring-[#34D399]/30',
  },
  {
    value: 'upcoming',
    label: 'Upcoming',
    hint: 'Scheduled visit or planned follow-up',
    badgeClass: 'border-[#22D3EE]/35 bg-[#22D3EE]/10 text-[#67E8F9]',
    selectedClass: 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#67E8F9] ring-1 ring-[#22D3EE]/30',
  },
  {
    value: 'missed',
    label: 'Missed',
    hint: 'Appointment missed; needs rescheduling',
    badgeClass: 'border-[#FB7185]/35 bg-[#FB7185]/10 text-[#FDA4AF]',
    selectedClass: 'border-[#FB7185] bg-[#FB7185]/15 text-[#FDA4AF] ring-1 ring-[#FB7185]/30',
  },
];

const FOLLOW_UP_PRESETS = [
  { label: '+3 days', days: 3 },
  { label: '+7 days', days: 7 },
  { label: '+14 days', days: 14 },
  { label: '+30 days', days: 30 },
];

export default function VetRecordConsultModal({
  patients,
  initialPatientId,
  consultToEdit,
  onClose,
  onSave,
}: VetRecordConsultModalProps) {
  const today = getLocalIsoDate();

  const resolvedInitialPatient =
    (consultToEdit?.patientId
      ? patients.find((p) => p.id === consultToEdit.patientId)
      : undefined) ??
    (initialPatientId ? patients.find((p) => p.id === initialPatientId) : undefined) ??
    (consultToEdit
      ? patients.find((p) => p.name.toLowerCase() === consultToEdit.patient.toLowerCase())
      : undefined);

  const [useRegisteredPatient, setUseRegisteredPatient] = useState<boolean>(
    Boolean(resolvedInitialPatient || (!consultToEdit && patients.length > 0)),
  );
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    resolvedInitialPatient?.id ?? patients[0]?.id ?? '',
  );
  const [customPatientName, setCustomPatientName] = useState<string>(
    consultToEdit?.patient ?? '',
  );
  const [customOwnerName, setCustomOwnerName] = useState<string>(
    consultToEdit?.owner ?? '',
  );
  const [customLocation, setCustomLocation] = useState<string>(
    consultToEdit?.location ?? '',
  );

  const [status, setStatus] = useState<ConsultStatus>(
    consultToEdit?.status ?? 'completed',
  );
  const [visitType, setVisitType] = useState<string>(
    consultToEdit?.type ?? 'On-farm visit',
  );
  const [date, setDate] = useState<string>(consultToEdit?.date ?? today);
  const [time, setTime] = useState<string>(consultToEdit?.time ?? '09:30');
  const [fee, setFee] = useState<string>(
    consultToEdit ? String(consultToEdit.fee) : '2500',
  );
  const [diagnosis, setDiagnosis] = useState<string>(
    consultToEdit?.diagnosis ?? '',
  );
  const [treatment, setTreatment] = useState<string>(
    consultToEdit?.treatment ?? '',
  );
  const [followUpDate, setFollowUpDate] = useState<string>(
    consultToEdit?.followUpDate ?? '',
  );
  const [notes, setNotes] = useState<string>(consultToEdit?.notes ?? '');
  const [updatePatientStatus, setUpdatePatientStatus] = useState<PatientStatus | ''>(
    '',
  );
  const [error, setError] = useState<string>('');

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const activePatient = useRegisteredPatient
    ? patients.find((p) => p.id === selectedPatientId)
    : undefined;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError('');

    const patientName = useRegisteredPatient
      ? activePatient?.name ?? ''
      : customPatientName.trim();
    const ownerName = useRegisteredPatient
      ? activePatient?.owner ?? ''
      : customOwnerName.trim();
    const location = useRegisteredPatient
      ? activePatient?.location ?? ''
      : customLocation.trim();

    if (!patientName) {
      setError('Please select a patient or enter an animal name.');
      return;
    }
    if (!ownerName) {
      setError('Please enter the farmer / owner name.');
      return;
    }
    if (!date) {
      setError('Please choose a consultation date.');
      return;
    }

    const parsedFee = Number(fee);
    const normalizedFee = Number.isFinite(parsedFee) && parsedFee >= 0 ? parsedFee : 0;

    onSave(
      {
        patientId: activePatient?.id,
        patient: patientName,
        owner: ownerName,
        location: location || 'Practice',
        date,
        time: time || '09:00',
        type: visitType,
        status,
        fee: normalizedFee,
        diagnosis: diagnosis.trim(),
        treatment: treatment.trim(),
        followUpDate: followUpDate.trim(),
        notes: notes.trim(),
        updatePatientStatus:
          activePatient && updatePatientStatus ? updatePatientStatus : undefined,
      },
      consultToEdit?.id,
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-consult-title"
    >
      <div className="absolute inset-0 flex items-center justify-center p-3 sm:p-5">
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#1C3A4A] bg-[#042230] shadow-2xl"
        >
          {/* Sticky Header */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#1C3A4A] bg-[#062E40]/60 px-4 py-3.5 sm:px-5 sm:py-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#22D3EE]/40 bg-[#22D3EE]/15 text-[#22D3EE]">
                <Stethoscope className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 id="record-consult-title" className="text-sm font-bold text-[#F0F7FA] sm:text-base">
                  {consultToEdit ? 'Update consultation record' : 'Record consultation'}
                </h3>
                <p className="text-[11px] text-[#93B3C3]">
                  Log clinical findings, categorize schedule status, and schedule follow-up care.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="shrink-0 rounded-md p-1.5 text-[#93B3C3] hover:bg-white/5 hover:text-white"
            >
              <X className="size-5" />
            </button>
          </div>

          {/* Scrollable Form */}
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-[#FB7185]/40 bg-[#FB7185]/10 px-3 py-2.5 text-xs font-medium text-[#FDA4AF]">
                <AlertTriangle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* 1. Schedule Category */}
            <div>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
                01 · Schedule & Follow-Up Category
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {CONSULT_STATUS_OPTIONS.map((opt) => {
                  const selected = status === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setStatus(opt.value)}
                      className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                        selected
                          ? opt.selectedClass
                          : 'border-[#1C3A4A] bg-[#062E40] text-[#93B3C3] hover:border-[#26536B] hover:text-white'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-xs font-bold">{opt.label}</span>
                        {opt.value === 'completed' && <CheckCircle2 className="size-3.5" />}
                        {opt.value === 'upcoming' && <Clock className="size-3.5" />}
                        {opt.value === 'missed' && <AlertTriangle className="size-3.5" />}
                      </div>
                      <span className="mt-1 text-[10px] leading-snug opacity-85">{opt.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Patient & Owner */}
            <div className="rounded-xl border border-[#1C3A4A] bg-[#062E40]/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
                  02 · Patient & Owner
                </p>
                {patients.length > 0 && (
                  <div className="inline-flex rounded-md border border-[#1C3A4A] bg-[#042230] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setUseRegisteredPatient(true)}
                      className={`rounded px-2.5 py-1 font-semibold transition-colors ${
                        useRegisteredPatient
                          ? 'bg-[#22D3EE]/15 text-[#67E8F9]'
                          : 'text-[#7A95A3] hover:text-white'
                      }`}
                    >
                      Registered patient
                    </button>
                    <button
                      type="button"
                      onClick={() => setUseRegisteredPatient(false)}
                      className={`rounded px-2.5 py-1 font-semibold transition-colors ${
                        !useRegisteredPatient
                          ? 'bg-[#22D3EE]/15 text-[#67E8F9]'
                          : 'text-[#7A95A3] hover:text-white'
                      }`}
                    >
                      Walk-in / Other
                    </button>
                  </div>
                )}
              </div>

              {useRegisteredPatient && patients.length > 0 ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Select patient
                    </label>
                    <select
                      value={selectedPatientId}
                      onChange={(e) => setSelectedPatientId(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                    >
                      {patients.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.tag}) — {p.owner} · {p.location}
                        </option>
                      ))}
                    </select>
                  </div>
                  {activePatient && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1C3A4A]/80 bg-[#042230]/80 px-3 py-2 text-xs text-[#B8CDD8]">
                      <span className="inline-flex items-center gap-1.5">
                        <UserRound className="size-3.5 text-[#22D3EE]" />
                        <strong>{activePatient.owner}</strong> ({activePatient.ownerPhone || 'No phone'})
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="size-3.5 text-[#7A95A3]" />
                        {activePatient.location || 'Location not set'}
                      </span>
                      <span
                        className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold ${
                          PATIENT_STATUS_META[activePatient.status].badgeClass
                        }`}
                      >
                        Current: {PATIENT_STATUS_META[activePatient.status].label}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Animal / Herd name *
                    </label>
                    <input
                      type="text"
                      value={customPatientName}
                      onChange={(e) => setCustomPatientName(e.target.value)}
                      placeholder="e.g. Ayrshire Cow #12"
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Owner / Farmer *
                    </label>
                    <input
                      type="text"
                      value={customOwnerName}
                      onChange={(e) => setCustomOwnerName(e.target.value)}
                      placeholder="Farmer name"
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Location
                    </label>
                    <input
                      type="text"
                      value={customLocation}
                      onChange={(e) => setCustomLocation(e.target.value)}
                      placeholder="e.g. Bomet"
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 3. Visit Logistics */}
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Visit type
                </label>
                <select
                  value={visitType}
                  onChange={(e) => setVisitType(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                >
                  {VISIT_TYPES.map((vt) => (
                    <option key={vt} value={vt}>
                      {vt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Date
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Time
                </label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
            </div>

            {/* 4. Clinical Findings & Fee */}
            <div className="space-y-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
                03 · Clinical Findings, Treatment & Fee
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    Primary diagnosis / chief complaint
                  </label>
                  <input
                    type="text"
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="e.g. Subclinical mastitis, hoof infection, routine vaccination"
                    className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    <Coins className="size-3 text-[#22D3EE]" /> Fee (KSh)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={fee}
                    onChange={(e) => setFee(e.target.value)}
                    placeholder="2500"
                    className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm font-mono text-white outline-none focus:border-[#22D3EE]"
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  <FileText className="size-3 text-[#22D3EE]" /> Treatment & clinical notes
                </label>
                <textarea
                  rows={3}
                  value={treatment}
                  onChange={(e) => setTreatment(e.target.value)}
                  placeholder="Medications administered, dosage, owner instructions, or reason if missed…"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
            </div>

            {/* 5. Follow-up & Patient Status Sync */}
            <div className="rounded-xl border border-[#1C3A4A] bg-[#062E40]/70 p-4 space-y-3">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
                <CalendarDays className="size-3.5" /> 04 · Next Follow-Up & Patient Status
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    Next follow-up date (optional)
                  </label>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {FOLLOW_UP_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setFollowUpDate(getOffsetIsoDate(preset.days))}
                        className="rounded border border-[#1C3A4A] bg-[#042230] px-2 py-0.5 text-[10px] font-semibold text-[#93B3C3] hover:border-[#22D3EE]/50 hover:text-[#67E8F9]"
                      >
                        {preset.label}
                      </button>
                    ))}
                    {followUpDate && (
                      <button
                        type="button"
                        onClick={() => setFollowUpDate('')}
                        className="rounded border border-[#1C3A4A] px-2 py-0.5 text-[10px] text-[#7A95A3] hover:text-white"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {activePatient && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Update patient clinical status
                    </label>
                    <select
                      value={updatePatientStatus}
                      onChange={(e) =>
                        setUpdatePatientStatus(e.target.value as PatientStatus | '')
                      }
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                    >
                      <option value="">
                        Keep current ({PATIENT_STATUS_META[activePatient.status].label})
                      </option>
                      {PATIENT_STATUS_ORDER.map((s) => (
                        <option key={s} value={s}>
                          Set to {PATIENT_STATUS_META[s].label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Schedule / reminder note
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Confirm morning milking yield before next visit"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
            </div>
            </div>

            {/* Footer */}
            <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-[#1C3A4A] bg-[#042230] px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-5 sm:py-4">
              <button
                type="button"
                onClick={onClose}
                className="min-h-10 rounded-md border border-[#26536B] px-4 text-xs font-semibold text-[#B8CDD8] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-10 rounded-md bg-[#22D3EE] px-5 text-xs font-bold text-[#031A26] hover:bg-[#67E8F9]"
              >
                {consultToEdit ? 'Save changes' : 'Save consult'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
