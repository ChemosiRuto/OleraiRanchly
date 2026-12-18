'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Droplets,
  HeartPulse,
  History,
  MapPin,
  Pencil,
  Phone,
  Pill,
  Stethoscope,
  Syringe,
  Thermometer,
  Trash2,
  UserRound,
  Wind,
  X,
} from 'lucide-react';
import {
  BODY_CONDITION_GUIDE,
  HYDRATION_LABELS,
  PATIENT_PRIORITY_META,
  PATIENT_STATUS_META,
  PATIENT_STATUS_ORDER,
  VACCINATION_STATUS_LABELS,
  type PatientStatus,
  type VetPatient,
  evaluateTemperatureFlag,
  formatPatientAge,
  getActiveWithdrawalSummary,
  getLocalIsoDate,
} from '@/lib/vetPatients';
import { STATUS_ICONS } from './VetPatientDialog';

export type PatientConsultItem = {
  id: string;
  patientId?: string;
  patient: string;
  owner: string;
  date: string;
  time: string;
  type: string;
  status: 'completed' | 'upcoming' | 'missed';
  fee: number;
};

type VetPatientDetailsModalProps = {
  patient: VetPatient;
  consults: PatientConsultItem[];
  onClose: () => void;
  onEdit: (patientId: string) => void;
  onDelete: (patientId: string) => void;
  onRecordConsult: (patientId: string) => void;
  onStatusUpdate: (patientId: string, status: PatientStatus, note: string) => void;
};

export default function VetPatientDetailsModal({
  patient,
  consults,
  onClose,
  onEdit,
  onDelete,
  onRecordConsult,
  onStatusUpdate,
}: VetPatientDetailsModalProps) {
  const [draftStatus, setDraftStatus] = useState<PatientStatus | null>(null);
  const [statusNote, setStatusNote] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selectedStatus = draftStatus ?? patient.status;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const today = getLocalIsoDate();
  const isOverdue = Boolean(patient.nextDue && patient.nextDue <= today);
  const statusMeta = PATIENT_STATUS_META[patient.status];
  const StatusIcon = STATUS_ICONS[patient.status];
  const pendingMeta = PATIENT_STATUS_META[selectedStatus];
  const bcsInfo = BODY_CONDITION_GUIDE.find((b) => b.score === patient.bodyConditionScore);
  const tempFlag = evaluateTemperatureFlag(patient.species, patient.vitals.temperatureC);
  const withdrawal = getActiveWithdrawalSummary(patient.medications, today);
  const hasVitals =
    patient.vitals.temperatureC !== null ||
    patient.vitals.heartRateBpm !== null ||
    patient.vitals.respiratoryRateRpm !== null ||
    patient.vitals.hydration !== 'not-assessed';
  const patientConsults = consults.filter((c) =>
    c.patientId ? c.patientId === patient.id : c.patient === patient.name,
  );

  const handleApplyStatus = () => {
    if (selectedStatus === patient.status && !statusNote.trim()) return;
    onStatusUpdate(patient.id, selectedStatus, statusNote);
    setDraftStatus(null);
    setStatusNote('');
  };

  return (
    <div
      className="fixed inset-0 z-[80] grid place-items-center overflow-y-auto bg-black/80 p-2 backdrop-blur-sm sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="vet-patient-details-title"
        className="my-auto flex max-h-[calc(100dvh-1rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#26536B] bg-[#062E40] shadow-[0_28px_90px_rgba(0,0,0,0.72)] sm:max-h-[calc(100dvh-2rem)]"
      >
        {/* Header */}
        <header className="shrink-0 border-b border-[#1C3A4A] bg-[#042230]/95 px-3.5 py-3 backdrop-blur sm:px-7 sm:py-4">
          <div className="flex items-start justify-between gap-2.5 sm:gap-4">
            <div className="flex min-w-0 items-start gap-2.5 sm:gap-3.5">
              <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#22D3EE]/35 bg-[#09394F] font-mono text-sm font-black text-[#67E8F9] sm:size-14 sm:text-base">
                {patient.photoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={patient.photoDataUrl}
                    alt={patient.name}
                    className="size-full object-cover"
                  />
                ) : (
                  patient.name.charAt(0).toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <h2
                    id="vet-patient-details-title"
                    className="break-words text-base font-bold text-[#F0F7FA] sm:text-xl"
                  >
                    {patient.name}
                  </h2>
                  <span className="rounded-md border border-[#1C3A4A] bg-[#09394F] px-2 py-0.5 font-mono text-[10px] font-bold text-[#B8CDD8] sm:text-[11px]">
                    {patient.tag}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold sm:gap-1.5 sm:px-2.5 sm:text-[11px] ${statusMeta.badgeClass}`}
                  >
                    <StatusIcon className="size-3" aria-hidden="true" />
                    {statusMeta.label}
                  </span>
                  <span
                    className={`hidden items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold sm:inline-flex ${PATIENT_PRIORITY_META[patient.priority].badgeClass}`}
                  >
                    {PATIENT_PRIORITY_META[patient.priority].label}
                  </span>
                </div>
                <p className="mt-1 break-words text-[11px] text-[#7A95A3] sm:text-xs">
                  {patient.species} · {patient.breed}
                  {patient.sex !== 'unknown'
                    ? ` · ${patient.sex === 'neutered' ? 'Neutered / Castrated' : patient.sex.charAt(0).toUpperCase() + patient.sex.slice(1)}`
                    : ''}
                  {patient.dateOfBirth ? ` · Age ${formatPatientAge(patient.dateOfBirth)}` : ''}
                  {patient.weight !== null ? ` · ${patient.weight} kg` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close patient record"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#26536B] bg-[#09394F] text-[#B8CDD8] transition-colors hover:border-[#22D3EE] hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3.5 py-4 sm:space-y-5 sm:px-7 sm:py-6">
          {/* Active Withdrawal Safety Banner */}
          {withdrawal.hasActiveWithdrawal && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FBBF24]/50 bg-[#FBBF24]/12 px-4 py-3 text-xs text-[#FCD34D]">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="size-4 shrink-0" />
                <span>Active medication withdrawal period</span>
              </div>
              <div className="flex flex-wrap gap-3 font-mono text-[11px]">
                {withdrawal.milkClearDate && (
                  <span>Milk clearance: {withdrawal.milkClearDate}</span>
                )}
                {withdrawal.meatClearDate && (
                  <span>Meat clearance: {withdrawal.meatClearDate}</span>
                )}
              </div>
            </div>
          )}

          {/* Interactive Status Tracker */}
          <section className={`rounded-xl border p-4 sm:p-5 ${pendingMeta.panelTintClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="size-4 text-[#22D3EE]" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
                  Clinical status tracker
                </h3>
              </div>
              <span className="text-[11px] text-[#7A95A3]">
                Last updated {patient.statusUpdatedAt}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {PATIENT_STATUS_ORDER.map((statusKey) => {
                const meta = PATIENT_STATUS_META[statusKey];
                const Icon = STATUS_ICONS[statusKey];
                const active = selectedStatus === statusKey;
                return (
                  <button
                    key={statusKey}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraftStatus(statusKey)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] font-bold transition-all ${
                      active
                        ? meta.selectedClass
                        : 'border-[#1C3A4A] bg-[#042230]/90 text-[#B8CDD8] hover:border-[#26536B] hover:text-white'
                    }`}
                  >
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{meta.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <p className="mt-2.5 text-[11px] leading-relaxed text-[#B8CDD8]">
              {pendingMeta.guidance}
            </p>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                maxLength={240}
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleApplyStatus();
                  }
                }}
                placeholder={
                  selectedStatus !== patient.status
                    ? `Add reason for switching to ${pendingMeta.label}…`
                    : 'Log a clinical status check-in note…'
                }
                className="min-h-10 flex-1 rounded-lg border border-[#1C3A4A] bg-[#071018] px-3 text-xs text-[#F0F7FA] outline-none placeholder:text-[#56707F] focus:border-[#22D3EE]"
              />
              <button
                type="button"
                disabled={selectedStatus === patient.status && !statusNote.trim()}
                onClick={handleApplyStatus}
                className="min-h-10 shrink-0 rounded-lg bg-[#22D3EE] px-4 text-xs font-bold text-[#031A26] transition-colors hover:bg-[#67E8F9] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {selectedStatus !== patient.status
                  ? `Set ${pendingMeta.shortLabel}`
                  : 'Log check-in'}
              </button>
            </div>
          </section>

          {/* Presenting Symptoms */}
          {patient.symptoms.length > 0 && (
            <section className="rounded-xl border border-[#1C3A4A] bg-[#042230] p-4">
              <p className="mb-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">
                Recorded clinical signs & symptoms
              </p>
              <div className="flex flex-wrap gap-1.5">
                {patient.symptoms.map((symptom) => (
                  <span
                    key={symptom}
                    className="rounded-full border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-3 py-1 text-[11px] font-semibold text-[#67E8F9]"
                  >
                    {symptom}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* Core Summary Tiles */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <InfoTile
              label="Next follow-up"
              value={patient.nextDue || 'Not scheduled'}
              sub={isOverdue ? 'Due / overdue' : 'Scheduled'}
              tone={isOverdue ? 'warn' : 'default'}
              icon={CalendarDays}
            />
            <InfoTile
              label="Weight & BCS"
              value={patient.weight !== null ? `${patient.weight} kg` : 'Not recorded'}
              sub={bcsInfo ? `BCS ${bcsInfo.score}/5 · ${bcsInfo.label}` : 'BCS not scored'}
              icon={UserRound}
            />
            <InfoTile
              label="Vaccination"
              value={VACCINATION_STATUS_LABELS[patient.vaccinationStatus]}
              sub={
                patient.nextVaccinationDate
                  ? `Next: ${patient.nextVaccinationDate}`
                  : patient.lastVaccinationDate
                  ? `Last: ${patient.lastVaccinationDate}`
                  : 'No date recorded'
              }
              tone={patient.vaccinationStatus === 'overdue' ? 'warn' : 'default'}
              icon={Syringe}
            />
            <InfoTile
              label="Stage & markings"
              value={patient.reproductiveState || 'Not applicable'}
              sub={patient.colorMarkings || 'No markings recorded'}
              icon={Stethoscope}
            />
          </div>

          {hasVitals && (
            <section className="rounded-xl border border-[#1C3A4A] bg-[#042230] p-4">
              <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">
                Latest baseline vitals
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex items-center gap-3 rounded-lg border border-[#1C3A4A] bg-[#062E40] px-3.5 py-2.5">
                  <Thermometer className="size-4 shrink-0 text-[#22D3EE]" />
                  <div className="min-w-0">
                    <p className="text-[10px] text-[#7A95A3]">Temperature</p>
                    <p className="font-mono text-sm font-bold text-[#F0F7FA]">
                      {patient.vitals.temperatureC !== null
                        ? `${patient.vitals.temperatureC} °C`
                        : '—'}
                    </p>
                    {tempFlag && (
                      <p
                        className={`text-[10px] font-semibold ${
                          tempFlag.state === 'high'
                            ? 'text-[#FDA4AF]'
                            : tempFlag.state === 'low'
                            ? 'text-[#93C5FD]'
                            : 'text-[#6EE7B7]'
                        }`}
                      >
                        {tempFlag.label}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-lg border border-[#1C3A4A] bg-[#062E40] px-3.5 py-2.5">
                  <HeartPulse className="size-4 shrink-0 text-[#FB7185]" />
                  <div>
                    <p className="text-[10px] text-[#7A95A3]">Heart rate</p>
                    <p className="font-mono text-sm font-bold text-[#F0F7FA]">
                      {patient.vitals.heartRateBpm !== null
                        ? `${patient.vitals.heartRateBpm} bpm`
                        : '—'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-lg border border-[#1C3A4A] bg-[#062E40] px-3.5 py-2.5">
                  <Wind className="size-4 shrink-0 text-[#34D399]" />
                  <div>
                    <p className="text-[10px] text-[#7A95A3]">Respiratory rate</p>
                    <p className="font-mono text-sm font-bold text-[#F0F7FA]">
                      {patient.vitals.respiratoryRateRpm !== null
                        ? `${patient.vitals.respiratoryRateRpm} rpm`
                        : '—'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-lg border border-[#1C3A4A] bg-[#062E40] px-3.5 py-2.5">
                  <Droplets className="size-4 shrink-0 text-[#60A5FA]" />
                  <div className="min-w-0">
                    <p className="text-[10px] text-[#7A95A3]">Hydration</p>
                    <p className="truncate text-xs font-bold text-[#F0F7FA]">
                      {HYDRATION_LABELS[patient.vitals.hydration]}
                    </p>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Two-column Clinical Overview */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Owner & Farm Card */}
            <section className="rounded-xl border border-[#1C3A4A] bg-[#042230] p-4">
              <div className="mb-3 flex items-center gap-2">
                <MapPin className="size-4 text-[#22D3EE]" />
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
                  Owner & farm details
                </h3>
              </div>
              <dl className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#7A95A3]">Owner / farmer</dt>
                  <dd className="font-semibold text-[#F0F7FA]">{patient.owner}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#7A95A3]">Phone</dt>
                  <dd>
                    {patient.ownerPhone && patient.ownerPhone.replace(/[^\d+]/g, '') ? (
                      <a
                        href={`tel:${patient.ownerPhone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex items-center gap-1 font-mono font-semibold text-[#67E8F9] hover:underline"
                      >
                        <Phone className="size-3" /> {patient.ownerPhone}
                      </a>
                    ) : (
                      <span className="text-[#7A95A3]">{patient.ownerPhone || 'Not recorded'}</span>
                    )}
                  </dd>
                </div>
                {patient.farmName && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#7A95A3]">Farm / ranch</dt>
                    <dd className="font-medium text-[#F0F7FA]">{patient.farmName}</dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#7A95A3]">Location</dt>
                  <dd className="font-medium text-[#B8CDD8]">{patient.location || 'Not recorded'}</dd>
                </div>
                {patient.herdGroup && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#7A95A3]">Herd / pen</dt>
                    <dd className="font-medium text-[#B8CDD8]">{patient.herdGroup}</dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#7A95A3]">Owner status alerts</dt>
                  <dd className={patient.notifyOwner ? 'font-semibold text-[#6EE7B7]' : 'text-[#7A95A3]'}>
                    {patient.notifyOwner ? 'Enabled' : 'Paused'}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Active Care Plan */}
            <section className="rounded-xl border border-[#1C3A4A] bg-[#042230] p-4">
              <div className="mb-3 flex items-center gap-2">
                <Stethoscope className="size-4 text-[#22D3EE]" />
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
                  Diagnosis & treatment plan
                </h3>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    Primary diagnosis / complaint
                  </p>
                  <p className="mt-1 leading-relaxed text-[#F0F7FA]">
                    {patient.primaryDiagnosis || 'No active diagnosis recorded'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                    Treatment overview
                  </p>
                  <p className="mt-1 leading-relaxed text-[#B8CDD8]">
                    {patient.currentTreatment || 'No treatment summary recorded'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-4 border-t border-[#1C3A4A] pt-2.5 text-[11px] text-[#7A95A3]">
                  <span>Last visit: {patient.lastVisit || '—'}</span>
                  <span>Last deworming: {patient.lastDewormingDate || '—'}</span>
                  {patient.nextDewormingDate && (
                    <span>Next deworming: {patient.nextDewormingDate}</span>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Active Medications List */}
          {patient.medications.length > 0 && (
            <section className="rounded-xl border border-[#1C3A4A] bg-[#042230] p-4">
              <div className="mb-3 flex items-center gap-2">
                <Pill className="size-4 text-[#22D3EE]" />
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
                  Active prescriptions ({patient.medications.length})
                </h3>
              </div>
              <div className="space-y-2">
                {patient.medications.map((med) => (
                  <div
                    key={med.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1C3A4A]/80 bg-[#062E40] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#F0F7FA]">
                        {med.drugName}{' '}
                        <span className="font-semibold text-[#67E8F9]">· {med.dosage}</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#7A95A3]">
                        {med.route}
                        {med.durationDays ? ` · ${med.durationDays} days` : ''} · Started {med.startDate}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                      {med.milkWithdrawalDays ? (
                        <span className="rounded border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-2 py-0.5 font-bold text-[#FCD34D]">
                          Milk WD: {med.milkWithdrawalDays}d
                        </span>
                      ) : null}
                      {med.meatWithdrawalDays ? (
                        <span className="rounded border border-[#FB7185]/40 bg-[#FB7185]/10 px-2 py-0.5 font-bold text-[#FDA4AF]">
                          Meat WD: {med.meatWithdrawalDays}d
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Clinical Background */}
          <section className="grid gap-3 sm:grid-cols-2">
            <div
              className={`rounded-xl border p-4 ${
                patient.allergies
                  ? 'border-[#FB7185]/35 bg-[#FB7185]/[0.06]'
                  : 'border-[#1C3A4A] bg-[#042230]'
              }`}
            >
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                {patient.allergies && <AlertTriangle className="size-3.5 text-[#FDA4AF]" />}
                Known allergies / reactions
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#F0F7FA]">
                {patient.allergies || 'None recorded'}
              </p>
            </div>
            <div className="rounded-xl border border-[#1C3A4A] bg-[#042230] p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                Medical history
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#B8CDD8]">
                {patient.medicalHistory || 'No prior conditions recorded'}
              </p>
            </div>
            <div className="rounded-xl border border-[#1C3A4A] bg-[#042230] p-4 sm:col-span-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                Clinical notes & care instructions
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#B8CDD8]">
                {patient.notes || 'No clinical notes recorded'}
              </p>
            </div>
          </section>

          {/* Status History Timeline */}
          <section className="rounded-xl border border-[#1C3A4A] bg-[#042230] p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="size-4 text-[#22D3EE]" />
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
                  Status tracking timeline
                </h3>
              </div>
              <span className="text-[10px] font-semibold text-[#7A95A3]">
                {patient.statusHistory.length}{' '}
                {patient.statusHistory.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>
            <ol className="space-y-3">
              {patient.statusHistory.map((entry, idx) => {
                const entryMeta = PATIENT_STATUS_META[entry.status];
                const prevMeta = entry.previousStatus
                  ? PATIENT_STATUS_META[entry.previousStatus]
                  : null;
                return (
                  <li
                    key={entry.id}
                    className="relative flex gap-3 rounded-lg border border-[#1C3A4A]/80 bg-[#062E40]/70 p-3"
                  >
                    <span
                      className={`mt-1 size-2.5 shrink-0 rounded-full ${entryMeta.dotClass} ${
                        idx === 0 ? 'ring-4 ring-white/10' : ''
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                          {prevMeta && prevMeta.value !== entryMeta.value && (
                            <>
                              <span className="text-[#7A95A3]">{prevMeta.label}</span>
                              <ArrowRight className="size-3 text-[#7A95A3]" />
                            </>
                          )}
                          <span className={entryMeta.textClass}>{entryMeta.label}</span>
                        </div>
                        <span className="font-mono text-[10px] text-[#7A95A3]">
                          {entry.date} · {entry.time}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#B8CDD8]">{entry.note}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Visit History */}
          <section className="rounded-xl border border-[#1C3A4A] bg-[#042230] p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
              Consultation history ({patientConsults.length})
            </h3>
            {patientConsults.length ? (
              <div className="space-y-2">
                {patientConsults.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col gap-2 rounded-lg border border-[#1C3A4A]/70 bg-[#062E40] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-xs font-semibold text-[#F0F7FA]">{c.type}</p>
                      <p className="mt-0.5 text-[10px] text-[#7A95A3]">
                        {c.date} · {c.time}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                          c.status === 'completed'
                            ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]'
                            : c.status === 'missed'
                            ? 'border-[#FB7185]/35 bg-[#FB7185]/10 text-[#FDA4AF]'
                            : 'border-[#22D3EE]/35 bg-[#22D3EE]/10 text-[#67E8F9]'
                        }`}
                      >
                        {c.status}
                      </span>
                      <span className="whitespace-nowrap font-mono text-xs font-bold text-[#67E8F9]">
                        KSh {c.fee.toLocaleString('en-KE')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#7A95A3]">
                No consultations logged for this patient yet.
              </p>
            )}
          </section>
        </div>

        {/* Footer Actions */}
        <footer className="flex shrink-0 flex-col gap-2 border-t border-[#1C3A4A] bg-[#042230]/95 px-3.5 py-2.5 backdrop-blur sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-7 sm:py-3.5">
          <div>
            {confirmDelete ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[#FDA4AF]">Remove record?</span>
                <button
                  type="button"
                  onClick={() => onDelete(patient.id)}
                  className="min-h-9 rounded-lg border border-[#FB7185]/50 bg-[#FB7185]/20 px-3 text-xs font-bold text-[#FDA4AF] hover:bg-[#FB7185]/30"
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-9 rounded-lg border border-[#26536B] px-3 text-xs font-semibold text-[#B8CDD8] hover:text-white"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-transparent px-2 text-xs font-semibold text-[#7A95A3] transition-colors hover:border-[#FB7185]/30 hover:bg-[#FB7185]/10 hover:text-[#FDA4AF] sm:min-h-9 sm:px-2.5"
              >
                <Trash2 className="size-3.5" /> Delete record
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={onClose}
              className="hidden min-h-10 rounded-lg border border-[#26536B] px-4 text-xs font-semibold text-[#B8CDD8] hover:text-white sm:inline-flex sm:items-center"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => onEdit(patient.id)}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-[#22D3EE]/40 bg-[#22D3EE]/10 px-3 text-xs font-bold text-[#67E8F9] hover:bg-[#22D3EE]/20 sm:min-h-10 sm:px-4"
            >
              <Pencil className="size-3.5 shrink-0" /> Edit
            </button>
            <button
              type="button"
              onClick={() => onRecordConsult(patient.id)}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-[#22D3EE] px-3 text-xs font-bold text-[#031A26] hover:bg-[#67E8F9] sm:min-h-10 sm:px-4"
            >
              <Stethoscope className="size-3.5 shrink-0" /> Record consult
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}

function InfoTile({
  label,
  value,
  sub,
  icon: Icon,
  tone = 'default',
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'default' | 'warn';
}) {
  return (
    <div
      className={`rounded-xl border p-3.5 ${
        tone === 'warn'
          ? 'border-[#FBBF24]/40 bg-[#FBBF24]/[0.06]'
          : 'border-[#1C3A4A] bg-[#042230]'
      }`}
    >
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
        <Icon className="size-3.5 text-[#22D3EE]" />
        {label}
      </div>
      <p className="mt-1.5 truncate text-sm font-bold text-[#F0F7FA]">{value}</p>
      <p
        className={`mt-0.5 truncate text-[11px] ${
          tone === 'warn' ? 'font-semibold text-[#FCD34D]' : 'text-[#7A95A3]'
        }`}
      >
        {sub}
      </p>
    </div>
  );
}
