import type { MilkRecord } from '@/lib/records';

/**
 * Local-first storage layer for Farmer Expenses, Other Farm Income,
 * 3x-a-day Milking Sessions (Morning / Midday / Evening), and Milk Price per Litre.
 *
 * Intentionally decoupled from Supabase until cloud sync is requested.
 * All records are scoped cleanly per signed-in farmer email in `localStorage`,
 * with SSR-safe guards and schema fields pre-aligned for future Supabase migration.
 */

export type MilkingSlot = 'Morning' | 'Midday' | 'Evening';

export const MILKING_SLOTS: readonly MilkingSlot[] = ['Morning', 'Midday', 'Evening'] as const;

export const MILKING_SLOT_META: Record<
  MilkingSlot,
  { label: string; shortLabel: string; timeHint: string; color: string; bgClass: string }
> = {
  Morning: {
    label: 'Morning',
    shortLabel: 'AM',
    timeHint: '5:00 – 8:00 AM',
    color: '#22D3EE',
    bgClass: 'border-[#22D3EE]/35 bg-[#22D3EE]/12 text-[#67E8F9]',
  },
  Midday: {
    label: 'Midday',
    shortLabel: 'Noon',
    timeHint: '12:00 – 2:30 PM',
    color: '#FBBF24',
    bgClass: 'border-[#FBBF24]/35 bg-[#FBBF24]/12 text-[#FCD34D]',
  },
  Evening: {
    label: 'Evening',
    shortLabel: 'PM',
    timeHint: '4:30 – 7:30 PM',
    color: '#34D399',
    bgClass: 'border-[#34D399]/35 bg-[#34D399]/12 text-[#6EE7B7]',
  },
};

export type MilkBuyerChannel =
  | 'Cooperative'
  | 'Processor (KCC / Brookside)'
  | 'Local Retail'
  | 'Hotel / Direct'
  | 'Home / Calf';

export const MILK_BUYER_CHANNELS: readonly {
  channel: MilkBuyerChannel;
  shortLabel: string;
  suggestedPriceKsh: number;
}[] = [
  { channel: 'Cooperative', shortLabel: 'Co-op', suggestedPriceKsh: 50 },
  { channel: 'Processor (KCC / Brookside)', shortLabel: 'Processor', suggestedPriceKsh: 53 },
  { channel: 'Local Retail', shortLabel: 'Retail', suggestedPriceKsh: 65 },
  { channel: 'Hotel / Direct', shortLabel: 'Direct', suggestedPriceKsh: 75 },
  { channel: 'Home / Calf', shortLabel: 'Home/Calf', suggestedPriceKsh: 55 },
] as const;

export type LocalMilkEntry = {
  id: string;
  animalId: string;
  recordedOn: string; // YYYY-MM-DD (local date)
  session: MilkingSlot;
  amountLitres: number;
  pricePerLitreKsh: number;
  totalRevenueKsh: number;
  buyerChannel: MilkBuyerChannel;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  storageSource: 'local';
};

export type MergedMilkRecord = {
  id: string;
  animalId: string;
  recordedOn: string;
  session: MilkingSlot | 'Any';
  amountLitres: number;
  pricePerLitreKsh: number;
  totalRevenueKsh: number;
  buyerChannel: MilkBuyerChannel;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  storageSource: 'local' | 'account';
  hasExplicitPrice: boolean;
};

export type ExpenseCategory =
  | 'Feed & Concentrates'
  | 'Hay & Silage'
  | 'Vet & Medicine'
  | 'Minerals & Salt'
  | 'Labor & Wages'
  | 'Breeding & AI'
  | 'Water & Utilities'
  | 'Transport & Delivery'
  | 'Equipment & Repairs'
  | 'Other';

export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'Feed & Concentrates',
  'Hay & Silage',
  'Vet & Medicine',
  'Minerals & Salt',
  'Labor & Wages',
  'Breeding & AI',
  'Water & Utilities',
  'Transport & Delivery',
  'Equipment & Repairs',
  'Other',
] as const;

export const EXPENSE_CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  'Feed & Concentrates': '#FBBF24',
  'Hay & Silage': '#34D399',
  'Vet & Medicine': '#FB7185',
  'Minerals & Salt': '#22D3EE',
  'Labor & Wages': '#818CF8',
  'Breeding & AI': '#F472B6',
  'Water & Utilities': '#38BDF8',
  'Transport & Delivery': '#FB923C',
  'Equipment & Repairs': '#A78BFA',
  Other: '#94A3B8',
};

export type ExpensePaymentMethod =
  | 'M-Pesa'
  | 'Cash'
  | 'Agro-Vet Credit'
  | 'Co-op Deduction'
  | 'Bank';

export const EXPENSE_PAYMENT_METHODS: readonly ExpensePaymentMethod[] = [
  'M-Pesa',
  'Cash',
  'Agro-Vet Credit',
  'Co-op Deduction',
  'Bank',
] as const;

export type RecurringCadence = 'none' | 'weekly' | 'monthly';

export type FarmExpenseEntry = {
  id: string;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  title: string;
  quantity: number;
  unitLabel: string;
  unitCostKsh: number;
  amountKsh: number;
  paymentMethod: ExpensePaymentMethod;
  animalId: string | null;
  vendor: string | null;
  recurring: RecurringCadence;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type OtherIncomeCategory =
  | 'Livestock / Calf Sale'
  | 'Manure & Biogas'
  | 'Hay / Silage Sale'
  | 'Co-op Bonus / Dividend'
  | 'Other Farm Income';

export const OTHER_INCOME_CATEGORIES: readonly OtherIncomeCategory[] = [
  'Livestock / Calf Sale',
  'Manure & Biogas',
  'Hay / Silage Sale',
  'Co-op Bonus / Dividend',
  'Other Farm Income',
] as const;

export type OtherFarmIncomeEntry = {
  id: string;
  date: string; // YYYY-MM-DD
  category: OtherIncomeCategory;
  title: string;
  amountKsh: number;
  paymentMethod: ExpensePaymentMethod;
  animalId: string | null;
  buyerName: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MilkPricingSettings = {
  defaultPricePerLitreKsh: number;
  defaultBuyerChannel: MilkBuyerChannel;
  dailyLitresTarget: number;
  includeMedicineCostsInExpenses: boolean;
};

export type FarmerLocalLedgerState = {
  version: 1;
  pricing: MilkPricingSettings;
  localMilkEntries: LocalMilkEntry[];
  expenses: FarmExpenseEntry[];
  otherIncomes: OtherFarmIncomeEntry[];
  updatedAt: string;
};

export type QuickExpensePreset = {
  label: string;
  title: string;
  category: ExpenseCategory;
  unitLabel: string;
  suggestedUnitCostKsh: number;
  paymentMethod: ExpensePaymentMethod;
};

export const KENYA_EXPENSE_PRESETS: readonly QuickExpensePreset[] = [
  {
    label: 'Dairy Meal 70kg',
    title: 'Dairy Meal (70kg bag)',
    category: 'Feed & Concentrates',
    unitLabel: 'bag',
    suggestedUnitCostKsh: 3200,
    paymentMethod: 'M-Pesa',
  },
  {
    label: 'Boma Rhodes Hay',
    title: 'Boma Rhodes Hay Bales',
    category: 'Hay & Silage',
    unitLabel: 'bale',
    suggestedUnitCostKsh: 350,
    paymentMethod: 'Cash',
  },
  {
    label: 'Maclik Mineral',
    title: 'Maclik Super Mineral Lick (10kg)',
    category: 'Minerals & Salt',
    unitLabel: 'pack',
    suggestedUnitCostKsh: 1450,
    paymentMethod: 'M-Pesa',
  },
  {
    label: 'Vet Visit / Drugs',
    title: 'Veterinary Call & Treatment',
    category: 'Vet & Medicine',
    unitLabel: 'visit',
    suggestedUnitCostKsh: 2000,
    paymentMethod: 'M-Pesa',
  },
  {
    label: 'AI Service',
    title: 'Artificial Insemination (AI) Service',
    category: 'Breeding & AI',
    unitLabel: 'service',
    suggestedUnitCostKsh: 2500,
    paymentMethod: 'M-Pesa',
  },
  {
    label: 'Farmhand Wages',
    title: 'Monthly / Weekly Farm Labor',
    category: 'Labor & Wages',
    unitLabel: 'month',
    suggestedUnitCostKsh: 10000,
    paymentMethod: 'M-Pesa',
  },
  {
    label: 'Milk Transport',
    title: 'Milk Collection / Boda Delivery',
    category: 'Transport & Delivery',
    unitLabel: 'trip',
    suggestedUnitCostKsh: 300,
    paymentMethod: 'Cash',
  },
  {
    label: 'Water / Power',
    title: 'Chaff Cutter Fuel / Water Bill',
    category: 'Water & Utilities',
    unitLabel: 'bill',
    suggestedUnitCostKsh: 1500,
    paymentMethod: 'M-Pesa',
  },
] as const;

export const DEFAULT_MILK_PRICING: MilkPricingSettings = {
  defaultPricePerLitreKsh: 55,
  defaultBuyerChannel: 'Cooperative',
  dailyLitresTarget: 40,
  includeMedicineCostsInExpenses: true,
};

export function getLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function roundLitres(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function formatKsh(value: number, opts?: { compact?: boolean; signed?: boolean }): string {
  const safe = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : opts?.signed && safe > 0 ? '+' : '';
  if (opts?.compact) {
    if (abs >= 1_000_000) return `${sign}KSh ${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 100_000) return `${sign}KSh ${(abs / 1_000).toFixed(1)}K`;
  }
  const hasCents = Math.abs(abs - Math.round(abs)) > 0.005;
  const formatted = abs.toLocaleString('en-KE', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  });
  return `${sign}KSh ${formatted}`;
}

export function createLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function ledgerStorageKey(email: string): string {
  const normalized = (email || 'farmer').trim().toLowerCase();
  return `olerai_farmer_ledger_v1:${normalized}`;
}

export function createEmptyFarmerLedger(): FarmerLocalLedgerState {
  return {
    version: 1,
    pricing: { ...DEFAULT_MILK_PRICING },
    localMilkEntries: [],
    expenses: [],
    otherIncomes: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadFarmerLocalLedger(email: string): FarmerLocalLedgerState {
  if (typeof window === 'undefined') return createEmptyFarmerLedger();
  try {
    const raw = window.localStorage.getItem(ledgerStorageKey(email));
    if (!raw) return createEmptyFarmerLedger();
    const parsed = JSON.parse(raw) as Partial<FarmerLocalLedgerState>;
    const pricing: MilkPricingSettings = {
      defaultPricePerLitreKsh:
        typeof parsed.pricing?.defaultPricePerLitreKsh === 'number' &&
        Number.isFinite(parsed.pricing.defaultPricePerLitreKsh) &&
        parsed.pricing.defaultPricePerLitreKsh > 0
          ? roundMoney(parsed.pricing.defaultPricePerLitreKsh)
          : DEFAULT_MILK_PRICING.defaultPricePerLitreKsh,
      defaultBuyerChannel:
        parsed.pricing?.defaultBuyerChannel &&
        MILK_BUYER_CHANNELS.some((item) => item.channel === parsed.pricing?.defaultBuyerChannel)
          ? parsed.pricing.defaultBuyerChannel
          : DEFAULT_MILK_PRICING.defaultBuyerChannel,
      dailyLitresTarget:
        typeof parsed.pricing?.dailyLitresTarget === 'number' &&
        Number.isFinite(parsed.pricing.dailyLitresTarget) &&
        parsed.pricing.dailyLitresTarget >= 0
          ? roundLitres(parsed.pricing.dailyLitresTarget)
          : DEFAULT_MILK_PRICING.dailyLitresTarget,
      includeMedicineCostsInExpenses:
        typeof parsed.pricing?.includeMedicineCostsInExpenses === 'boolean'
          ? parsed.pricing.includeMedicineCostsInExpenses
          : DEFAULT_MILK_PRICING.includeMedicineCostsInExpenses,
    };

    const localMilkEntries = Array.isArray(parsed.localMilkEntries)
      ? parsed.localMilkEntries.filter(
          (entry): entry is LocalMilkEntry =>
            Boolean(entry) &&
            typeof entry.id === 'string' &&
            typeof entry.animalId === 'string' &&
            typeof entry.recordedOn === 'string' &&
            typeof entry.amountLitres === 'number' &&
            entry.amountLitres > 0,
        )
      : [];

    const expenses = Array.isArray(parsed.expenses)
      ? parsed.expenses.filter(
          (entry): entry is FarmExpenseEntry =>
            Boolean(entry) &&
            typeof entry.id === 'string' &&
            typeof entry.date === 'string' &&
            typeof entry.title === 'string' &&
            typeof entry.amountKsh === 'number' &&
            entry.amountKsh >= 0,
        )
      : [];

    const otherIncomes = Array.isArray(parsed.otherIncomes)
      ? parsed.otherIncomes.filter(
          (entry): entry is OtherFarmIncomeEntry =>
            Boolean(entry) &&
            typeof entry.id === 'string' &&
            typeof entry.date === 'string' &&
            typeof entry.title === 'string' &&
            typeof entry.amountKsh === 'number' &&
            entry.amountKsh >= 0,
        )
      : [];

    return {
      version: 1,
      pricing,
      localMilkEntries,
      expenses,
      otherIncomes,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return createEmptyFarmerLedger();
  }
}

const SERVER_LEDGER_SNAPSHOT: FarmerLocalLedgerState = {
  version: 1,
  pricing: { ...DEFAULT_MILK_PRICING },
  localMilkEntries: [],
  expenses: [],
  otherIncomes: [],
  updatedAt: '1970-01-01T00:00:00.000Z',
};

const ledgerListeners = new Set<() => void>();
const ledgerCache = new Map<string, { raw: string | null; snapshot: FarmerLocalLedgerState }>();

function emitLedgerChange() {
  for (const listener of ledgerListeners) {
    listener();
  }
}

export function getServerFarmerLocalLedgerSnapshot(): FarmerLocalLedgerState {
  return SERVER_LEDGER_SNAPSHOT;
}

export function getFarmerLocalLedgerSnapshot(email: string): FarmerLocalLedgerState {
  if (typeof window === 'undefined') return SERVER_LEDGER_SNAPSHOT;
  const key = ledgerStorageKey(email);
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    raw = null;
  }
  const cached = ledgerCache.get(key);
  if (cached && cached.raw === raw) {
    return cached.snapshot;
  }
  const snapshot = raw ? loadFarmerLocalLedger(email) : SERVER_LEDGER_SNAPSHOT;
  ledgerCache.set(key, { raw, snapshot });
  return snapshot;
}

export function subscribeFarmerLocalLedger(listener: () => void): () => void {
  ledgerListeners.add(listener);
  if (typeof window === 'undefined') {
    return () => {
      ledgerListeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith('olerai_farmer_ledger_v1:')) {
      ledgerCache.clear();
      emitLedgerChange();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    ledgerListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function saveFarmerLocalLedger(email: string, state: FarmerLocalLedgerState): void {
  if (typeof window === 'undefined') return;
  const key = ledgerStorageKey(email);
  const payload: FarmerLocalLedgerState = {
    ...state,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  const serialized = JSON.stringify(payload);
  ledgerCache.set(key, { raw: serialized, snapshot: payload });
  try {
    window.localStorage.setItem(key, serialized);
  } catch {
    // Ignore storage quota or private-mode errors cleanly
  }
  emitLedgerChange();
}

/**
 * Merges legacy/account milk records with the new local 3x-a-day priced milk records
 * so every overview KPI, animal detail card, chart, and profit report stays 100% unified.
 */
export function mergeMilkRecordsWithLocal(
  accountMilkRecords: MilkRecord[],
  localMilkEntries: LocalMilkEntry[],
  defaultPricePerLitreKsh: number,
  defaultBuyerChannel: MilkBuyerChannel,
): MergedMilkRecord[] {
  const safeDefaultRate =
    Number.isFinite(defaultPricePerLitreKsh) && defaultPricePerLitreKsh > 0
      ? defaultPricePerLitreKsh
      : DEFAULT_MILK_PRICING.defaultPricePerLitreKsh;

  const localMapped: MergedMilkRecord[] = localMilkEntries.map((entry) => {
    const rate =
      Number.isFinite(entry.pricePerLitreKsh) && entry.pricePerLitreKsh > 0
        ? entry.pricePerLitreKsh
        : safeDefaultRate;
    const total =
      Number.isFinite(entry.totalRevenueKsh) && entry.totalRevenueKsh >= 0
        ? entry.totalRevenueKsh
        : roundMoney(entry.amountLitres * rate);
    return {
      id: entry.id,
      animalId: entry.animalId,
      recordedOn: entry.recordedOn,
      session: entry.session,
      amountLitres: roundLitres(entry.amountLitres),
      pricePerLitreKsh: roundMoney(rate),
      totalRevenueKsh: roundMoney(total),
      buyerChannel: entry.buyerChannel || defaultBuyerChannel,
      notes: entry.notes,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
      storageSource: 'local',
      hasExplicitPrice: true,
    };
  });

  const localIds = new Set(localMapped.map((item) => item.id));

  const accountMapped: MergedMilkRecord[] = accountMilkRecords
    .filter((entry) => !localIds.has(entry.id))
    .map((entry) => {
      const litres = roundLitres(entry.amountLitres);
      return {
        id: entry.id,
        animalId: entry.animalId,
        recordedOn: entry.recordedOn,
        session: entry.session,
        amountLitres: litres,
        pricePerLitreKsh: roundMoney(safeDefaultRate),
        totalRevenueKsh: roundMoney(litres * safeDefaultRate),
        buyerChannel: defaultBuyerChannel,
        notes: entry.notes,
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
        storageSource: 'account',
        hasExplicitPrice: false,
      };
    });

  return [...localMapped, ...accountMapped].sort((a, b) => {
    const dateDiff = b.recordedOn.localeCompare(a.recordedOn);
    if (dateDiff !== 0) return dateDiff;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function buildLocalMilkEntriesFromSessions(input: {
  animalId: string;
  recordedOn: string;
  sessions: { session: MilkingSlot; amountLitres: number }[];
  pricePerLitreKsh: number;
  buyerChannel: MilkBuyerChannel;
  notes: string | null;
}): LocalMilkEntry[] {
  const nowIso = new Date().toISOString();
  const safeRate = roundMoney(Math.max(0, input.pricePerLitreKsh));

  return input.sessions
    .filter((item) => Number.isFinite(item.amountLitres) && item.amountLitres > 0)
    .map((item) => {
      const litres = roundLitres(item.amountLitres);
      return {
        id: createLocalId('milk'),
        animalId: input.animalId,
        recordedOn: input.recordedOn,
        session: item.session,
        amountLitres: litres,
        pricePerLitreKsh: safeRate,
        totalRevenueKsh: roundMoney(litres * safeRate),
        buyerChannel: input.buyerChannel,
        notes: input.notes,
        createdAt: nowIso,
        updatedAt: nowIso,
        storageSource: 'local' as const,
      };
    });
}
