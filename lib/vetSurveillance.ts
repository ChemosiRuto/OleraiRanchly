import { getActiveWithdrawalSummary, getLocalIsoDate, type VetPatient } from './vetPatients';
import type { VetConsult } from '@/components/dashboard/VetRecordConsultModal';

export type DrugCategory =
  | 'Antibiotic / Antimicrobial'
  | 'Antiparasitic / Dewormer'
  | 'Vaccine / Biological'
  | 'Anti-inflammatory / Analgesic'
  | 'Acaricide / Ectoparasiticide'
  | 'Vitamin / Mineral Supplement'
  | 'Reproductive / Hormone'
  | 'Other';

export const DRUG_CATEGORIES: DrugCategory[] = [
  'Antibiotic / Antimicrobial',
  'Antiparasitic / Dewormer',
  'Vaccine / Biological',
  'Anti-inflammatory / Analgesic',
  'Acaricide / Ectoparasiticide',
  'Vitamin / Mineral Supplement',
  'Reproductive / Hormone',
  'Other',
];

export const COMMON_DISEASE_PRESETS = [
  'Clinical Mastitis',
  'East Coast Fever (ECF)',
  'Anaplasmosis',
  'Babesiosis (Redwater)',
  'Foot Rot / Lameness',
  'Foot & Mouth Disease (FMD)',
  'Lumpy Skin Disease (LSD)',
  'Contagious Caprine Pleuropneumonia (CCPP)',
  'Gastrointestinal Helminthiasis (Worms)',
  'Neonatal Calf Scours / Diarrhea',
  'Ruminal Tympany (Bloat)',
  'Milk Fever (Hypocalcemia)',
  'Brucellosis Screening',
  'Routine Preventive Vaccination',
] as const;

export const COMMON_DRUG_PRESETS: {
  name: string;
  category: DrugCategory;
  defaultRoute: string;
  milkWithdrawalDays: number;
  meatWithdrawalDays: number;
}[] = [
  { name: 'Oxytetracycline 20% LA', category: 'Antibiotic / Antimicrobial', defaultRoute: 'IM (Intramuscular)', milkWithdrawalDays: 7, meatWithdrawalDays: 28 },
  { name: 'Penicillin-Streptomycin (PenStrep)', category: 'Antibiotic / Antimicrobial', defaultRoute: 'IM (Intramuscular)', milkWithdrawalDays: 4, meatWithdrawalDays: 21 },
  { name: 'Tylosin Tartrate 20%', category: 'Antibiotic / Antimicrobial', defaultRoute: 'IM (Intramuscular)', milkWithdrawalDays: 4, meatWithdrawalDays: 21 },
  { name: 'Intramammary Mastitis Tube (Cloxacillin)', category: 'Antibiotic / Antimicrobial', defaultRoute: 'Intramammary', milkWithdrawalDays: 4, meatWithdrawalDays: 7 },
  { name: 'Buparvaquone (Butalex)', category: 'Antiparasitic / Dewormer', defaultRoute: 'IM (Intramuscular)', milkWithdrawalDays: 2, meatWithdrawalDays: 42 },
  { name: 'Ivermectin 1% Injection', category: 'Antiparasitic / Dewormer', defaultRoute: 'SC (Subcutaneous)', milkWithdrawalDays: 28, meatWithdrawalDays: 35 },
  { name: 'Albendazole 10% Drench', category: 'Antiparasitic / Dewormer', defaultRoute: 'Oral / Drench', milkWithdrawalDays: 3, meatWithdrawalDays: 14 },
  { name: 'Levamisole / Oxyclozanide', category: 'Antiparasitic / Dewormer', defaultRoute: 'Oral / Drench', milkWithdrawalDays: 3, meatWithdrawalDays: 14 },
  { name: 'Flunixin Meglumine', category: 'Anti-inflammatory / Analgesic', defaultRoute: 'IV (Intravenous)', milkWithdrawalDays: 2, meatWithdrawalDays: 14 },
  { name: 'Meloxicam 2%', category: 'Anti-inflammatory / Analgesic', defaultRoute: 'SC (Subcutaneous)', milkWithdrawalDays: 5, meatWithdrawalDays: 15 },
  { name: 'Calcium Borogluconate 40%', category: 'Vitamin / Mineral Supplement', defaultRoute: 'SC (Subcutaneous)', milkWithdrawalDays: 0, meatWithdrawalDays: 0 },
  { name: 'Multivitamin + B12 Injection', category: 'Vitamin / Mineral Supplement', defaultRoute: 'IM (Intramuscular)', milkWithdrawalDays: 0, meatWithdrawalDays: 0 },
  { name: 'FMD / LSD / Clostridial Vaccine', category: 'Vaccine / Biological', defaultRoute: 'SC (Subcutaneous)', milkWithdrawalDays: 0, meatWithdrawalDays: 21 },
  { name: 'Amitraz / Triatix Pour-on', category: 'Acaricide / Ectoparasiticide', defaultRoute: 'Topical / Pour-on', milkWithdrawalDays: 2, meatWithdrawalDays: 7 },
];

export type VetSurveillanceEntry = {
  id: string;
  date: string;
  disease: string;
  species: string;
  affectedCount: number;
  location: string;
  farmerName: string;
  drugName: string;
  drugCategory: DrugCategory;
  dosage: string;
  route: string;
  milkWithdrawalDays: number;
  meatWithdrawalDays: number;
  isContagiousAlert: boolean;
  notes: string;
  createdAt: string;
};

export type VetSurveillanceDraft = Omit<VetSurveillanceEntry, 'id' | 'createdAt'>;

const EMPTY_LOGS: VetSurveillanceEntry[] = [];
const logListeners = new Set<() => void>();
const logCache = new Map<string, { raw: string | null; data: VetSurveillanceEntry[] }>();

function storageKey(email: string): string {
  return `olerai_vet_surveillance_v1:${email.trim().toLowerCase() || 'default'}`;
}

export function getServerVetSurveillanceSnapshot(): VetSurveillanceEntry[] {
  return EMPTY_LOGS;
}

export function subscribeVetSurveillance(callback: () => void): () => void {
  logListeners.add(callback);
  if (typeof window === 'undefined') {
    return () => {
      logListeners.delete(callback);
    };
  }
  const onStorage = () => callback();
  window.addEventListener('storage', onStorage);
  return () => {
    logListeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

export function loadVetSurveillanceLogs(email: string): VetSurveillanceEntry[] {
  if (typeof window === 'undefined') return EMPTY_LOGS;
  const key = storageKey(email);
  try {
    const raw = window.localStorage.getItem(key);
    const cached = logCache.get(key);
    if (cached && cached.raw === raw) return cached.data;
    let data: VetSurveillanceEntry[] = EMPTY_LOGS;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) data = parsed as VetSurveillanceEntry[];
    }
    logCache.set(key, { raw, data });
    return data;
  } catch {
    return EMPTY_LOGS;
  }
}

export function saveVetSurveillanceLogs(email: string, entries: VetSurveillanceEntry[]): void {
  if (typeof window === 'undefined') return;
  const key = storageKey(email);
  try {
    const raw = JSON.stringify(entries);
    window.localStorage.setItem(key, raw);
    logCache.set(key, { raw, data: entries });
    logListeners.forEach((listener) => listener());
  } catch {
    // Ignore storage quota errors
  }
}

export function addVetSurveillanceEntry(
  email: string,
  draft: VetSurveillanceDraft,
): VetSurveillanceEntry {
  const created: VetSurveillanceEntry = {
    id: `SURV-${Date.now()}`,
    ...draft,
    createdAt: new Date().toISOString(),
  };
  const next = [created, ...loadVetSurveillanceLogs(email)];
  saveVetSurveillanceLogs(email, next);
  return created;
}

export function deleteVetSurveillanceEntry(email: string, id: string): void {
  const next = loadVetSurveillanceLogs(email).filter((item) => item.id !== id);
  saveVetSurveillanceLogs(email, next);
}

export function inferDrugCategory(drugName: string): DrugCategory {
  const lower = drugName.toLowerCase();
  const preset = COMMON_DRUG_PRESETS.find((p) => lower.includes(p.name.split(' ')[0].toLowerCase()));
  if (preset) return preset.category;
  if (/oxytet|penicillin|penstrep|amox|tylosin|gentamicin|enroflox|sulfa|ceftiofur|cloxacillin|antibiotic/.test(lower)) {
    return 'Antibiotic / Antimicrobial';
  }
  if (/ivermectin|albendazole|levamisole|fenbendazole|buparvaquone|butalex|deworm|drench|closantel/.test(lower)) {
    return 'Antiparasitic / Dewormer';
  }
  if (/vaccine|vax|fmd|lsd|blanthax|clostrid|rift valley|ccpp/.test(lower)) {
    return 'Vaccine / Biological';
  }
  if (/flunixin|meloxicam|dexameth|ketoprofen|analgesic|nsaid/.test(lower)) {
    return 'Anti-inflammatory / Analgesic';
  }
  if (/amitraz|triatix|cypermethrin|deltamethrin|pour-on|dip|acaricide/.test(lower)) {
    return 'Acaricide / Ectoparasiticide';
  }
  if (/calcium|multivitamin|vit|mineral|iron|phosphorus|borogluconate/.test(lower)) {
    return 'Vitamin / Mineral Supplement';
  }
  return 'Other';
}

export type DiseaseStat = {
  disease: string;
  caseCount: number;
  affectedAnimals: number;
  locations: string[];
  species: string[];
  contagiousFlag: boolean;
  lastSeen: string;
};

export type DrugStat = {
  drugName: string;
  category: DrugCategory;
  administrations: number;
  routes: string[];
  hasWithdrawalRisk: boolean;
};

export type LocationHotspot = {
  location: string;
  totalCases: number;
  topDisease: string;
  contagiousCount: number;
};

export function computeClinicalIntelligence(
  patients: VetPatient[],
  consults: VetConsult[],
  logs: VetSurveillanceEntry[],
) {
  const today = getLocalIsoDate();
  const diseaseMap = new Map<string, DiseaseStat>();
  const drugMap = new Map<string, DrugStat>();
  const symptomCounts = new Map<string, number>();
  const locationCases = new Map<string, { total: number; diseases: Map<string, number>; contagious: number }>();

  const recordDisease = (
    rawDisease: string,
    animalsCount: number,
    location: string,
    species: string,
    date: string,
    contagious: boolean,
  ) => {
    const clean = rawDisease.trim();
    if (!clean || /^healthy|^routine|^not recorded|^none/i.test(clean)) return;
    const key = clean.toLowerCase();
    const existing = diseaseMap.get(key);
    const isContagious =
      contagious ||
      /fmd|foot & mouth|foot and mouth|lumpy skin|lsd|ecf|east coast|ccpp|brucell|anthrax|rabies|contagious|quarantine/i.test(
        clean,
      );

    if (existing) {
      existing.caseCount += 1;
      existing.affectedAnimals += Math.max(1, animalsCount);
      if (location && !existing.locations.includes(location)) existing.locations.push(location);
      if (species && !existing.species.includes(species)) existing.species.push(species);
      if (isContagious) existing.contagiousFlag = true;
      if (date > existing.lastSeen) existing.lastSeen = date;
    } else {
      diseaseMap.set(key, {
        disease: clean,
        caseCount: 1,
        affectedAnimals: Math.max(1, animalsCount),
        locations: location ? [location] : [],
        species: species ? [species] : [],
        contagiousFlag: isContagious,
        lastSeen: date || today,
      });
    }

    const locKey = (location || 'Unspecified area').trim();
    const locEntry = locationCases.get(locKey) ?? { total: 0, diseases: new Map(), contagious: 0 };
    locEntry.total += Math.max(1, animalsCount);
    locEntry.diseases.set(clean, (locEntry.diseases.get(clean) ?? 0) + 1);
    if (isContagious) locEntry.contagious += 1;
    locationCases.set(locKey, locEntry);
  };

  const recordDrug = (
    rawName: string,
    category: DrugCategory | undefined,
    route: string,
    hasWithdrawal: boolean,
  ) => {
    const clean = rawName.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    const resolvedCategory = category ?? inferDrugCategory(clean);
    const existing = drugMap.get(key);
    if (existing) {
      existing.administrations += 1;
      if (route && !existing.routes.includes(route)) existing.routes.push(route);
      if (hasWithdrawal) existing.hasWithdrawalRisk = true;
    } else {
      drugMap.set(key, {
        drugName: clean,
        category: resolvedCategory,
        administrations: 1,
        routes: route ? [route] : [],
        hasWithdrawalRisk: hasWithdrawal,
      });
    }
  };

  // 1. Aggregate from Registered Patients
  let activeWithdrawalPatients = 0;
  for (const p of patients) {
    if (p.primaryDiagnosis) {
      recordDisease(
        p.primaryDiagnosis,
        1,
        p.location,
        p.species,
        p.updatedAt || today,
        p.status === 'quarantined',
      );
    }
    for (const sym of p.symptoms) {
      if (sym !== 'Routine wellness check') {
        symptomCounts.set(sym, (symptomCounts.get(sym) ?? 0) + 1);
      }
    }
    for (const med of p.medications) {
      recordDrug(
        med.drugName,
        undefined,
        med.route,
        Boolean((med.milkWithdrawalDays ?? 0) > 0 || (med.meatWithdrawalDays ?? 0) > 0),
      );
    }
    if (getActiveWithdrawalSummary(p.medications, today).hasActiveWithdrawal) {
      activeWithdrawalPatients += 1;
    }
  }

  // 2. Aggregate from Recorded Consultations
  for (const c of consults) {
    if (c.diagnosis) {
      recordDisease(c.diagnosis, 1, c.location ?? '', '', c.date || today, false);
    }
  }

  // 3. Aggregate from Dedicated Surveillance & Drug Logs
  for (const log of logs) {
    if (log.disease) {
      recordDisease(
        log.disease,
        log.affectedCount,
        log.location,
        log.species,
        log.date,
        log.isContagiousAlert,
      );
    }
    if (log.drugName) {
      recordDrug(
        log.drugName,
        log.drugCategory,
        log.route,
        log.milkWithdrawalDays > 0 || log.meatWithdrawalDays > 0,
      );
    }
  }

  const topDiseases = Array.from(diseaseMap.values()).sort(
    (a, b) => b.affectedAnimals - a.affectedAnimals || b.caseCount - a.caseCount,
  );
  const topDrugs = Array.from(drugMap.values()).sort(
    (a, b) => b.administrations - a.administrations,
  );
  const topSymptoms = Array.from(symptomCounts.entries())
    .map(([symptom, count]) => ({ symptom, count }))
    .sort((a, b) => b.count - a.count);

  const hotspots: LocationHotspot[] = Array.from(locationCases.entries())
    .map(([location, info]) => {
      let topDisease = 'General clinical case';
      let max = 0;
      info.diseases.forEach((cnt, name) => {
        if (cnt > max) {
          max = cnt;
          topDisease = name;
        }
      });
      return {
        location,
        totalCases: info.total,
        topDisease,
        contagiousCount: info.contagious,
      };
    })
    .sort((a, b) => b.totalCases - a.totalCases);

  const totalDrugUses = topDrugs.reduce((sum, d) => sum + d.administrations, 0);
  const antibioticUses = topDrugs
    .filter((d) => d.category === 'Antibiotic / Antimicrobial')
    .reduce((sum, d) => sum + d.administrations, 0);
  const antibioticSharePct = totalDrugUses > 0 ? Math.round((antibioticUses / totalDrugUses) * 100) : 0;

  const contagiousAlertsCount = topDiseases.filter((d) => d.contagiousFlag).length;

  return {
    topDiseases,
    topDrugs,
    topSymptoms,
    hotspots,
    totalDiseaseCases: topDiseases.reduce((sum, d) => sum + d.affectedAnimals, 0),
    totalDrugUses,
    antibioticSharePct,
    activeWithdrawalPatients,
    contagiousAlertsCount,
  };
}
