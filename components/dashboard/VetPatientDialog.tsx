'use client';

import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Bell,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Droplets,
  FileText,
  HeartPulse,
  MapPin,
  Pencil,
  Pill,
  Plus,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Syringe,
  Thermometer,
  Trash2,
  UserRound,
  Wind,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  BODY_CONDITION_GUIDE,
  BREED_SUGGESTIONS,
  CLINICAL_INTAKE_TEMPLATES,
  CLINICAL_SYMPTOM_OPTIONS,
  HYDRATION_LABELS,
  MEDICATION_ROUTES,
  PATIENT_PRIORITY_META,
  PATIENT_SPECIES_OPTIONS,
  PATIENT_STATUS_META,
  PATIENT_STATUS_ORDER,
  REPRODUCTIVE_STATES,
  VACCINATION_STATUS_LABELS,
  type BodyConditionScore,
  type ClinicalIntakeTemplate,
  type HydrationStatus,
  type PatientMedication,
  type PatientPriority,
  type PatientSex,
  type PatientStatus,
  type SavedOwnerSummary,
  type VaccinationStatus,
  type VetPatient,
  type VetPatientDraft,
  evaluateTemperatureFlag,
  formatPatientAge,
  generatePatientTag,
  getActiveWithdrawalSummary,
  getLocalIsoDate,
  getOffsetIsoDate,
  getSpeciesVitalsReference,
} from '@/lib/vetPatients';

type VetPatientDialogProps = {
  patientToEdit?: VetPatient | null;
  savedOwners?: SavedOwnerSummary[];
  onClose: () => void;
  onSave: (draft: VetPatientDraft, existingId?: string) => void;
};

type FormTab = 'all' | 'identity' | 'triage' | 'owner' | 'care';

export const STATUS_ICONS: Record<PatientStatus, LucideIcon> = {
  healthy: Check,
  'under-care': Clock,
  attention: AlertTriangle,
  critical: AlertOctagon,
  quarantined: ShieldAlert,
  recovered: Sparkles,
};

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

const FOLLOW_UP_PRESETS = [
  { label: 'Tomorrow', days: 1 },
  { label: '+3 days', days: 3 },
  { label: '+7 days', days: 7 },
  { label: '+14 days', days: 14 },
  { label: '+30 days', days: 30 },
];

/** Compresses an uploaded patient photo to a lightweight JPEG data URL so it persists cleanly. */
function compressPatientImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 420;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result ?? ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result ?? '');
    };
    reader.readAsDataURL(file);
  });
}

export default function VetPatientDialog({
  patientToEdit,
  savedOwners = [],
  onClose,
  onSave,
}: VetPatientDialogProps) {
  const isEdit = Boolean(patientToEdit);
  const today = getLocalIsoDate();

  const knownSpecies = PATIENT_SPECIES_OPTIONS.includes(
    (patientToEdit?.species ?? '') as (typeof PATIENT_SPECIES_OPTIONS)[number],
  );

  const [activeTab, setActiveTab] = useState<FormTab>('all');

  // Section 01: Identity & Biometrics
  const [name, setName] = useState(patientToEdit?.name ?? '');
  const [tag, setTag] = useState(patientToEdit?.tag ?? '');
  const [speciesChoice, setSpeciesChoice] = useState<string>(
    patientToEdit
      ? knownSpecies
        ? patientToEdit.species
        : 'Other'
      : 'Dairy cow',
  );
  const [customSpecies, setCustomSpecies] = useState(
    patientToEdit && !knownSpecies ? patientToEdit.species : '',
  );
  const [breed, setBreed] = useState(
    patientToEdit && patientToEdit.breed !== 'Not recorded' ? patientToEdit.breed : '',
  );
  const [sex, setSex] = useState<PatientSex>(patientToEdit?.sex ?? 'female');
  const [reproductiveState, setReproductiveState] = useState(
    patientToEdit?.reproductiveState ?? 'Not applicable',
  );
  const [dateOfBirth, setDateOfBirth] = useState(patientToEdit?.dateOfBirth ?? '');
  const [colorMarkings, setColorMarkings] = useState(patientToEdit?.colorMarkings ?? '');
  const [photoDataUrl, setPhotoDataUrl] = useState(patientToEdit?.photoDataUrl ?? '');
  const [weight, setWeight] = useState(
    patientToEdit?.weight !== null && patientToEdit?.weight !== undefined
      ? String(patientToEdit.weight)
      : '',
  );
  const [bodyConditionScore, setBodyConditionScore] = useState<BodyConditionScore>(
    patientToEdit?.bodyConditionScore ?? null,
  );

  // Section 02: Status, Symptoms & Vitals
  const [status, setStatus] = useState<PatientStatus>(patientToEdit?.status ?? 'under-care');
  const [priority, setPriority] = useState<PatientPriority>(
    patientToEdit?.priority ?? PATIENT_STATUS_META['under-care'].defaultPriority,
  );
  const [statusNote, setStatusNote] = useState('');
  const [symptoms, setSymptoms] = useState<string[]>(patientToEdit?.symptoms ?? []);
  const [temperatureC, setTemperatureC] = useState(
    patientToEdit?.vitals.temperatureC !== null && patientToEdit?.vitals.temperatureC !== undefined
      ? String(patientToEdit.vitals.temperatureC)
      : '',
  );
  const [heartRateBpm, setHeartRateBpm] = useState(
    patientToEdit?.vitals.heartRateBpm !== null && patientToEdit?.vitals.heartRateBpm !== undefined
      ? String(patientToEdit.vitals.heartRateBpm)
      : '',
  );
  const [respiratoryRateRpm, setRespiratoryRateRpm] = useState(
    patientToEdit?.vitals.respiratoryRateRpm !== null &&
      patientToEdit?.vitals.respiratoryRateRpm !== undefined
      ? String(patientToEdit.vitals.respiratoryRateRpm)
      : '',
  );
  const [hydration, setHydration] = useState<HydrationStatus>(
    patientToEdit?.vitals.hydration ?? 'not-assessed',
  );

  // Section 03: Owner & Farm
  const [owner, setOwner] = useState(patientToEdit?.owner ?? '');
  const [ownerPhone, setOwnerPhone] = useState(patientToEdit?.ownerPhone ?? '');
  const [farmName, setFarmName] = useState(patientToEdit?.farmName ?? '');
  const [location, setLocation] = useState(patientToEdit?.location ?? '');
  const [herdGroup, setHerdGroup] = useState(patientToEdit?.herdGroup ?? '');

  // Section 04: Care Plan, Medications & Immunizations
  const [primaryDiagnosis, setPrimaryDiagnosis] = useState(patientToEdit?.primaryDiagnosis ?? '');
  const [currentTreatment, setCurrentTreatment] = useState(patientToEdit?.currentTreatment ?? '');
  const [medications, setMedications] = useState<PatientMedication[]>(
    patientToEdit?.medications ?? [],
  );
  const [medDrugName, setMedDrugName] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medRoute, setMedRoute] = useState<string>(MEDICATION_ROUTES[0]);
  const [medDuration, setMedDuration] = useState('5');
  const [medMilkWithdrawal, setMedMilkWithdrawal] = useState('');
  const [medMeatWithdrawal, setMedMeatWithdrawal] = useState('');

  const [vaccinationStatus, setVaccinationStatus] = useState<VaccinationStatus>(
    patientToEdit?.vaccinationStatus ?? 'unknown',
  );
  const [lastVaccinationDate, setLastVaccinationDate] = useState(
    patientToEdit?.lastVaccinationDate ?? '',
  );
  const [nextVaccinationDate, setNextVaccinationDate] = useState(
    patientToEdit?.nextVaccinationDate ?? '',
  );
  const [lastDewormingDate, setLastDewormingDate] = useState(
    patientToEdit?.lastDewormingDate ?? '',
  );
  const [nextDewormingDate, setNextDewormingDate] = useState(
    patientToEdit?.nextDewormingDate ?? '',
  );
  const [nextDue, setNextDue] = useState(patientToEdit?.nextDue ?? getOffsetIsoDate(7));
  const [allergies, setAllergies] = useState(patientToEdit?.allergies ?? '');
  const [medicalHistory, setMedicalHistory] = useState(patientToEdit?.medicalHistory ?? '');
  const [notes, setNotes] = useState(patientToEdit?.notes ?? '');
  const [notifyOwner, setNotifyOwner] = useState(patientToEdit?.notifyOwner ?? true);

  const [error, setError] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const statusChanged = Boolean(isEdit && patientToEdit && patientToEdit.status !== status);
  const activeStatusMeta = PATIENT_STATUS_META[status];
  const ActiveStatusIcon = STATUS_ICONS[status];
  const resolvedSpecies =
    speciesChoice === 'Other' ? customSpecies.trim() || 'Other' : speciesChoice;
  const breedOptions = BREED_SUGGESTIONS[speciesChoice] ?? [];
  const vitalsRef = getSpeciesVitalsReference(resolvedSpecies);
  const parsedTempLive = parseOptionalNumber(temperatureC);
  const tempFlag = evaluateTemperatureFlag(resolvedSpecies, parsedTempLive);
  const withdrawalSummary = getActiveWithdrawalSummary(medications, today);

  const identityComplete = Boolean(name.trim() && tag.trim());
  const ownerComplete = Boolean(owner.trim() && ownerPhone.trim() && location.trim());
  const readyToSave = identityComplete && ownerComplete;

  const handleStatusPick = (nextStatus: PatientStatus) => {
    setStatus(nextStatus);
    setPriority(PATIENT_STATUS_META[nextStatus].defaultPriority);
  };

  const handleApplyTemplate = (tpl: ClinicalIntakeTemplate) => {
    setSelectedTemplateId(tpl.id);
    setStatus(tpl.status);
    setPriority(tpl.priority);
    setSymptoms(tpl.symptoms);
    setNextDue(getOffsetIsoDate(tpl.followUpDays));
    if (!primaryDiagnosis.trim()) setPrimaryDiagnosis(tpl.diagnosisHint);
    if (!statusNote.trim()) setStatusNote(tpl.statusNote);
  };

  const toggleSymptom = (symptom: string) => {
    setSymptoms((current) =>
      current.includes(symptom)
        ? current.filter((item) => item !== symptom)
        : [...current, symptom],
    );
  };

  const handlePhotoSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setError('Choose a photo smaller than 8 MB.');
      return;
    }
    try {
      const dataUrl = await compressPatientImage(file);
      setPhotoDataUrl(dataUrl);
      setError('');
    } catch {
      setError('We could not process that image. Try another JPG, PNG, or WebP file.');
    }
  };

  const handleApplySavedOwner = (saved: SavedOwnerSummary) => {
    setOwner(saved.owner);
    setOwnerPhone(saved.ownerPhone);
    setFarmName(saved.farmName);
    setLocation(saved.location);
    if (saved.herdGroup) setHerdGroup(saved.herdGroup);
  };

  const handleAddMedication = () => {
    const cleanDrug = medDrugName.trim();
    if (!cleanDrug) return;
    const newMed: PatientMedication = {
      id: `MED-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      drugName: cleanDrug,
      dosage: medDosage.trim() || 'As directed',
      route: medRoute,
      durationDays: parseOptionalNumber(medDuration),
      milkWithdrawalDays: parseOptionalNumber(medMilkWithdrawal),
      meatWithdrawalDays: parseOptionalNumber(medMeatWithdrawal),
      startDate: today,
    };
    setMedications((current) => [...current, newMed]);
    setMedDrugName('');
    setMedDosage('');
    setMedMilkWithdrawal('');
    setMedMeatWithdrawal('');
  };

  const handleRemoveMedication = (id: string) => {
    setMedications((current) => current.filter((item) => item.id !== id));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    const cleanName = name.trim();
    const cleanTag = tag.trim();
    const cleanOwner = owner.trim();
    const cleanPhone = ownerPhone.trim();
    const cleanLocation = location.trim();

    if (!cleanName || !cleanTag) {
      setError('Enter both the animal name and tag / identification number in Identity.');
      if (activeTab !== 'all') setActiveTab('identity');
      return;
    }
    if (!cleanOwner || !cleanPhone || !cleanLocation) {
      setError('Complete the owner name, contact phone, and farm location in Owner & Farm.');
      if (activeTab !== 'all') setActiveTab('owner');
      return;
    }

    const parsedWeight = parseOptionalNumber(weight);
    if (weight.trim() && (parsedWeight === null || parsedWeight < 0)) {
      setError('Enter a valid non-negative weight in kilograms.');
      return;
    }

    const parsedTemp = parseOptionalNumber(temperatureC);
    if (temperatureC.trim() && (parsedTemp === null || parsedTemp < 30 || parsedTemp > 46)) {
      setError('Body temperature should be between 30°C and 46°C.');
      return;
    }

    const parsedHr = parseOptionalNumber(heartRateBpm);
    if (heartRateBpm.trim() && (parsedHr === null || parsedHr < 10 || parsedHr > 350)) {
      setError('Heart rate should be a valid number of beats per minute.');
      return;
    }

    const parsedRr = parseOptionalNumber(respiratoryRateRpm);
    if (respiratoryRateRpm.trim() && (parsedRr === null || parsedRr < 4 || parsedRr > 180)) {
      setError('Respiratory rate should be a valid number of breaths per minute.');
      return;
    }

    onSave(
      {
        name: cleanName,
        tag: cleanTag,
        species: resolvedSpecies,
        breed: breed.trim() || 'Not recorded',
        sex,
        reproductiveState,
        dateOfBirth,
        colorMarkings: colorMarkings.trim(),
        photoDataUrl,
        weight: parsedWeight,
        bodyConditionScore,
        owner: cleanOwner,
        ownerPhone: cleanPhone,
        farmName: farmName.trim(),
        location: cleanLocation,
        herdGroup: herdGroup.trim(),
        status,
        priority,
        statusNote: statusNote.trim(),
        symptoms,
        vitals: {
          temperatureC: parsedTemp,
          heartRateBpm: parsedHr,
          respiratoryRateRpm: parsedRr,
          hydration,
        },
        primaryDiagnosis: primaryDiagnosis.trim(),
        currentTreatment: currentTreatment.trim(),
        medications,
        vaccinationStatus,
        lastVaccinationDate,
        nextVaccinationDate,
        lastDewormingDate,
        nextDewormingDate,
        allergies: allergies.trim(),
        medicalHistory: medicalHistory.trim(),
        notes: notes.trim(),
        nextDue: nextDue || getOffsetIsoDate(7),
        notifyOwner,
      },
      patientToEdit?.id,
    );
  };

  const showSection = (tab: Exclude<FormTab, 'all'>) =>
    activeTab === 'all' || activeTab === tab;

  const tabs: { id: FormTab; label: string; badge?: string; complete?: boolean }[] = [
    { id: 'all', label: 'Full intake form' },
    { id: 'triage', label: '01 Status & Vitals', badge: activeStatusMeta.shortLabel },
    { id: 'identity', label: '02 Identity & Photo', complete: identityComplete },
    { id: 'owner', label: '03 Owner & Farm', complete: ownerComplete },
    {
      id: 'care',
      label: '04 Care & Rx',
      badge: medications.length > 0 ? `${medications.length} Rx` : undefined,
    },
  ];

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
        aria-labelledby="vet-patient-dialog-title"
        className="my-auto flex max-h-[calc(100dvh-1rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#26536B] bg-[#062E40] shadow-[0_28px_90px_rgba(0,0,0,0.72)] sm:max-h-[calc(100dvh-2rem)]"
      >
        {/* Sticky Clinical Header + Live Preview */}
        <header className="shrink-0 border-b border-[#1C3A4A] bg-[#042230]/95 px-3.5 py-2.5 backdrop-blur sm:px-7 sm:py-4">
          <div className="flex items-start justify-between gap-2.5 sm:gap-4">
            <div className="flex min-w-0 items-start gap-2.5 sm:gap-3.5">
              <div className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#22D3EE]/35 bg-[#09394F] font-mono text-sm font-black text-[#67E8F9] sm:size-12 sm:text-base">
                {photoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photoDataUrl}
                    alt={name || 'Patient'}
                    className="size-full object-cover"
                  />
                ) : (
                  (name.trim().charAt(0) || '+').toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-[#67E8F9] sm:gap-1.5 sm:px-2.5 sm:text-[10px]">
                    {isEdit ? <Pencil className="size-3" /> : <Plus className="size-3" />}
                    {isEdit ? 'Edit chart' : 'Patient intake'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold sm:gap-1.5 sm:px-2.5 sm:text-[10px] ${activeStatusMeta.badgeClass}`}
                  >
                    <ActiveStatusIcon className="size-3" aria-hidden="true" />
                    {activeStatusMeta.label}
                  </span>
                  <span
                    className={`hidden items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold sm:inline-flex ${PATIENT_PRIORITY_META[priority].badgeClass}`}
                  >
                    {PATIENT_PRIORITY_META[priority].label}
                  </span>
                  {withdrawalSummary.hasActiveWithdrawal && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FBBF24]/50 bg-[#FBBF24]/15 px-2 py-0.5 text-[9px] font-bold text-[#FCD34D] sm:text-[10px]">
                      <AlertTriangle className="size-3" /> Withdrawal active
                    </span>
                  )}
                </div>
                <h2
                  id="vet-patient-dialog-title"
                  className="mt-1 break-words text-base font-bold leading-snug text-[#F0F7FA] sm:mt-1.5 sm:text-xl"
                >
                  {isEdit
                    ? `${patientToEdit?.name} (${patientToEdit?.tag})`
                    : name.trim()
                    ? `${name.trim()}${tag.trim() ? ` · ${tag.trim()}` : ''}`
                    : 'Register new veterinary patient'}
                </h2>
                <p className="mt-0.5 truncate text-[11px] text-[#7A95A3] sm:text-xs">
                  {resolvedSpecies}
                  {breed.trim() ? ` · ${breed.trim()}` : ''}
                  {owner.trim() ? ` · Owner: ${owner.trim()}` : ''}
                  {nextDue ? ` · Follow-up: ${nextDue}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close patient form"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#26536B] bg-[#09394F] text-[#B8CDD8] transition-colors hover:border-[#22D3EE] hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Section View Tabs */}
          <div
            className="mt-2.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:mt-3.5 sm:flex-wrap sm:overflow-visible sm:pb-0"
            role="tablist"
            aria-label="Patient intake sections"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-bold transition-colors sm:px-3 ${
                    selected
                      ? 'border-[#22D3EE]/60 bg-[#22D3EE]/15 text-[#67E8F9]'
                      : 'border-[#1C3A4A] bg-[#062E40] text-[#93B3C3] hover:border-[#26536B] hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.complete && (
                    <span
                      className="size-1.5 rounded-full bg-[#34D399]"
                      title="Required fields complete"
                    />
                  )}
                  {tab.badge && (
                    <span className="rounded bg-black/30 px-1.5 py-0.5 text-[9px] font-semibold">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </header>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-3.5 py-4 sm:space-y-7 sm:px-7 sm:py-6">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#FB7185]/45 bg-[#FB7185]/10 px-4 py-3 text-xs text-[#FDA4AF]"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* 01 · Clinical Status, Presenting Signs & Baseline Vitals (Visible Immediately on Open) */}
            {showSection('triage') && (
              <section>
                <SectionBar
                  step="01"
                  icon={Activity}
                  title="Clinical status, triage & vitals"
                  subtitle="Set patient status (Healthy, Under care, Needs attention, Critical, Quarantined, Recovered) and record triage signs."
                />

                <div
                  className={`mt-4 rounded-xl border p-4 transition-colors ${activeStatusMeta.panelTintClass}`}
                >
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {PATIENT_STATUS_ORDER.map((statusKey) => {
                      const meta = PATIENT_STATUS_META[statusKey];
                      const Icon = STATUS_ICONS[statusKey];
                      const selected = status === statusKey;
                      return (
                        <button
                          key={statusKey}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => handleStatusPick(statusKey)}
                          className={`flex flex-col rounded-xl border p-3 text-left transition-all ${
                            selected
                              ? meta.selectedClass
                              : 'border-[#1C3A4A] bg-[#042230]/90 text-[#B8CDD8] hover:border-[#26536B] hover:text-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-xs font-bold">
                              <Icon className="size-4 shrink-0" aria-hidden="true" />
                              {meta.label}
                            </span>
                            {selected && (
                              <span
                                className={`size-2 rounded-full ${meta.dotClass}`}
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <span className="mt-1.5 text-[11px] leading-relaxed opacity-80">
                            {meta.description}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Clinical protocol banner */}
                  <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#1C3A4A] bg-[#042230]/80 px-3.5 py-2.5">
                    <ActiveStatusIcon
                      className={`mt-0.5 size-4 shrink-0 ${activeStatusMeta.textClass}`}
                      aria-hidden="true"
                    />
                    <p className="text-[11px] leading-relaxed text-[#B8CDD8]">
                      <span className={`font-bold ${activeStatusMeta.textClass}`}>
                        {activeStatusMeta.label} protocol:
                      </span>{' '}
                      {activeStatusMeta.guidance}
                    </p>
                  </div>

                  {/* Priority & Status Tracking Note */}
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold text-[#B8CDD8]">Triage priority</p>
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {(['routine', 'moderate', 'high', 'emergency'] as PatientPriority[]).map(
                          (lvl) => {
                            const selected = priority === lvl;
                            return (
                              <button
                                key={lvl}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => setPriority(lvl)}
                                className={`min-h-9 rounded-lg border px-2 text-[11px] font-bold transition-colors ${
                                  selected
                                    ? PATIENT_PRIORITY_META[lvl].badgeClass +
                                      ' ring-1 ring-current/40'
                                    : 'border-[#1C3A4A] bg-[#042230] text-[#7A95A3] hover:text-white'
                                }`}
                              >
                                {lvl === 'high'
                                  ? 'High'
                                  : lvl.charAt(0).toUpperCase() + lvl.slice(1)}
                              </button>
                            );
                          },
                        )}
                      </div>
                    </div>

                    <label className="block text-xs font-semibold text-[#B8CDD8]">
                      {statusChanged
                        ? 'Reason for status change (logged to timeline)'
                        : 'Status / triage note (logged to timeline)'}
                      <input
                        maxLength={240}
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                        placeholder={
                          statusChanged
                            ? `e.g. Switching to ${activeStatusMeta.label} after examination`
                            : 'e.g. Presenting with mild mastitis; started antibiotic course'
                        }
                        className={inputClass}
                      />
                    </label>
                  </div>
                </div>

                {/* Quick-Start Clinical Presets (Add Mode only) */}
                {!isEdit && (
                  <div className="mt-4 rounded-xl border border-[#1C3A4A] bg-[#042230] p-3.5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
                      Quick-start clinical presets
                    </p>
                    <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                      {CLINICAL_INTAKE_TEMPLATES.map((tpl) => {
                        const tplMeta = PATIENT_STATUS_META[tpl.status];
                        const active = selectedTemplateId === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => handleApplyTemplate(tpl)}
                            className={`rounded-lg border p-2.5 text-left transition-all ${
                              active
                                ? tplMeta.selectedClass
                                : 'border-[#1C3A4A] bg-[#062E40] text-[#B8CDD8] hover:border-[#26536B] hover:text-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-bold">{tpl.label}</span>
                              <span className={`size-2 shrink-0 rounded-full ${tplMeta.dotClass}`} />
                            </div>
                            <p className="mt-1 text-[10px] leading-snug opacity-80">{tpl.subtitle}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Presenting Signs / Clinical Symptoms Multi-Select */}
                <div className="mt-4 rounded-xl border border-[#1C3A4A] bg-[#042230] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#F0F7FA]">
                        Presenting clinical signs / symptoms
                      </p>
                      <p className="text-[11px] text-[#7A95A3]">
                        Tap all observed signs to build a structured triage snapshot.
                      </p>
                    </div>
                    {symptoms.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSymptoms([])}
                        className="text-[11px] font-semibold text-[#7A95A3] hover:text-white"
                      >
                        Clear ({symptoms.length})
                      </button>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {CLINICAL_SYMPTOM_OPTIONS.map((symptom) => {
                      const active = symptoms.includes(symptom);
                      return (
                        <button
                          key={symptom}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleSymptom(symptom)}
                          className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                            active
                              ? 'border-[#22D3EE]/70 bg-[#22D3EE]/15 text-[#67E8F9]'
                              : 'border-[#1C3A4A] bg-[#062E40] text-[#93B3C3] hover:border-[#26536B] hover:text-white'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {symptom}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Species-Calibrated Baseline Vitals */}
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="rounded-xl border border-[#1C3A4A] bg-[#042230] p-3 text-xs font-semibold text-[#B8CDD8]">
                    <span className="flex items-center justify-between gap-1.5 text-[11px] text-[#7A95A3]">
                      <span className="inline-flex items-center gap-1">
                        <Thermometer className="size-3.5 text-[#22D3EE]" /> Temp (°C)
                      </span>
                      {tempFlag && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                            tempFlag.state === 'high'
                              ? 'bg-[#FB7185]/20 text-[#FDA4AF]'
                              : tempFlag.state === 'low'
                              ? 'bg-[#60A5FA]/20 text-[#93C5FD]'
                              : 'bg-[#34D399]/20 text-[#6EE7B7]'
                          }`}
                        >
                          {tempFlag.label}
                        </span>
                      )}
                    </span>
                    <input
                      type="number"
                      step="0.1"
                      min="30"
                      max="46"
                      value={temperatureC}
                      onChange={(e) => setTemperatureC(e.target.value)}
                      placeholder={`e.g. ${vitalsRef.tempMin}`}
                      className={inputClass}
                    />
                    <span className="mt-1 block text-[10px] font-normal text-[#7A95A3]">
                      Normal: {vitalsRef.tempMin}–{vitalsRef.tempMax}°C
                    </span>
                  </label>

                  <label className="rounded-xl border border-[#1C3A4A] bg-[#042230] p-3 text-xs font-semibold text-[#B8CDD8]">
                    <span className="flex items-center gap-1.5 text-[11px] text-[#7A95A3]">
                      <HeartPulse className="size-3.5 text-[#FB7185]" /> Heart rate (bpm)
                    </span>
                    <input
                      type="number"
                      step="1"
                      min="10"
                      max="350"
                      value={heartRateBpm}
                      onChange={(e) => setHeartRateBpm(e.target.value)}
                      placeholder={`e.g. ${vitalsRef.hrMin}`}
                      className={inputClass}
                    />
                    <span className="mt-1 block text-[10px] font-normal text-[#7A95A3]">
                      Normal: {vitalsRef.hrMin}–{vitalsRef.hrMax} bpm
                    </span>
                  </label>

                  <label className="rounded-xl border border-[#1C3A4A] bg-[#042230] p-3 text-xs font-semibold text-[#B8CDD8]">
                    <span className="flex items-center gap-1.5 text-[11px] text-[#7A95A3]">
                      <Wind className="size-3.5 text-[#34D399]" /> Respiratory (rpm)
                    </span>
                    <input
                      type="number"
                      step="1"
                      min="4"
                      max="180"
                      value={respiratoryRateRpm}
                      onChange={(e) => setRespiratoryRateRpm(e.target.value)}
                      placeholder={`e.g. ${vitalsRef.rrMin}`}
                      className={inputClass}
                    />
                    <span className="mt-1 block text-[10px] font-normal text-[#7A95A3]">
                      Normal: {vitalsRef.rrMin}–{vitalsRef.rrMax} rpm
                    </span>
                  </label>

                  <label className="rounded-xl border border-[#1C3A4A] bg-[#042230] p-3 text-xs font-semibold text-[#B8CDD8]">
                    <span className="flex items-center gap-1.5 text-[11px] text-[#7A95A3]">
                      <Droplets className="size-3.5 text-[#60A5FA]" /> Hydration / Mucosa
                    </span>
                    <select
                      value={hydration}
                      onChange={(e) => setHydration(e.target.value as HydrationStatus)}
                      className={inputClass}
                    >
                      {(Object.keys(HYDRATION_LABELS) as HydrationStatus[]).map((key) => (
                        <option key={key} value={key}>
                          {HYDRATION_LABELS[key]}
                        </option>
                      ))}
                    </select>
                    <span className="mt-1 block text-[10px] font-normal text-[#7A95A3]">
                      Skin tent / gum perfusion
                    </span>
                  </label>
                </div>
              </section>
            )}

            {/* 02 · Patient Identity, Photo & Biometrics */}
            {showSection('identity') && (
              <section className={activeTab === 'all' ? 'border-t border-[#1C3A4A] pt-6' : ''}>
                <SectionBar
                  step="02"
                  icon={UserRound}
                  title="Patient identity & biometrics"
                  subtitle="Animal identifiers, photo, breed profile, weight, and body condition."
                />

                {/* Patient Photo Upload Strip */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[#26536B] bg-[#042230] p-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#1C3A4A] bg-[#062E40]">
                      {photoDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={photoDataUrl}
                          alt="Patient preview"
                          className="size-full object-cover"
                        />
                      ) : (
                        <Camera className="size-5 text-[#67E8F9]" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#F0F7FA]">
                        Patient photo <span className="font-normal text-[#7A95A3]">· optional</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#7A95A3]">
                        Helps verify markings, ear tags, or visible lesions on follow-up visits.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#22D3EE]/40 bg-[#22D3EE]/10 px-3 text-xs font-bold text-[#67E8F9] hover:bg-[#22D3EE]/20">
                      <Camera className="size-3.5" />
                      {photoDataUrl ? 'Change photo' : 'Upload photo'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handlePhotoSelect}
                        className="sr-only"
                      />
                    </label>
                    {photoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setPhotoDataUrl('')}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#FB7185]/35 bg-[#FB7185]/10 px-2.5 text-xs font-semibold text-[#FDA4AF] hover:bg-[#FB7185]/20"
                      >
                        <Trash2 className="size-3.5" /> Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Animal name <span className="text-[#FB7185]">*</span>
                    <input
                      required
                      maxLength={120}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Daisy, Simba, Kioni"
                      className={inputClass}
                    />
                  </label>

                  <div className="block text-xs font-semibold text-[#B8CDD8]">
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        Tag / Microchip ID <span className="text-[#FB7185]">*</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setTag(generatePatientTag(speciesChoice))}
                        className="text-[10px] font-bold text-[#22D3EE] hover:text-[#67E8F9]"
                      >
                        Auto-generate ID
                      </button>
                    </div>
                    <input
                      required
                      maxLength={80}
                      value={tag}
                      onChange={(e) => setTag(e.target.value)}
                      placeholder="e.g. OLR-DC-402"
                      className={inputClass}
                    />
                  </div>

                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Species
                    <select
                      value={speciesChoice}
                      onChange={(e) => setSpeciesChoice(e.target.value)}
                      className={inputClass}
                    >
                      {PATIENT_SPECIES_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>

                  {speciesChoice === 'Other' ? (
                    <label className="block text-xs font-semibold text-[#B8CDD8]">
                      Specify species <span className="text-[#FB7185]">*</span>
                      <input
                        required
                        maxLength={80}
                        value={customSpecies}
                        onChange={(e) => setCustomSpecies(e.target.value)}
                        placeholder="e.g. Camel, Rabbit, Alpaca"
                        className={inputClass}
                      />
                    </label>
                  ) : (
                    <label className="block text-xs font-semibold text-[#B8CDD8]">
                      Breed
                      <input
                        list="vet-breed-suggestions"
                        maxLength={100}
                        value={breed}
                        onChange={(e) => setBreed(e.target.value)}
                        placeholder={
                          breedOptions.length
                            ? `e.g. ${breedOptions.slice(0, 2).join(', ')}`
                            : 'e.g. Friesian cross'
                        }
                        className={inputClass}
                      />
                      <datalist id="vet-breed-suggestions">
                        {breedOptions.map((item) => (
                          <option key={item} value={item} />
                        ))}
                      </datalist>
                    </label>
                  )}

                  {speciesChoice === 'Other' && (
                    <label className="block text-xs font-semibold text-[#B8CDD8]">
                      Breed / variety
                      <input
                        maxLength={100}
                        value={breed}
                        onChange={(e) => setBreed(e.target.value)}
                        placeholder="Optional breed"
                        className={inputClass}
                      />
                    </label>
                  )}

                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Sex
                    <select
                      value={sex}
                      onChange={(e) => setSex(e.target.value as PatientSex)}
                      className={inputClass}
                    >
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="neutered">Neutered / Castrated</option>
                      <option value="unknown">Not recorded</option>
                    </select>
                  </label>

                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Reproductive / production stage
                    <select
                      value={reproductiveState}
                      onChange={(e) => setReproductiveState(e.target.value)}
                      className={inputClass}
                    >
                      {REPRODUCTIVE_STATES.map((state) => (
                        <option key={state} value={state}>
                          {state}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="block text-xs font-semibold text-[#B8CDD8]">
                    <div className="flex items-center justify-between gap-2">
                      <span>Date of birth</span>
                      {dateOfBirth && (
                        <span className="rounded bg-[#22D3EE]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#67E8F9]">
                          Age: {formatPatientAge(dateOfBirth)}
                        </span>
                      )}
                    </div>
                    <input
                      type="date"
                      max={today}
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Current weight (kg)
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      placeholder="e.g. 420"
                      className={inputClass}
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#B8CDD8] sm:col-span-2">
                    Color / identifying markings
                    <input
                      maxLength={140}
                      value={colorMarkings}
                      onChange={(e) => setColorMarkings(e.target.value)}
                      placeholder="e.g. Black & white coat, white star on forehead, left ear notch"
                      className={inputClass}
                    />
                  </label>
                </div>

                {/* Body Condition Score (BCS 1-5) */}
                <div className="mt-4 rounded-xl border border-[#1C3A4A] bg-[#042230] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#F0F7FA]">
                        Body Condition Score (BCS 1–5)
                      </p>
                      <p className="text-[11px] text-[#7A95A3]">
                        Nutritional & metabolic score for longitudinal weight monitoring.
                      </p>
                    </div>
                    {bodyConditionScore !== null && (
                      <button
                        type="button"
                        onClick={() => setBodyConditionScore(null)}
                        className="text-[11px] font-semibold text-[#7A95A3] hover:text-white"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-5 sm:gap-2">
                    {BODY_CONDITION_GUIDE.map((item) => {
                      const active = bodyConditionScore === item.score;
                      return (
                        <button
                          key={item.score}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setBodyConditionScore(active ? null : item.score)}
                          className={`flex min-w-0 flex-col items-center rounded-lg border px-1.5 py-2 text-center transition-colors sm:px-2 ${
                            active
                              ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-white ring-1 ring-[#22D3EE]/35'
                              : 'border-[#1C3A4A] bg-[#062E40] text-[#B8CDD8] hover:border-[#26536B] hover:text-white'
                          }`}
                        >
                          <span className="font-mono text-sm font-black">{item.score}</span>
                          <span className="mt-0.5 w-full truncate text-[10px] font-semibold leading-tight">
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}

            {/* 03 · Owner & Farm Details */}
            {showSection('owner') && (
              <section className={activeTab === 'all' ? 'border-t border-[#1C3A4A] pt-6' : ''}>
                <SectionBar
                  step="03"
                  icon={MapPin}
                  title="Owner & farm location"
                  subtitle="Farmer contact details for farm visits, herd grouping, and status alerts."
                />

                {/* 1-Click Returning Owner Autofill */}
                {savedOwners.length > 0 && (
                  <div className="mt-4 rounded-xl border border-[#1C3A4A] bg-[#042230] p-3.5">
                    <p className="text-[11px] font-bold text-[#67E8F9]">
                      Quick-fill from existing clients on your roster
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {savedOwners.slice(0, 6).map((item) => (
                        <button
                          key={`${item.owner}-${item.ownerPhone}`}
                          type="button"
                          onClick={() => handleApplySavedOwner(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C3A4A] bg-[#062E40] px-3 py-1.5 text-[11px] font-semibold text-[#B8CDD8] transition-colors hover:border-[#22D3EE]/60 hover:text-white"
                        >
                          <span>{item.owner}</span>
                          {item.farmName && (
                            <span className="text-[#7A95A3]">· {item.farmName}</span>
                          )}
                          <span className="rounded bg-[#22D3EE]/15 px-1.5 py-0.5 font-mono text-[9px] text-[#67E8F9]">
                            {item.patientCount}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Owner / farmer name <span className="text-[#FB7185]">*</span>
                    <input
                      required
                      maxLength={120}
                      value={owner}
                      onChange={(e) => setOwner(e.target.value)}
                      placeholder="e.g. Samuel Kipchoge"
                      className={inputClass}
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Contact phone <span className="text-[#FB7185]">*</span>
                    <input
                      required
                      type="tel"
                      maxLength={40}
                      value={ownerPhone}
                      onChange={(e) => setOwnerPhone(e.target.value)}
                      placeholder="+254 7XX XXX XXX"
                      className={inputClass}
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Farm / ranch name
                    <input
                      maxLength={120}
                      value={farmName}
                      onChange={(e) => setFarmName(e.target.value)}
                      placeholder="e.g. Green Valley Dairy"
                      className={inputClass}
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Herd / pen / paddock group
                    <input
                      maxLength={80}
                      value={herdGroup}
                      onChange={(e) => setHerdGroup(e.target.value)}
                      placeholder="e.g. Milking Shed B, Isolation Pen 1"
                      className={inputClass}
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#B8CDD8] sm:col-span-2">
                    Farm location / county <span className="text-[#FB7185]">*</span>
                    <input
                      required
                      maxLength={160}
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Town, sub-county, or county (e.g. Sotik, Bomet County)"
                      className={inputClass}
                    />
                  </label>
                </div>
              </section>
            )}

            {/* 04 · Clinical Care Plan, Medications, Withdrawal & Immunizations */}
            {showSection('care') && (
              <section className={activeTab === 'all' ? 'border-t border-[#1C3A4A] pt-6' : ''}>
                <SectionBar
                  step="04"
                  icon={Stethoscope}
                  title="Care plan, medications, withdrawal & immunizations"
                  subtitle="Working diagnosis, active prescriptions with withdrawal safety, preventive dates, and notes."
                />

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Primary diagnosis / working assessment
                    <input
                      maxLength={200}
                      value={primaryDiagnosis}
                      onChange={(e) => setPrimaryDiagnosis(e.target.value)}
                      placeholder="e.g. Sub-clinical mastitis, East Coast Fever, routine wellness"
                      className={inputClass}
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Care summary / treatment overview
                    <input
                      maxLength={240}
                      value={currentTreatment}
                      onChange={(e) => setCurrentTreatment(e.target.value)}
                      placeholder="e.g. 5-day antibiotic regimen + anti-inflammatory support"
                      className={inputClass}
                    />
                  </label>
                </div>

                {/* Structured Medication & Withdrawal Period Builder */}
                <div className="mt-4 rounded-xl border border-[#1C3A4A] bg-[#042230] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Pill className="size-4 text-[#22D3EE]" />
                      <div>
                        <p className="text-xs font-bold text-[#F0F7FA]">
                          Active medications & withdrawal tracking
                        </p>
                        <p className="text-[11px] text-[#7A95A3]">
                          Add drugs administered to automatically track milk & meat withdrawal clearance dates.
                        </p>
                      </div>
                    </div>
                    {withdrawalSummary.hasActiveWithdrawal && (
                      <span className="rounded-full border border-[#FBBF24]/45 bg-[#FBBF24]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#FCD34D]">
                        {withdrawalSummary.milkClearDate
                          ? `Milk clear: ${withdrawalSummary.milkClearDate}`
                          : ''}
                        {withdrawalSummary.milkClearDate && withdrawalSummary.meatClearDate
                          ? ' · '
                          : ''}
                        {withdrawalSummary.meatClearDate
                          ? `Meat clear: ${withdrawalSummary.meatClearDate}`
                          : ''}
                      </span>
                    )}
                  </div>

                  {medications.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {medications.map((med) => (
                        <div
                          key={med.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1C3A4A] bg-[#062E40] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-[#F0F7FA]">
                              {med.drugName}{' '}
                              <span className="font-normal text-[#67E8F9]">· {med.dosage}</span>
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#7A95A3]">
                              {med.route}
                              {med.durationDays ? ` · ${med.durationDays}d course` : ''}
                              {med.milkWithdrawalDays
                                ? ` · Milk WD: ${med.milkWithdrawalDays}d`
                                : ''}
                              {med.meatWithdrawalDays
                                ? ` · Meat WD: ${med.meatWithdrawalDays}d`
                                : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveMedication(med.id)}
                            aria-label={`Remove ${med.drugName}`}
                            className="rounded-md p-1.5 text-[#7A95A3] hover:bg-[#FB7185]/15 hover:text-[#FDA4AF]"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                    <input
                      maxLength={100}
                      value={medDrugName}
                      onChange={(e) => setMedDrugName(e.target.value)}
                      placeholder="Drug name (e.g. Oxytet 20%)"
                      className={`${compactInputClass} lg:col-span-2`}
                    />
                    <input
                      maxLength={80}
                      value={medDosage}
                      onChange={(e) => setMedDosage(e.target.value)}
                      placeholder="Dosage (e.g. 20 ml)"
                      className={compactInputClass}
                    />
                    <select
                      value={medRoute}
                      onChange={(e) => setMedRoute(e.target.value)}
                      className={compactInputClass}
                    >
                      {MEDICATION_ROUTES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="0"
                      value={medDuration}
                      onChange={(e) => setMedDuration(e.target.value)}
                      placeholder="Days"
                      title="Course duration in days"
                      className={compactInputClass}
                    />
                    <button
                      type="button"
                      disabled={!medDrugName.trim()}
                      onClick={handleAddMedication}
                      className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-[#22D3EE]/50 bg-[#22D3EE]/15 px-3 text-xs font-bold text-[#67E8F9] hover:bg-[#22D3EE]/25 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="size-3.5" /> Add Rx
                    </button>
                  </div>
                  <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                    <label className="flex items-center gap-2 text-[11px] text-[#7A95A3]">
                      <span className="shrink-0">Milk withdrawal (days):</span>
                      <input
                        type="number"
                        min="0"
                        value={medMilkWithdrawal}
                        onChange={(e) => setMedMilkWithdrawal(e.target.value)}
                        placeholder="e.g. 3"
                        className="h-8 w-24 rounded-md border border-[#1C3A4A] bg-[#071018] px-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-[11px] text-[#7A95A3]">
                      <span className="shrink-0">Meat withdrawal (days):</span>
                      <input
                        type="number"
                        min="0"
                        value={medMeatWithdrawal}
                        onChange={(e) => setMedMeatWithdrawal(e.target.value)}
                        placeholder="e.g. 14"
                        className="h-8 w-24 rounded-md border border-[#1C3A4A] bg-[#071018] px-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                      />
                    </label>
                  </div>
                </div>

                {/* Immunizations & Follow-up Schedule */}
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    <span className="inline-flex items-center gap-1.5">
                      <Syringe className="size-3.5 text-[#22D3EE]" /> Vaccination status
                    </span>
                    <select
                      value={vaccinationStatus}
                      onChange={(e) => setVaccinationStatus(e.target.value as VaccinationStatus)}
                      className={inputClass}
                    >
                      {(Object.keys(VACCINATION_STATUS_LABELS) as VaccinationStatus[]).map(
                        (key) => (
                          <option key={key} value={key}>
                            {VACCINATION_STATUS_LABELS[key]}
                          </option>
                        ),
                      )}
                    </select>
                  </label>

                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Last vaccination date
                    <input
                      type="date"
                      max={today}
                      value={lastVaccinationDate}
                      onChange={(e) => setLastVaccinationDate(e.target.value)}
                      className={inputClass}
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Next vaccination due
                    <input
                      type="date"
                      value={nextVaccinationDate}
                      onChange={(e) => setNextVaccinationDate(e.target.value)}
                      className={inputClass}
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Last deworming date
                    <input
                      type="date"
                      max={today}
                      value={lastDewormingDate}
                      onChange={(e) => setLastDewormingDate(e.target.value)}
                      className={inputClass}
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Next deworming due
                    <input
                      type="date"
                      value={nextDewormingDate}
                      onChange={(e) => setNextDewormingDate(e.target.value)}
                      className={inputClass}
                    />
                  </label>

                  <div className="block text-xs font-semibold text-[#B8CDD8]">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="size-3.5 text-[#22D3EE]" /> Next clinical follow-up
                    </span>
                    <input
                      type="date"
                      value={nextDue}
                      onChange={(e) => setNextDue(e.target.value)}
                      className={inputClass}
                    />
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {FOLLOW_UP_PRESETS.map((preset) => {
                        const target = getOffsetIsoDate(preset.days);
                        const active = nextDue === target;
                        return (
                          <button
                            key={preset.days}
                            type="button"
                            onClick={() => setNextDue(target)}
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                              active
                                ? 'border-[#22D3EE]/60 bg-[#22D3EE]/15 text-[#67E8F9]'
                                : 'border-[#1C3A4A] bg-[#042230] text-[#7A95A3] hover:text-white'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Clinical History & Notes */}
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Known allergies / drug reactions
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={allergies}
                      onChange={(e) => setAllergies(e.target.value)}
                      placeholder="Medicines, vaccines, or feed sensitivities"
                      className={textareaClass}
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#B8CDD8]">
                    Previous conditions / medical history
                    <textarea
                      rows={2}
                      maxLength={2000}
                      value={medicalHistory}
                      onChange={(e) => setMedicalHistory(e.target.value)}
                      placeholder="Prior surgeries, chronic conditions, calving history"
                      className={textareaClass}
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#B8CDD8] sm:col-span-2">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="size-3.5 text-[#22D3EE]" /> Clinical notes & farmer care instructions
                    </span>
                    <textarea
                      rows={3}
                      maxLength={3000}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Exam observations, feeding plan, isolation instructions, or withdrawal guidance for the farmer"
                      className={textareaClass}
                    />
                  </label>
                </div>

                {/* Functional Owner Alert Switch */}
                <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-[#1C3A4A] bg-[#042230] p-4">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#22D3EE]/30 bg-[#22D3EE]/10 text-[#67E8F9]">
                      <Bell className="size-4" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#F0F7FA]">
                        Keep owner informed on status updates
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#7A95A3]">
                        Flag this patient for owner status summaries and follow-up reminders.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={notifyOwner}
                    aria-label="Keep owner informed on status updates"
                    onClick={() => setNotifyOwner((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                      notifyOwner
                        ? 'border-[#22D3EE] bg-[#22D3EE]'
                        : 'border-[#26536B] bg-[#09394F]'
                    }`}
                  >
                    <span
                      className={`inline-block size-4 rounded-full bg-[#071018] transition-transform ${
                        notifyOwner ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </section>
            )}
          </div>

          {/* Sticky Footer with Readiness Status */}
          <footer className="flex shrink-0 flex-col gap-2 border-t border-[#1C3A4A] bg-[#042230]/95 px-3.5 py-2.5 backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:px-7 sm:py-3.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold ${
                  readyToSave
                    ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#6EE7B7]'
                    : 'border-[#1C3A4A] bg-[#062E40] text-[#7A95A3]'
                }`}
              >
                <span
                  className={`size-1.5 rounded-full ${
                    readyToSave ? 'bg-[#34D399]' : 'bg-[#7A95A3]'
                  }`}
                />
                {readyToSave ? 'Ready to save' : 'Complete required (*) fields'}
              </span>
              {symptoms.length > 0 && (
                <span className="text-[#7A95A3]">{symptoms.length} signs</span>
              )}
              {medications.length > 0 && (
                <span className="text-[#7A95A3]">{medications.length} Rx</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-row">
              <button
                type="button"
                onClick={onClose}
                className="min-h-10 rounded-lg border border-[#26536B] px-3 text-xs font-semibold text-[#B8CDD8] transition-colors hover:border-[#3A7596] hover:text-white sm:px-4"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-[#22D3EE] px-3 text-xs font-bold text-[#031A26] shadow-[0_0_24px_rgba(34,211,238,0.28)] transition-colors hover:bg-[#67E8F9] sm:gap-2 sm:px-5"
              >
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{isEdit ? 'Save changes' : 'Create patient'}</span>
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}

const inputClass =
  'mt-1.5 min-h-10 w-full rounded-lg border border-[#1C3A4A] bg-[#071018] px-3 text-sm font-normal text-[#F0F7FA] outline-none placeholder:text-[#56707F] focus:border-[#22D3EE] focus:ring-2 focus:ring-[#22D3EE]/15';

const compactInputClass =
  'min-h-9 w-full rounded-lg border border-[#1C3A4A] bg-[#071018] px-2.5 text-xs font-normal text-[#F0F7FA] outline-none placeholder:text-[#56707F] focus:border-[#22D3EE]';

const textareaClass =
  'mt-1.5 w-full rounded-lg border border-[#1C3A4A] bg-[#071018] px-3 py-2 text-sm font-normal text-[#F0F7FA] outline-none placeholder:text-[#56707F] focus:border-[#22D3EE] focus:ring-2 focus:ring-[#22D3EE]/15';

function SectionBar({
  step,
  icon: Icon,
  title,
  subtitle,
}: {
  step: string;
  icon: LucideIcon;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#22D3EE]/30 bg-[#22D3EE]/10 text-[#67E8F9]">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] font-bold text-[#22D3EE]">{step}</span>
          <h3 className="text-sm font-bold text-[#F0F7FA]">{title}</h3>
        </div>
        <p className="mt-0.5 text-[11px] text-[#7A95A3]">{subtitle}</p>
      </div>
    </div>
  );
}
