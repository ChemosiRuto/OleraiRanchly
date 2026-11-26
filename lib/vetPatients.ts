export type PatientStatus =
  | 'healthy'
  | 'under-care'
  | 'attention'
  | 'critical'
  | 'quarantined'
  | 'recovered';

export type PatientPriority = 'routine' | 'moderate' | 'high' | 'emergency';

export type VaccinationStatus = 'up-to-date' | 'due-soon' | 'overdue' | 'unknown';

export type PatientSex = 'female' | 'male' | 'neutered' | 'unknown';

export type BodyConditionScore = 1 | 2 | 3 | 4 | 5 | null;

export type HydrationStatus = 'normal' | 'mild-dehydration' | 'moderate-dehydration' | 'severe-dehydration' | 'not-assessed';

export type PatientStatusEvent = {
  id: string;
  status: PatientStatus;
  previousStatus?: PatientStatus;
  date: string;
  time: string;
  note: string;
};

export type PatientVitals = {
  temperatureC: number | null;
  heartRateBpm: number | null;
  respiratoryRateRpm: number | null;
  hydration: HydrationStatus;
};

export type PatientMedication = {
  id: string;
  drugName: string;
  dosage: string;
  route: string;
  durationDays: number | null;
  milkWithdrawalDays: number | null;
  meatWithdrawalDays: number | null;
  startDate: string;
};

export type VetPatient = {
  id: string;
  name: string;
  tag: string;
  species: string;
  breed: string;
  sex: PatientSex;
  reproductiveState: string;
  dateOfBirth: string;
  colorMarkings: string;
  photoDataUrl: string;
  weight: number | null;
  bodyConditionScore: BodyConditionScore;
  owner: string;
  ownerPhone: string;
  farmName: string;
  location: string;
  herdGroup: string;
  status: PatientStatus;
  priority: PatientPriority;
  statusUpdatedAt: string;
  statusHistory: PatientStatusEvent[];
  symptoms: string[];
  vitals: PatientVitals;
  primaryDiagnosis: string;
  currentTreatment: string;
  medications: PatientMedication[];
  vaccinationStatus: VaccinationStatus;
  lastVaccinationDate: string;
  nextVaccinationDate: string;
  lastDewormingDate: string;
  nextDewormingDate: string;
  allergies: string;
  medicalHistory: string;
  notes: string;
  lastVisit: string;
  nextDue: string;
  notifyOwner: boolean;
  createdAt: string;
  updatedAt: string;
};

export type VetPatientDraft = Omit<
  VetPatient,
  'id' | 'statusHistory' | 'statusUpdatedAt' | 'lastVisit' | 'createdAt' | 'updatedAt'
> & {
  statusNote: string;
};

export type SavedOwnerSummary = {
  owner: string;
  ownerPhone: string;
  farmName: string;
  location: string;
  herdGroup: string;
  patientCount: number;
};

export type PatientStatusMeta = {
  value: PatientStatus;
  label: string;
  shortLabel: string;
  description: string;
  guidance: string;
  defaultPriority: PatientPriority;
  urgencyRank: number;
  badgeClass: string;
  selectedClass: string;
  panelTintClass: string;
  dotClass: string;
  textClass: string;
};

export const PATIENT_STATUS_META: Record<PatientStatus, PatientStatusMeta> = {
  critical: {
    value: 'critical',
    label: 'Critical',
    shortLabel: 'Critical',
    description: 'Urgent emergency intervention or stabilization needed.',
    guidance: 'Immediate clinical intervention required. Monitor vitals closely and prioritize emergency follow-up.',
    defaultPriority: 'emergency',
    urgencyRank: 0,
    badgeClass: 'border-[#FB7185]/45 bg-[#FB7185]/15 text-[#FDA4AF]',
    selectedClass: 'border-[#FB7185]/70 bg-[#FB7185]/15 text-[#FDA4AF] ring-1 ring-[#FB7185]/35',
    panelTintClass: 'border-[#FB7185]/40 bg-[#FB7185]/[0.06]',
    dotClass: 'bg-[#FB7185]',
    textClass: 'text-[#FDA4AF]',
  },
  attention: {
    value: 'attention',
    label: 'Needs attention',
    shortLabel: 'Attention',
    description: 'Abnormal signs or overdue review; inspect soon.',
    guidance: 'Schedule prompt assessment or diagnostic check. Confirm owner instructions and watch for deterioration.',
    defaultPriority: 'high',
    urgencyRank: 1,
    badgeClass: 'border-[#FBBF24]/45 bg-[#FBBF24]/15 text-[#FCD34D]',
    selectedClass: 'border-[#FBBF24]/70 bg-[#FBBF24]/15 text-[#FCD34D] ring-1 ring-[#FBBF24]/35',
    panelTintClass: 'border-[#FBBF24]/40 bg-[#FBBF24]/[0.06]',
    dotClass: 'bg-[#FBBF24]',
    textClass: 'text-[#FCD34D]',
  },
  quarantined: {
    value: 'quarantined',
    label: 'Quarantined',
    shortLabel: 'Quarantined',
    description: 'Isolated for biosecurity or contagious illness control.',
    guidance: 'Keep separated from the main herd. Follow biosecurity protocol and record clearance before re-entry.',
    defaultPriority: 'high',
    urgencyRank: 2,
    badgeClass: 'border-[#C084FC]/45 bg-[#A855F7]/15 text-[#D8B4FE]',
    selectedClass: 'border-[#C084FC]/70 bg-[#A855F7]/15 text-[#D8B4FE] ring-1 ring-[#C084FC]/35',
    panelTintClass: 'border-[#C084FC]/40 bg-[#A855F7]/[0.06]',
    dotClass: 'bg-[#C084FC]',
    textClass: 'text-[#D8B4FE]',
  },
  'under-care': {
    value: 'under-care',
    label: 'Under care',
    shortLabel: 'Under care',
    description: 'Receiving active treatment, medication, or post-op care.',
    guidance: 'Active clinical treatment in progress. Track medication adherence, withdrawal periods, and scheduled rechecks.',
    defaultPriority: 'moderate',
    urgencyRank: 3,
    badgeClass: 'border-[#22D3EE]/45 bg-[#22D3EE]/15 text-[#67E8F9]',
    selectedClass: 'border-[#22D3EE]/70 bg-[#22D3EE]/15 text-[#67E8F9] ring-1 ring-[#22D3EE]/35',
    panelTintClass: 'border-[#22D3EE]/40 bg-[#22D3EE]/[0.06]',
    dotClass: 'bg-[#22D3EE]',
    textClass: 'text-[#67E8F9]',
  },
  recovered: {
    value: 'recovered',
    label: 'Recovered',
    shortLabel: 'Recovered',
    description: 'Completed treatment; convalescing before routine status.',
    guidance: 'Treatment completed with positive response. Confirm full recovery at next routine check.',
    defaultPriority: 'routine',
    urgencyRank: 4,
    badgeClass: 'border-[#60A5FA]/45 bg-[#60A5FA]/15 text-[#93C5FD]',
    selectedClass: 'border-[#60A5FA]/70 bg-[#60A5FA]/15 text-[#93C5FD] ring-1 ring-[#60A5FA]/35',
    panelTintClass: 'border-[#60A5FA]/40 bg-[#60A5FA]/[0.06]',
    dotClass: 'bg-[#60A5FA]',
    textClass: 'text-[#93C5FD]',
  },
  healthy: {
    value: 'healthy',
    label: 'Healthy',
    shortLabel: 'Healthy',
    description: 'Stable clinical baseline; preventive & routine care only.',
    guidance: 'Animal is clinically stable. Maintain routine vaccinations, deworming, and periodic herd wellness checks.',
    defaultPriority: 'routine',
    urgencyRank: 5,
    badgeClass: 'border-[#34D399]/45 bg-[#34D399]/15 text-[#6EE7B7]',
    selectedClass: 'border-[#34D399]/70 bg-[#34D399]/15 text-[#6EE7B7] ring-1 ring-[#34D399]/35',
    panelTintClass: 'border-[#34D399]/40 bg-[#34D399]/[0.06]',
    dotClass: 'bg-[#34D399]',
    textClass: 'text-[#6EE7B7]',
  },
};

export const PATIENT_STATUS_ORDER: PatientStatus[] = [
  'healthy',
  'under-care',
  'attention',
  'critical',
  'quarantined',
  'recovered',
];

export const PATIENT_PRIORITY_META: Record<
  PatientPriority,
  { label: string; badgeClass: string }
> = {
  routine: {
    label: 'Routine',
    badgeClass: 'border-[#26536B] bg-white/[0.04] text-[#B8CDD8]',
  },
  moderate: {
    label: 'Moderate',
    badgeClass: 'border-[#22D3EE]/35 bg-[#22D3EE]/10 text-[#67E8F9]',
  },
  high: {
    label: 'High priority',
    badgeClass: 'border-[#FBBF24]/45 bg-[#FBBF24]/12 text-[#FCD34D]',
  },
  emergency: {
    label: 'Emergency',
    badgeClass: 'border-[#FB7185]/50 bg-[#FB7185]/15 text-[#FDA4AF]',
  },
};

export const HYDRATION_LABELS: Record<HydrationStatus, string> = {
  'not-assessed': 'Not assessed',
  normal: 'Normal (pink, moist)',
  'mild-dehydration': 'Mild dehydration (5–6%)',
  'moderate-dehydration': 'Moderate dehydration (7–9%)',
  'severe-dehydration': 'Severe dehydration (10%+)',
};

export const VACCINATION_STATUS_LABELS: Record<VaccinationStatus, string> = {
  'up-to-date': 'Up to date',
  'due-soon': 'Due soon',
  overdue: 'Overdue',
  unknown: 'Unknown',
};

export const CLINICAL_SYMPTOM_OPTIONS = [
  'Fever / Pyrexia',
  'Reduced milk yield',
  'Loss of appetite',
  'Mastitis / Udder swelling',
  'Lameness / Hoof issue',
  'Diarrhea / Scours',
  'Bloat / Ruminal stasis',
  'Respiratory distress / Cough',
  'Tick-borne signs',
  'Wound / Trauma',
  'Calving / Reproductive issue',
  'Weight loss / Emaciation',
  'Eye / Nasal discharge',
  'Routine wellness check',
] as const;

export const MEDICATION_ROUTES = [
  'IM (Intramuscular)',
  'IV (Intravenous)',
  'SC (Subcutaneous)',
  'Oral / Drench',
  'Intramammary',
  'Topical / Pour-on',
  'Intrauterine',
] as const;

export type ClinicalIntakeTemplate = {
  id: string;
  label: string;
  subtitle: string;
  status: PatientStatus;
  priority: PatientPriority;
  symptoms: string[];
  followUpDays: number;
  diagnosisHint: string;
  statusNote: string;
};

export const CLINICAL_INTAKE_TEMPLATES: ClinicalIntakeTemplate[] = [
  {
    id: 'routine-wellness',
    label: 'Routine wellness',
    subtitle: 'Healthy baseline & preventive care',
    status: 'healthy',
    priority: 'routine',
    symptoms: ['Routine wellness check'],
    followUpDays: 30,
    diagnosisHint: 'Routine herd wellness & preventive check',
    statusNote: 'Baseline wellness intake; clinically stable.',
  },
  {
    id: 'active-treatment',
    label: 'Active treatment',
    subtitle: 'Under care with follow-up plan',
    status: 'under-care',
    priority: 'moderate',
    symptoms: ['Fever / Pyrexia', 'Loss of appetite'],
    followUpDays: 5,
    diagnosisHint: 'Active clinical treatment initiated',
    statusNote: 'Started treatment protocol; scheduled recheck.',
  },
  {
    id: 'mastitis-case',
    label: 'Dairy mastitis',
    subtitle: 'Udder care & milk withdrawal',
    status: 'under-care',
    priority: 'high',
    symptoms: ['Mastitis / Udder swelling', 'Reduced milk yield'],
    followUpDays: 3,
    diagnosisHint: 'Clinical mastitis (quarter treatment)',
    statusNote: 'Mastitis therapy started; milk withdrawal active.',
  },
  {
    id: 'urgent-triage',
    label: 'Urgent triage',
    subtitle: 'Critical or immediate attention',
    status: 'critical',
    priority: 'emergency',
    symptoms: ['Fever / Pyrexia', 'Respiratory distress / Cough'],
    followUpDays: 1,
    diagnosisHint: 'Acute clinical presentation — urgent stabilization',
    statusNote: 'Triaged as critical; immediate stabilization required.',
  },
  {
    id: 'quarantine-intake',
    label: 'Biosecurity isolation',
    subtitle: 'Quarantined from main herd',
    status: 'quarantined',
    priority: 'high',
    symptoms: ['Eye / Nasal discharge', 'Fever / Pyrexia'],
    followUpDays: 7,
    diagnosisHint: 'Suspected contagious illness — isolated for observation',
    statusNote: 'Placed in isolation pen pending diagnostic clearance.',
  },
];

export const BODY_CONDITION_GUIDE: { score: 1 | 2 | 3 | 4 | 5; label: string; hint: string }[] = [
  { score: 1, label: 'Emaciated', hint: 'Severe fat/muscle loss' },
  { score: 2, label: 'Thin', hint: 'Ribs and spine prominent' },
  { score: 3, label: 'Ideal', hint: 'Balanced muscle & fat cover' },
  { score: 4, label: 'Overweight', hint: 'Excess fat deposits' },
  { score: 5, label: 'Obese', hint: 'Heavy fat cover; metabolic risk' },
];

export const PATIENT_SPECIES_OPTIONS = [
  'Dairy cow',
  'Beef cattle',
  'Calf',
  'Goat',
  'Sheep',
  'Pig',
  'Poultry',
  'Equine / Donkey',
  'Companion (Dog / Cat)',
  'Other',
] as const;

export const BREED_SUGGESTIONS: Record<string, string[]> = {
  'Dairy cow': ['Friesian', 'Ayrshire', 'Jersey', 'Guernsey', 'Friesian cross', 'Sahiwal cross'],
  'Beef cattle': ['Boran', 'Sahiwal', 'Zebu', 'Charolais', 'Hereford', 'Angus'],
  Calf: ['Friesian calf', 'Ayrshire calf', 'Jersey calf', 'Boran calf', 'Crossbreed'],
  Goat: ['Boer', 'Galla', 'Toggenburg', 'Saanen', 'Alpine', 'Small East African'],
  Sheep: ['Dorper', 'Red Maasai', 'Merino', 'Hampshire Down', 'Blackhead Persian'],
  Pig: ['Large White', 'Landrace', 'Duroc', 'Hampshire'],
  Poultry: ['Improved Kienyeji', 'Broiler', 'Layer (ISA Brown)', 'Kuroiler'],
  'Equine / Donkey': ['East African Donkey', 'Thoroughbred', 'Warmblood'],
  'Companion (Dog / Cat)': ['German Shepherd', 'Boerboel', 'Mixed Breed', 'Domestic Shorthair'],
};

export const REPRODUCTIVE_STATES = [
  'Not applicable',
  'Lactating',
  'Pregnant',
  'Dry / Resting',
  'Open / Ready to breed',
  'Heifer / Growing',
  'Breeding sire',
] as const;

type SpeciesVitalsReference = {
  tempMin: number;
  tempMax: number;
  hrMin: number;
  hrMax: number;
  rrMin: number;
  rrMax: number;
};

const SPECIES_VITALS_REF: Record<string, SpeciesVitalsReference> = {
  'Dairy cow': { tempMin: 38.0, tempMax: 39.3, hrMin: 48, hrMax: 84, rrMin: 26, rrMax: 50 },
  'Beef cattle': { tempMin: 38.0, tempMax: 39.3, hrMin: 48, hrMax: 84, rrMin: 26, rrMax: 50 },
  Calf: { tempMin: 38.5, tempMax: 39.5, hrMin: 80, hrMax: 120, rrMin: 24, rrMax: 50 },
  Goat: { tempMin: 38.5, tempMax: 40.0, hrMin: 70, hrMax: 90, rrMin: 15, rrMax: 30 },
  Sheep: { tempMin: 38.3, tempMax: 39.9, hrMin: 70, hrMax: 90, rrMin: 16, rrMax: 34 },
  Pig: { tempMin: 38.7, tempMax: 39.8, hrMin: 60, hrMax: 90, rrMin: 15, rrMax: 24 },
  Poultry: { tempMin: 40.6, tempMax: 41.7, hrMin: 250, hrMax: 300, rrMin: 15, rrMax: 35 },
  'Equine / Donkey': { tempMin: 37.2, tempMax: 38.3, hrMin: 28, hrMax: 48, rrMin: 10, rrMax: 20 },
  'Companion (Dog / Cat)': { tempMin: 38.0, tempMax: 39.2, hrMin: 70, hrMax: 140, rrMin: 18, rrMax: 34 },
};

export function getSpeciesVitalsReference(species: string): SpeciesVitalsReference {
  return SPECIES_VITALS_REF[species] ?? SPECIES_VITALS_REF['Dairy cow'];
}

export function evaluateTemperatureFlag(
  species: string,
  tempC: number | null,
): { state: 'normal' | 'high' | 'low'; label: string } | null {
  if (tempC === null || !Number.isFinite(tempC)) return null;
  const ref = getSpeciesVitalsReference(species);
  if (tempC > ref.tempMax) return { state: 'high', label: 'Elevated (Fever)' };
  if (tempC < ref.tempMin) return { state: 'low', label: 'Low (Hypothermia)' };
  return { state: 'normal', label: 'Within normal range' };
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const base = isoDate ? new Date(`${isoDate}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return getOffsetIsoDate(days);
  base.setDate(base.getDate() + days);
  return getLocalIsoDate(base);
}

export function getActiveWithdrawalSummary(
  medications: PatientMedication[],
  today = getLocalIsoDate(),
): {
  milkClearDate: string | null;
  meatClearDate: string | null;
  hasActiveWithdrawal: boolean;
} {
  let milkClearDate: string | null = null;
  let meatClearDate: string | null = null;

  for (const med of medications) {
    const baseDays = Math.max(0, med.durationDays ?? 0);
    if (med.milkWithdrawalDays && med.milkWithdrawalDays > 0) {
      const clear = addDaysToIsoDate(med.startDate || today, baseDays + med.milkWithdrawalDays);
      if (clear > today && (!milkClearDate || clear > milkClearDate)) {
        milkClearDate = clear;
      }
    }
    if (med.meatWithdrawalDays && med.meatWithdrawalDays > 0) {
      const clear = addDaysToIsoDate(med.startDate || today, baseDays + med.meatWithdrawalDays);
      if (clear > today && (!meatClearDate || clear > meatClearDate)) {
        meatClearDate = clear;
      }
    }
  }

  return {
    milkClearDate,
    meatClearDate,
    hasActiveWithdrawal: Boolean(milkClearDate || meatClearDate),
  };
}

export function extractSavedOwners(patients: VetPatient[]): SavedOwnerSummary[] {
  const map = new Map<string, SavedOwnerSummary>();
  for (const p of patients) {
    const key = `${p.owner.trim().toLowerCase()}|${p.ownerPhone.trim()}`;
    if (!p.owner.trim()) continue;
    const existing = map.get(key);
    if (existing) {
      existing.patientCount += 1;
    } else {
      map.set(key, {
        owner: p.owner,
        ownerPhone: p.ownerPhone,
        farmName: p.farmName,
        location: p.location,
        herdGroup: p.herdGroup,
        patientCount: 1,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.patientCount - a.patientCount);
}

export function getPatientStatusMeta(status: PatientStatus): PatientStatusMeta {
  return PATIENT_STATUS_META[status] ?? PATIENT_STATUS_META.healthy;
}

export function formatPatientAge(dateOfBirth: string): string {
  if (!dateOfBirth) return 'Not recorded';
  const dob = new Date(`${dateOfBirth}T00:00:00`);
  if (Number.isNaN(dob.getTime())) return 'Not recorded';
  const now = new Date();
  let months = (now.getFullYear() - dob.getFullYear()) * 12 + (now.getMonth() - dob.getMonth());
  if (now.getDate() < dob.getDate()) months -= 1;
  if (months < 0) return 'Not recorded';
  if (months === 0) {
    const days = Math.max(0, Math.floor((now.getTime() - dob.getTime()) / (1000 * 60 * 60 * 24)));
    return days === 1 ? '1 day' : `${days} days`;
  }
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  if (years === 0) return remMonths === 1 ? '1 mo' : `${remMonths} mos`;
  if (remMonths === 0) return years === 1 ? '1 yr' : `${years} yrs`;
  return `${years} yr${years > 1 ? 's' : ''} ${remMonths} mo${remMonths > 1 ? 's' : ''}`;
}

export function generatePatientTag(species: string): string {
  const prefixMap: Record<string, string> = {
    'Dairy cow': 'DC',
    'Beef cattle': 'BC',
    Calf: 'CF',
    Goat: 'GT',
    Sheep: 'SH',
    Pig: 'PG',
    Poultry: 'PL',
    'Equine / Donkey': 'EQ',
    'Companion (Dog / Cat)': 'CP',
  };
  const code = prefixMap[species] ?? 'PT';
  const suffix = String(Math.floor(100 + Math.random() * 900));
  return `OLR-${code}-${suffix}`;
}

export function getLocalIsoDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function getOffsetIsoDate(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return getLocalIsoDate(d);
}

export function getLocalTimeLabel(date = new Date()): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function createStatusEvent(
  status: PatientStatus,
  note: string,
  previousStatus?: PatientStatus,
): PatientStatusEvent {
  return {
    id: `ST-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    status,
    previousStatus,
    date: getLocalIsoDate(),
    time: getLocalTimeLabel(),
    note: note.trim() || (previousStatus
      ? `Status changed from ${getPatientStatusMeta(previousStatus).label} to ${getPatientStatusMeta(status).label}.`
      : `Initial status recorded as ${getPatientStatusMeta(status).label}.`),
  };
}

function storageKey(email: string): string {
  return `olerai_vet_patients_v4:${email.trim().toLowerCase() || 'default'}`;
}

function normalizePatient(raw: Partial<VetPatient>): VetPatient | null {
  if (!raw || typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;
  const status: PatientStatus = raw.status && raw.status in PATIENT_STATUS_META
    ? raw.status
    : 'under-care';
  const priority: PatientPriority = raw.priority && raw.priority in PATIENT_PRIORITY_META
    ? raw.priority
    : PATIENT_STATUS_META[status].defaultPriority;
  const today = getLocalIsoDate();
  const statusHistory = Array.isArray(raw.statusHistory) && raw.statusHistory.length > 0
    ? raw.statusHistory
    : [createStatusEvent(status, 'Patient record initialized.')];

  return {
    id: raw.id,
    name: raw.name,
    tag: raw.tag ?? 'UNASSIGNED',
    species: raw.species ?? 'Dairy cow',
    breed: raw.breed ?? 'Not recorded',
    sex: raw.sex ?? 'unknown',
    reproductiveState: raw.reproductiveState ?? 'Not applicable',
    dateOfBirth: raw.dateOfBirth ?? '',
    colorMarkings: raw.colorMarkings ?? '',
    photoDataUrl: typeof raw.photoDataUrl === 'string' ? raw.photoDataUrl : '',
    weight: typeof raw.weight === 'number' && Number.isFinite(raw.weight) ? raw.weight : null,
    bodyConditionScore:
      raw.bodyConditionScore && [1, 2, 3, 4, 5].includes(raw.bodyConditionScore)
        ? raw.bodyConditionScore
        : null,
    owner: raw.owner ?? 'Unknown owner',
    ownerPhone: raw.ownerPhone ?? '',
    farmName: raw.farmName ?? '',
    location: raw.location ?? '',
    herdGroup: raw.herdGroup ?? '',
    status,
    priority,
    statusUpdatedAt: raw.statusUpdatedAt ?? today,
    statusHistory,
    symptoms: Array.isArray(raw.symptoms)
      ? raw.symptoms.filter((item): item is string => typeof item === 'string')
      : [],
    vitals: {
      temperatureC: raw.vitals?.temperatureC ?? null,
      heartRateBpm: raw.vitals?.heartRateBpm ?? null,
      respiratoryRateRpm: raw.vitals?.respiratoryRateRpm ?? null,
      hydration: raw.vitals?.hydration ?? 'not-assessed',
    },
    primaryDiagnosis: raw.primaryDiagnosis ?? '',
    currentTreatment: raw.currentTreatment ?? '',
    medications: Array.isArray(raw.medications) ? raw.medications : [],
    vaccinationStatus: raw.vaccinationStatus ?? 'unknown',
    lastVaccinationDate: raw.lastVaccinationDate ?? '',
    nextVaccinationDate: raw.nextVaccinationDate ?? '',
    lastDewormingDate: raw.lastDewormingDate ?? '',
    nextDewormingDate: raw.nextDewormingDate ?? '',
    allergies: raw.allergies ?? '',
    medicalHistory: raw.medicalHistory ?? '',
    notes: raw.notes ?? '',
    lastVisit: raw.lastVisit ?? today,
    nextDue: raw.nextDue ?? getOffsetIsoDate(7),
    notifyOwner: raw.notifyOwner ?? true,
    createdAt: raw.createdAt ?? today,
    updatedAt: raw.updatedAt ?? today,
  };
}

const EMPTY_PATIENTS: VetPatient[] = [];
const storageListeners = new Set<() => void>();
const snapshotCache = new Map<string, { raw: string | null; data: VetPatient[] }>();

export function getServerVetPatientsSnapshot(): VetPatient[] {
  return EMPTY_PATIENTS;
}

export function subscribeVetPatients(callback: () => void): () => void {
  storageListeners.add(callback);
  if (typeof window === 'undefined') {
    return () => {
      storageListeners.delete(callback);
    };
  }
  const onStorage = () => callback();
  window.addEventListener('storage', onStorage);
  return () => {
    storageListeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

export function loadStoredVetPatients(email: string): VetPatient[] {
  if (typeof window === 'undefined') return EMPTY_PATIENTS;
  const key = storageKey(email);
  try {
    const normalizedEmail = email.trim().toLowerCase() || 'default';
    window.localStorage.removeItem(`olerai_vet_patients_v2:${normalizedEmail}`);
    window.localStorage.removeItem(`olerai_vet_patients_v3:${normalizedEmail}`);
    const raw = window.localStorage.getItem(key);
    const cached = snapshotCache.get(key);
    if (cached && cached.raw === raw) return cached.data;

    let data: VetPatient[] = EMPTY_PATIENTS;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        data = parsed
          .map((item) => normalizePatient(item as Partial<VetPatient>))
          .filter((item): item is VetPatient => item !== null);
      }
    }
    snapshotCache.set(key, { raw, data });
    return data;
  } catch {
    return EMPTY_PATIENTS;
  }
}

export function saveStoredVetPatients(email: string, patients: VetPatient[]): void {
  if (typeof window === 'undefined') return;
  const key = storageKey(email);
  try {
    const raw = JSON.stringify(patients);
    window.localStorage.setItem(key, raw);
    snapshotCache.set(key, { raw, data: patients });
    storageListeners.forEach((listener) => listener());
  } catch {
    // Ignore storage quota / privacy mode errors gracefully
  }
}
