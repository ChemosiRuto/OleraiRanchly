'use client';

import { type FormEvent, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Calculator,
  Check,
  Cloud,
  CloudOff,
  Coins,
  Copy,
  Download,
  Droplets,
  Filter,
  HardDrive,
  Lightbulb,
  Milk,
  Pencil,
  PieChart,
  Plus,
  Receipt,
  Repeat,
  Scale,
  Search,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { Animal } from '@/lib/animals';
import type { MedicineRecord } from '@/lib/records';
import {
  type ExpenseCategory,
  type ExpensePaymentMethod,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_COLORS,
  EXPENSE_PAYMENT_METHODS,
  type FarmExpenseEntry,
  type FarmerLocalLedgerState,
  KENYA_EXPENSE_PRESETS,
  type LedgerCloudSyncStatus,
  type MergedMilkRecord,
  MILK_BUYER_CHANNELS,
  MILKING_SLOT_META,
  MILKING_SLOTS,
  type MilkingSlot,
  OTHER_INCOME_CATEGORIES,
  type OtherFarmIncomeEntry,
  type OtherIncomeCategory,
  type QuickExpensePreset,
  type RecurringCadence,
  createLocalId,
  formatKsh,
  getLocalIsoDate,
  roundLitres,
  roundMoney,
} from '@/lib/farmerExpensesAndMilk';

type ProfitPeriod = 'today' | '7d' | '30d' | 'month' | 'year' | 'all';
type ExpensesSubTab = 'overview' | 'expenses' | 'milk-revenue' | 'other-income';

type UnifiedExpenseRow = {
  id: string;
  date: string;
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
  origin: 'manual' | 'medicine-auto';
};

type FarmerExpensesSectionProps = {
  animals: Animal[];
  mergedMilkRecords: MergedMilkRecord[];
  medicineRecords: MedicineRecord[];
  ledger: FarmerLocalLedgerState;
  syncStatus: LedgerCloudSyncStatus;
  dateToday: string;
  onUpdatePricing: (patch: Partial<FarmerLocalLedgerState['pricing']>) => void;
  onSaveExpense: (entry: FarmExpenseEntry) => void;
  onDeleteExpense: (id: string) => void;
  onSaveOtherIncome: (entry: OtherFarmIncomeEntry) => void;
  onDeleteOtherIncome: (id: string) => void;
  onDeleteMilkEntry: (record: MergedMilkRecord) => void;
  onOpenAddMilk: (animalId?: string) => void;
  onNotify: (message: string) => void;
};

const PERIOD_OPTIONS: { id: ProfitPeriod; label: string; shortLabel: string }[] = [
  { id: 'today', label: 'Today', shortLabel: 'Today' },
  { id: '7d', label: '7 Days', shortLabel: '7D' },
  { id: '30d', label: '30 Days', shortLabel: '30D' },
  { id: 'month', label: 'This Month', shortLabel: 'Month' },
  { id: 'year', label: 'This Year', shortLabel: 'Year' },
  { id: 'all', label: 'All Time', shortLabel: 'All' },
];

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return getLocalIsoDate(dt);
}

function getPeriodRange(period: ProfitPeriod, todayIso: string): {
  startIso: string | null;
  endIso: string;
  prevStartIso: string | null;
  prevEndIso: string | null;
  dayCount: number;
  label: string;
} {
  const [year, month] = todayIso.split('-').map(Number);
  if (period === 'today') {
    const yesterday = shiftIsoDate(todayIso, -1);
    return {
      startIso: todayIso,
      endIso: todayIso,
      prevStartIso: yesterday,
      prevEndIso: yesterday,
      dayCount: 1,
      label: 'Today',
    };
  }
  if (period === '7d') {
    const start = shiftIsoDate(todayIso, -6);
    return {
      startIso: start,
      endIso: todayIso,
      prevStartIso: shiftIsoDate(todayIso, -13),
      prevEndIso: shiftIsoDate(todayIso, -7),
      dayCount: 7,
      label: 'Last 7 days',
    };
  }
  if (period === '30d') {
    const start = shiftIsoDate(todayIso, -29);
    return {
      startIso: start,
      endIso: todayIso,
      prevStartIso: shiftIsoDate(todayIso, -59),
      prevEndIso: shiftIsoDate(todayIso, -30),
      dayCount: 30,
      label: 'Last 30 days',
    };
  }
  if (period === 'month') {
    const start = `${year}-${String(month).padStart(2, '0')}-01`;
    const dayOfMonth = Number(todayIso.split('-')[2]) || 1;
    const prevMonthEnd = new Date(year, month - 1, 0);
    const prevMonthStart = new Date(year, month - 2, 1);
    return {
      startIso: start,
      endIso: todayIso,
      prevStartIso: getLocalIsoDate(prevMonthStart),
      prevEndIso: getLocalIsoDate(prevMonthEnd),
      dayCount: Math.max(1, dayOfMonth),
      label: `${MONTH_SHORT[(month || 1) - 1]} ${year}`,
    };
  }
  if (period === 'year') {
    const start = `${year}-01-01`;
    const startDt = new Date(year, 0, 1);
    const todayDt = new Date(`${todayIso}T00:00:00`);
    const days = Math.max(1, Math.round((todayDt.getTime() - startDt.getTime()) / 86_400_000) + 1);
    return {
      startIso: start,
      endIso: todayIso,
      prevStartIso: `${year - 1}-01-01`,
      prevEndIso: `${year - 1}-12-31`,
      dayCount: days,
      label: `Year ${year}`,
    };
  }
  return {
    startIso: null,
    endIso: todayIso,
    prevStartIso: null,
    prevEndIso: null,
    dayCount: 30,
    label: 'All recorded history',
  };
}

function inDateRange(iso: string, startIso: string | null, endIso: string): boolean {
  if (!iso) return false;
  if (startIso && iso < startIso) return false;
  return iso <= endIso;
}

function downloadCsvFile(filename: string, rows: string[][]): void {
  const escape = (cell: string) =>
    /[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
  const csv = rows.map((row) => row.map((cell) => escape(cell)).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function shortDateLabel(iso: string): string {
  const dt = new Date(`${iso}T00:00:00`);
  if (!Number.isFinite(dt.getTime())) return iso;
  return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function FarmerExpensesSection({
  animals,
  mergedMilkRecords,
  medicineRecords,
  ledger,
  syncStatus,
  dateToday,
  onUpdatePricing,
  onSaveExpense,
  onDeleteExpense,
  onSaveOtherIncome,
  onDeleteOtherIncome,
  onDeleteMilkEntry,
  onOpenAddMilk,
  onNotify,
}: FarmerExpensesSectionProps) {
  const [period, setPeriod] = useState<ProfitPeriod>('30d');
  const [activeTab, setActiveTab] = useState<ExpensesSubTab>('overview');

  // Inline milk rate input state (null = stay synced with ledger default price)
  const [rateDraft, setRateDraft] = useState<string | null>(null);
  const displayedRateDraft = rateDraft ?? String(ledger.pricing.defaultPricePerLitreKsh);
  const [targetDraft, setTargetDraft] = useState(String(ledger.pricing.dailyLitresTarget));
  const [editingTarget, setEditingTarget] = useState(false);

  // Expense ledger filters
  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseCatFilter, setExpenseCatFilter] = useState<ExpenseCategory | 'All'>('All');
  const [expensePayFilter, setExpensePayFilter] = useState<ExpensePaymentMethod | 'All'>('All');

  // Milk revenue log filters
  const [milkSessionFilter, setMilkSessionFilter] = useState<MilkingSlot | 'All'>('All');
  const [milkAnimalFilter, setMilkAnimalFilter] = useState<string>('All');

  // Modals
  const [expenseModalState, setExpenseModalState] = useState<{
    open: boolean;
    editing?: FarmExpenseEntry;
    preset?: QuickExpensePreset;
  }>({ open: false });

  const [incomeModalState, setIncomeModalState] = useState<{
    open: boolean;
    editing?: OtherFarmIncomeEntry;
  }>({ open: false });

  const animalById = useMemo(
    () => new Map(animals.map((animal) => [animal.id, animal])),
    [animals],
  );

  const periodRange = useMemo(() => getPeriodRange(period, dateToday), [period, dateToday]);

  // Combine manual expenses + optional auto-imported medicine costs
  const allUnifiedExpenses = useMemo<UnifiedExpenseRow[]>(() => {
    const manual: UnifiedExpenseRow[] = ledger.expenses.map((item) => ({
      ...item,
      origin: 'manual',
    }));

    if (!ledger.pricing.includeMedicineCostsInExpenses) {
      return manual.sort((a, b) => b.date.localeCompare(a.date));
    }

    const medExpenses: UnifiedExpenseRow[] = medicineRecords
      .filter((med) => med.costKsh !== null && Number.isFinite(med.costKsh) && med.costKsh > 0)
      .map((med) => {
        const cost = roundMoney(med.costKsh ?? 0);
        return {
          id: `med-auto-${med.id}`,
          date: med.givenOn,
          category: 'Vet & Medicine',
          title: `${med.medicineName} (${med.category})`,
          quantity: 1,
          unitLabel: 'dose',
          unitCostKsh: cost,
          amountKsh: cost,
          paymentMethod: 'Cash',
          animalId: med.animalId,
          vendor: med.administeredBy || 'Treatment Log',
          recurring: 'none',
          notes: med.notes,
          origin: 'medicine-auto',
        };
      });

    return [...manual, ...medExpenses].sort((a, b) => b.date.localeCompare(a.date));
  }, [ledger.expenses, ledger.pricing.includeMedicineCostsInExpenses, medicineRecords]);

  // Period-filtered datasets
  const periodMilk = useMemo(
    () =>
      mergedMilkRecords.filter((rec) =>
        inDateRange(rec.recordedOn, periodRange.startIso, periodRange.endIso),
      ),
    [mergedMilkRecords, periodRange],
  );

  const periodExpenses = useMemo(
    () =>
      allUnifiedExpenses.filter((exp) =>
        inDateRange(exp.date, periodRange.startIso, periodRange.endIso),
      ),
    [allUnifiedExpenses, periodRange],
  );

  const periodOtherIncomes = useMemo(
    () =>
      ledger.otherIncomes.filter((inc) =>
        inDateRange(inc.date, periodRange.startIso, periodRange.endIso),
      ),
    [ledger.otherIncomes, periodRange],
  );

  // Previous period comparison for trend deltas
  const prevNetProfit = useMemo(() => {
    if (!periodRange.prevStartIso || !periodRange.prevEndIso) return null;
    const prevMilkRev = mergedMilkRecords
      .filter((rec) => inDateRange(rec.recordedOn, periodRange.prevStartIso, periodRange.prevEndIso!))
      .reduce((sum, rec) => sum + rec.totalRevenueKsh, 0);
    const prevOtherRev = ledger.otherIncomes
      .filter((inc) => inDateRange(inc.date, periodRange.prevStartIso, periodRange.prevEndIso!))
      .reduce((sum, inc) => sum + inc.amountKsh, 0);
    const prevExp = allUnifiedExpenses
      .filter((exp) => inDateRange(exp.date, periodRange.prevStartIso, periodRange.prevEndIso!))
      .reduce((sum, exp) => sum + exp.amountKsh, 0);
    if (prevMilkRev === 0 && prevOtherRev === 0 && prevExp === 0) return null;
    return roundMoney(prevMilkRev + prevOtherRev - prevExp);
  }, [allUnifiedExpenses, ledger.otherIncomes, mergedMilkRecords, periodRange]);

  // Core Financial KPIs
  const metrics = useMemo(() => {
    const totalLitres = roundLitres(periodMilk.reduce((sum, rec) => sum + rec.amountLitres, 0));
    const milkRevenueKsh = roundMoney(periodMilk.reduce((sum, rec) => sum + rec.totalRevenueKsh, 0));
    const otherIncomeKsh = roundMoney(
      periodOtherIncomes.reduce((sum, inc) => sum + inc.amountKsh, 0),
    );
    const totalRevenueKsh = roundMoney(milkRevenueKsh + otherIncomeKsh);
    const totalExpensesKsh = roundMoney(
      periodExpenses.reduce((sum, exp) => sum + exp.amountKsh, 0),
    );
    const netProfitKsh = roundMoney(totalRevenueKsh - totalExpensesKsh);
    const milkOnlyNetKsh = roundMoney(milkRevenueKsh - totalExpensesKsh);
    const marginPct = totalRevenueKsh > 0 ? roundMoney((netProfitKsh / totalRevenueKsh) * 100) : null;
    const avgPricePerLitre =
      totalLitres > 0
        ? roundMoney(milkRevenueKsh / totalLitres)
        : ledger.pricing.defaultPricePerLitreKsh;
    const costPerLitre = totalLitres > 0 ? roundMoney(totalExpensesKsh / totalLitres) : null;
    const profitPerLitre =
      costPerLitre !== null ? roundMoney(avgPricePerLitre - costPerLitre) : null;
    const breakEvenLitres =
      avgPricePerLitre > 0 ? roundLitres(totalExpensesKsh / avgPricePerLitre) : 0;
    const breakEvenPerDay =
      periodRange.dayCount > 0 ? roundLitres(breakEvenLitres / periodRange.dayCount) : 0;
    const avgDailyLitres =
      periodRange.dayCount > 0 ? roundLitres(totalLitres / periodRange.dayCount) : 0;

    // 3x Session Breakdown
    const sessions: Record<MilkingSlot, { litres: number; revenueKsh: number; count: number }> = {
      Morning: { litres: 0, revenueKsh: 0, count: 0 },
      Midday: { litres: 0, revenueKsh: 0, count: 0 },
      Evening: { litres: 0, revenueKsh: 0, count: 0 },
    };
    let legacyAnyLitres = 0;
    let legacyAnyRev = 0;

    for (const rec of periodMilk) {
      if (rec.session === 'Morning' || rec.session === 'Midday' || rec.session === 'Evening') {
        sessions[rec.session].litres = roundLitres(sessions[rec.session].litres + rec.amountLitres);
        sessions[rec.session].revenueKsh = roundMoney(
          sessions[rec.session].revenueKsh + rec.totalRevenueKsh,
        );
        sessions[rec.session].count += 1;
      } else {
        legacyAnyLitres = roundLitres(legacyAnyLitres + rec.amountLitres);
        legacyAnyRev = roundMoney(legacyAnyRev + rec.totalRevenueKsh);
      }
    }

    // Category Breakdown
    const categoryMap = new Map<ExpenseCategory, { amount: number; count: number }>();
    for (const exp of periodExpenses) {
      const prev = categoryMap.get(exp.category) ?? { amount: 0, count: 0 };
      categoryMap.set(exp.category, {
        amount: roundMoney(prev.amount + exp.amountKsh),
        count: prev.count + 1,
      });
    }
    const categoryBreakdown = [...categoryMap.entries()]
      .map(([category, info]) => ({
        category,
        amount: info.amount,
        count: info.count,
        sharePct: totalExpensesKsh > 0 ? roundMoney((info.amount / totalExpensesKsh) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    // Feed-to-Milk Efficiency Ratio (Feed + Hay + Minerals as % of Milk Revenue)
    const feedSpendKsh = roundMoney(
      (categoryMap.get('Feed & Concentrates')?.amount ?? 0) +
        (categoryMap.get('Hay & Silage')?.amount ?? 0) +
        (categoryMap.get('Minerals & Salt')?.amount ?? 0),
    );
    const feedToMilkPct =
      milkRevenueKsh > 0 ? roundMoney((feedSpendKsh / milkRevenueKsh) * 100) : null;

    // Agro-Vet Credit / Unpaid Tabs
    const creditExpensesKsh = roundMoney(
      periodExpenses
        .filter((exp) => exp.paymentMethod === 'Agro-Vet Credit')
        .reduce((sum, exp) => sum + exp.amountKsh, 0),
    );

    // Auto-linked medicine expense count/sum
    const autoMedSum = roundMoney(
      periodExpenses
        .filter((exp) => exp.origin === 'medicine-auto')
        .reduce((sum, exp) => sum + exp.amountKsh, 0),
    );

    // Today's Milk Progress vs Target
    const todayLitres = roundLitres(
      mergedMilkRecords
        .filter((rec) => rec.recordedOn === dateToday)
        .reduce((sum, rec) => sum + rec.amountLitres, 0),
    );
    const todayMilkRev = roundMoney(
      mergedMilkRecords
        .filter((rec) => rec.recordedOn === dateToday)
        .reduce((sum, rec) => sum + rec.totalRevenueKsh, 0),
    );

    return {
      totalLitres,
      milkRevenueKsh,
      otherIncomeKsh,
      totalRevenueKsh,
      totalExpensesKsh,
      netProfitKsh,
      milkOnlyNetKsh,
      marginPct,
      avgPricePerLitre,
      costPerLitre,
      profitPerLitre,
      breakEvenLitres,
      breakEvenPerDay,
      avgDailyLitres,
      sessions,
      legacyAnyLitres,
      legacyAnyRev,
      categoryBreakdown,
      feedSpendKsh,
      feedToMilkPct,
      creditExpensesKsh,
      autoMedSum,
      todayLitres,
      todayMilkRev,
    };
  }, [
    dateToday,
    ledger.pricing.defaultPricePerLitreKsh,
    mergedMilkRecords,
    periodExpenses,
    periodMilk,
    periodOtherIncomes,
    periodRange.dayCount,
  ]);

  // Revenue vs Expenses Chart Buckets
  const chartBuckets = useMemo(() => {
    type Bucket = { key: string; label: string; revenue: number; expenses: number; net: number };
    const buckets: Bucket[] = [];

    if (period === 'today') {
      // Show Morning, Midday, Evening milk revenue vs Today's total expenses split evenly or shown as comparison
      for (const slot of MILKING_SLOTS) {
        const rev = metrics.sessions[slot].revenueKsh;
        buckets.push({
          key: slot,
          label: MILKING_SLOT_META[slot].label,
          revenue: rev,
          expenses: 0,
          net: rev,
        });
      }
      buckets.push({
        key: 'today-exp',
        label: 'Expenses',
        revenue: metrics.otherIncomeKsh,
        expenses: metrics.totalExpensesKsh,
        net: roundMoney(metrics.otherIncomeKsh - metrics.totalExpensesKsh),
      });
      return buckets;
    }

    if (period === '7d') {
      for (let offset = 6; offset >= 0; offset -= 1) {
        const iso = shiftIsoDate(dateToday, -offset);
        const dt = new Date(`${iso}T00:00:00`);
        const rev = roundMoney(
          periodMilk.filter((r) => r.recordedOn === iso).reduce((s, r) => s + r.totalRevenueKsh, 0) +
            periodOtherIncomes.filter((i) => i.date === iso).reduce((s, i) => s + i.amountKsh, 0),
        );
        const exp = roundMoney(
          periodExpenses.filter((e) => e.date === iso).reduce((s, e) => s + e.amountKsh, 0),
        );
        buckets.push({
          key: iso,
          label: offset === 0 ? 'Today' : DAY_SHORT[dt.getDay()],
          revenue: rev,
          expenses: exp,
          net: roundMoney(rev - exp),
        });
      }
      return buckets;
    }

    if (period === '30d' || period === 'month') {
      // 5 buckets of 6 days each (clean mobile & desktop fit)
      for (let i = 4; i >= 0; i -= 1) {
        const end = shiftIsoDate(dateToday, -i * 6);
        const start = shiftIsoDate(end, -5);
        const rev = roundMoney(
          periodMilk
            .filter((r) => r.recordedOn >= start && r.recordedOn <= end)
            .reduce((s, r) => s + r.totalRevenueKsh, 0) +
            periodOtherIncomes
              .filter((inc) => inc.date >= start && inc.date <= end)
              .reduce((s, inc) => s + inc.amountKsh, 0),
        );
        const exp = roundMoney(
          periodExpenses
            .filter((e) => e.date >= start && e.date <= end)
            .reduce((s, e) => s + e.amountKsh, 0),
        );
        buckets.push({
          key: `${start}_${end}`,
          label: shortDateLabel(end),
          revenue: rev,
          expenses: exp,
          net: roundMoney(rev - exp),
        });
      }
      return buckets;
    }

    // Year or All: Last 6 months
    const [nowY, nowM] = dateToday.split('-').map(Number);
    for (let offset = 5; offset >= 0; offset -= 1) {
      const dt = new Date(nowY, (nowM || 1) - 1 - offset, 1);
      const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const rev = roundMoney(
        periodMilk.filter((r) => r.recordedOn.startsWith(ym)).reduce((s, r) => s + r.totalRevenueKsh, 0) +
          periodOtherIncomes.filter((inc) => inc.date.startsWith(ym)).reduce((s, inc) => s + inc.amountKsh, 0),
      );
      const exp = roundMoney(
        periodExpenses.filter((e) => e.date.startsWith(ym)).reduce((s, e) => s + e.amountKsh, 0),
      );
      buckets.push({
        key: ym,
        label: MONTH_SHORT[dt.getMonth()],
        revenue: rev,
        expenses: exp,
        net: roundMoney(rev - exp),
      });
    }
    return buckets;
  }, [dateToday, metrics, period, periodExpenses, periodMilk, periodOtherIncomes]);

  const chartMax = useMemo(() => {
    const highest = chartBuckets.reduce(
      (max, bucket) => Math.max(max, bucket.revenue, bucket.expenses),
      0,
    );
    return highest > 0 ? highest : 1000;
  }, [chartBuckets]);

  // Per-Animal Profitability Ranking
  const animalProfitability = useMemo(() => {
    const map = new Map<
      string,
      { animal: Animal; litres: number; milkRev: number; directCost: number; net: number }
    >();

    for (const animal of animals) {
      map.set(animal.id, { animal, litres: 0, milkRev: 0, directCost: 0, net: 0 });
    }

    for (const rec of periodMilk) {
      const row = map.get(rec.animalId);
      if (row) {
        row.litres = roundLitres(row.litres + rec.amountLitres);
        row.milkRev = roundMoney(row.milkRev + rec.totalRevenueKsh);
      }
    }

    for (const exp of periodExpenses) {
      if (exp.animalId) {
        const row = map.get(exp.animalId);
        if (row) {
          row.directCost = roundMoney(row.directCost + exp.amountKsh);
        }
      }
    }

    return [...map.values()]
      .filter((row) => row.litres > 0 || row.directCost > 0)
      .map((row) => ({ ...row, net: roundMoney(row.milkRev - row.directCost) }))
      .sort((a, b) => b.net - a.net)
      .slice(0, 6);
  }, [animals, periodExpenses, periodMilk]);

  // Smart Profitability Advisor Insights
  const advisorInsights = useMemo(() => {
    const list: { tone: 'emerald' | 'amber' | 'rose' | 'cyan'; title: string; detail: string }[] = [];

    if (metrics.totalLitres === 0 && metrics.totalExpensesKsh === 0) {
      list.push({
        tone: 'cyan',
        title: 'Start your Profit & Loss engine in 30 seconds',
        detail: `Set your milk buying rate above (currently ${formatKsh(ledger.pricing.defaultPricePerLitreKsh)}/L), log Morning/Midday/Evening milk, and record feed or vet costs to unlock real-time break-even and profit-per-litre analytics.`,
      });
      return list;
    }

    if (metrics.totalLitres > 0 && metrics.totalExpensesKsh > 0) {
      if (metrics.netProfitKsh >= 0) {
        list.push({
          tone: 'emerald',
          title: `Profitable unit economics (+${formatKsh(metrics.profitPerLitre ?? 0)}/L)`,
          detail: `Your milk costs ${formatKsh(metrics.costPerLitre ?? 0)}/L to produce and earns an average ${formatKsh(metrics.avgPricePerLitre)}/L. You surpassed your ${metrics.breakEvenLitres.toLocaleString('en-KE')} L break-even threshold by ${roundLitres(metrics.totalLitres - metrics.breakEvenLitres).toLocaleString('en-KE')} L.`,
        });
      } else {
        const deficitLitres = roundLitres(metrics.breakEvenLitres - metrics.totalLitres);
        list.push({
          tone: 'rose',
          title: `Expenses exceed production by ${formatKsh(Math.abs(metrics.netProfitKsh))}`,
          detail: `At ${formatKsh(metrics.avgPricePerLitre)}/L, you need ${deficitLitres.toLocaleString('en-KE')} more litres (approx. ${metrics.breakEvenPerDay} L/day) or a lower feed/vet cost to break even for ${periodRange.label.toLowerCase()}.`,
        });
      }
    }

    if (metrics.feedToMilkPct !== null && metrics.feedSpendKsh > 0) {
      if (metrics.feedToMilkPct <= 45) {
        list.push({
          tone: 'emerald',
          title: `Strong Feed-to-Milk ratio (${metrics.feedToMilkPct}%)`,
          detail: `Feed, hay & minerals take ${metrics.feedToMilkPct}% of your milk revenue — inside the top Kenyan dairy benchmark (35–45%).`,
        });
      } else if (metrics.feedToMilkPct <= 58) {
        list.push({
          tone: 'amber',
          title: `Watch Feed-to-Milk ratio (${metrics.feedToMilkPct}%)`,
          detail: `Feed costs consume ${metrics.feedToMilkPct}% of milk income. Review dairy meal rations per cow or compare bulk Agro-Vet pricing in Marketplace.`,
        });
      } else {
        list.push({
          tone: 'rose',
          title: `High Feed Cost alert (${metrics.feedToMilkPct}% of milk revenue)`,
          detail: `Feed spend (${formatKsh(metrics.feedSpendKsh)}) is over 58% of milk revenue. Check low-yielding cows in your herd leaderboard below and adjust concentrate rations.`,
        });
      }
    }

    if (metrics.sessions.Midday.litres > 0) {
      const middayShare =
        metrics.totalLitres > 0
          ? Math.round((metrics.sessions.Midday.litres / metrics.totalLitres) * 100)
          : 0;
      list.push({
        tone: 'cyan',
        title: `3× Daily Milking Lift: +${formatKsh(metrics.sessions.Midday.revenueKsh)}`,
        detail: `Midday milking added ${metrics.sessions.Midday.litres.toLocaleString('en-KE')} L (${middayShare}% of total volume) across ${metrics.sessions.Midday.count} session${metrics.sessions.Midday.count === 1 ? '' : 's'}.`,
      });
    } else if (metrics.totalLitres > 0) {
      list.push({
        tone: 'cyan',
        title: 'Try logging Midday (3×/day) milking for high-yield cows',
        detail: `High-producing Friesian/Ayrshire cows often gain 10–15% daily yield on 3× milking. At ${formatKsh(metrics.avgPricePerLitre)}/L, even +3 L/day adds ${formatKsh(3 * 30 * metrics.avgPricePerLitre)}/month.`,
      });
    }

    if (metrics.creditExpensesKsh > 0) {
      list.push({
        tone: 'amber',
        title: `Agro-Vet Credit tracked: ${formatKsh(metrics.creditExpensesKsh)}`,
        detail: `Remember to reconcile your credit tab entries with your Agro-Vet or Co-op milk check-off before month-end payout.`,
      });
    }

    return list.slice(0, 4);
  }, [ledger.pricing.defaultPricePerLitreKsh, metrics, periodRange.label]);

  // Filtered expense table rows
  const filteredExpenses = useMemo(() => {
    const q = expenseSearch.trim().toLowerCase();
    return periodExpenses.filter((exp) => {
      if (expenseCatFilter !== 'All' && exp.category !== expenseCatFilter) return false;
      if (expensePayFilter !== 'All' && exp.paymentMethod !== expensePayFilter) return false;
      if (!q) return true;
      const animal = exp.animalId ? animalById.get(exp.animalId) : null;
      return (
        exp.title.toLowerCase().includes(q) ||
        exp.category.toLowerCase().includes(q) ||
        (exp.vendor ?? '').toLowerCase().includes(q) ||
        (exp.notes ?? '').toLowerCase().includes(q) ||
        (animal?.name.toLowerCase().includes(q) ?? false) ||
        (animal?.tagNumber.toLowerCase().includes(q) ?? false)
      );
    });
  }, [animalById, expenseCatFilter, expensePayFilter, expenseSearch, periodExpenses]);

  // Filtered milk revenue log rows
  const filteredMilkLog = useMemo(() => {
    return periodMilk.filter((rec) => {
      if (milkSessionFilter !== 'All' && rec.session !== milkSessionFilter) return false;
      if (milkAnimalFilter !== 'All' && rec.animalId !== milkAnimalFilter) return false;
      return true;
    });
  }, [milkAnimalFilter, milkSessionFilter, periodMilk]);

  const handleApplyRate = () => {
    if (rateDraft === null) return;
    const parsed = Number(rateDraft);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 10_000) {
      onNotify('Enter a valid milk price per litre (e.g. KSh 55).');
      setRateDraft(null);
      return;
    }
    const clean = roundMoney(parsed);
    onUpdatePricing({ defaultPricePerLitreKsh: clean });
    setRateDraft(null);
    onNotify(`Default milk price updated to ${formatKsh(clean)}/L.`);
  };

  const handleApplyTarget = () => {
    const parsed = Number(targetDraft);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100_000) {
      setTargetDraft(String(ledger.pricing.dailyLitresTarget));
      setEditingTarget(false);
      return;
    }
    const clean = roundLitres(parsed);
    onUpdatePricing({ dailyLitresTarget: clean });
    setTargetDraft(String(clean));
    setEditingTarget(false);
    onNotify(`Daily milk target updated to ${clean} L/day.`);
  };

  const handleDuplicateExpense = (exp: UnifiedExpenseRow) => {
    const nowIso = new Date().toISOString();
    const copy: FarmExpenseEntry = {
      id: createLocalId('exp'),
      date: dateToday,
      category: exp.category,
      title: exp.title,
      quantity: exp.quantity,
      unitLabel: exp.unitLabel,
      unitCostKsh: exp.unitCostKsh,
      amountKsh: exp.amountKsh,
      paymentMethod: exp.paymentMethod,
      animalId: exp.animalId,
      vendor: exp.vendor,
      recurring: exp.recurring,
      notes: exp.notes,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onSaveExpense(copy);
    onNotify(`Repeated "${copy.title}" for today (${formatKsh(copy.amountKsh)}).`);
  };

  const handleExportStatementCsv = () => {
    const rows: string[][] = [
      ['OLERAI RANCHLY — FARM PRODUCTION PROFIT & EXPENSE STATEMENT'],
      ['Period', periodRange.label, 'Generated On', dateToday],
      [''],
      ['SUMMARY METRIC', 'VALUE'],
      ['Total Milk Produced (Litres)', String(metrics.totalLitres)],
      ['Morning Milk (L / KSh)', `${metrics.sessions.Morning.litres} L / ${metrics.sessions.Morning.revenueKsh}`],
      ['Midday Milk (L / KSh)', `${metrics.sessions.Midday.litres} L / ${metrics.sessions.Midday.revenueKsh}`],
      ['Evening Milk (L / KSh)', `${metrics.sessions.Evening.litres} L / ${metrics.sessions.Evening.revenueKsh}`],
      ['Average Milk Rate (KSh/L)', String(metrics.avgPricePerLitre)],
      ['Milk Production Value (KSh)', String(metrics.milkRevenueKsh)],
      ['Other Farm Income (KSh)', String(metrics.otherIncomeKsh)],
      ['Total Farm Revenue (KSh)', String(metrics.totalRevenueKsh)],
      ['Total Farm Expenses (KSh)', String(metrics.totalExpensesKsh)],
      ['Net Production Profit (KSh)', String(metrics.netProfitKsh)],
      ['Profit Margin (%)', metrics.marginPct !== null ? `${metrics.marginPct}%` : 'N/A'],
      ['Cost of Production per Litre (KSh/L)', metrics.costPerLitre !== null ? String(metrics.costPerLitre) : 'N/A'],
      ['Profit per Litre (KSh/L)', metrics.profitPerLitre !== null ? String(metrics.profitPerLitre) : 'N/A'],
      ['Break-Even Litres Needed', String(metrics.breakEvenLitres)],
      [''],
      ['EXPENSE LEDGER'],
      ['Date', 'Category', 'Item / Description', 'Qty', 'Unit', 'Unit Cost (KSh)', 'Total (KSh)', 'Payment Method', 'Animal', 'Vendor', 'Notes'],
      ...periodExpenses.map((e) => {
        const animal = e.animalId ? animalById.get(e.animalId) : null;
        return [
          e.date,
          e.category,
          e.title,
          String(e.quantity),
          e.unitLabel,
          String(e.unitCostKsh),
          String(e.amountKsh),
          e.paymentMethod,
          animal ? `${animal.tagNumber} ${animal.name}` : 'Whole Farm',
          e.vendor ?? '',
          e.notes ?? '',
        ];
      }),
      [''],
      ['MILK PRODUCTION & REVENUE LOG (3x DAILY)'],
      ['Date', 'Session', 'Animal', 'Litres', 'Rate (KSh/L)', 'Product Value (KSh)', 'Channel', 'Notes'],
      ...periodMilk.map((m) => {
        const animal = animalById.get(m.animalId);
        return [
          m.recordedOn,
          m.session,
          animal ? `${animal.tagNumber} ${animal.name}` : 'Animal',
          String(m.amountLitres),
          String(m.pricePerLitreKsh),
          String(m.totalRevenueKsh),
          m.buyerChannel,
          m.notes ?? '',
        ];
      }),
    ];

    downloadCsvFile(`olerai-farm-profit-expenses-${period}-${dateToday}.csv`, rows);
    onNotify('Profit & Expense statement exported (.CSV).');
  };

  const todayTargetPct =
    ledger.pricing.dailyLitresTarget > 0
      ? Math.min(100, Math.round((metrics.todayLitres / ledger.pricing.dailyLitresTarget) * 100))
      : 0;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header + Primary Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#34D399]">
              FARM / EXPENSES &amp; PRODUCTION PROFIT
            </p>
            {syncStatus === 'synced' ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/35 bg-[#34D399]/12 px-2 py-0.5 text-[9px] font-bold text-[#6EE7B7]">
                <Cloud className="size-2.5" aria-hidden="true" /> Synced to Supabase
              </span>
            ) : syncStatus === 'syncing' ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#22D3EE]/35 bg-[#22D3EE]/12 px-2 py-0.5 text-[9px] font-bold text-[#67E8F9]">
                <Cloud className="size-2.5" aria-hidden="true" /> Syncing cloud ledger…
              </span>
            ) : syncStatus === 'schema-pending' ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#FBBF24]/35 bg-[#FBBF24]/12 px-2 py-0.5 text-[9px] font-bold text-[#FDE68A]">
                <HardDrive className="size-2.5" aria-hidden="true" /> Migration pending · Saving locally
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-2 py-0.5 text-[9px] font-bold text-[#FDE68A]">
                <CloudOff className="size-2.5" aria-hidden="true" /> Offline cache · Auto-syncs when online
              </span>
            )}
          </div>
          <h1 className="mt-1 text-xl font-black tracking-tight text-[#F0F5F2] sm:text-3xl">
            Expenses &amp; Profit Command
          </h1>
          <p className="mt-1 text-xs text-[#9AA9A0] sm:text-sm">
            Compare 3× daily milk earnings against farm costs, track exact cost per litre, and protect your profit margin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setExpenseModalState({ open: true })}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#FBBF24] px-3.5 text-xs font-extrabold text-[#121006] shadow-[0_6px_18px_rgba(251,191,36,0.2)] transition-colors hover:bg-[#FCD34D]"
          >
            <Plus className="size-4" aria-hidden="true" /> Add expense
          </button>
          <button
            type="button"
            onClick={() => onOpenAddMilk()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#22D3EE] px-3.5 text-xs font-extrabold text-[#06181C] shadow-[0_6px_18px_rgba(34,211,238,0.18)] transition-colors hover:bg-[#67E8F9]"
          >
            <Milk className="size-4" aria-hidden="true" /> Log milk (3×/day)
          </button>
          <button
            type="button"
            onClick={() => setIncomeModalState({ open: true })}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#34D399]/35 bg-[#34D399]/10 px-3 text-xs font-bold text-[#6EE7B7] transition-colors hover:bg-[#34D399]/20"
          >
            <Coins className="size-3.5" aria-hidden="true" /> + Income
          </button>
          <button
            type="button"
            onClick={handleExportStatementCsv}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#2A4033] bg-[#111D18] px-3 text-xs font-semibold text-[#C4D0C9] transition-colors hover:border-[#34D399] hover:text-white"
            title="Download Profit & Expense CSV Statement"
          >
            <Download className="size-3.5" aria-hidden="true" /> CSV
          </button>
        </div>
      </div>

      {/* Live Milk Price Engine + Period Filter Strip */}
      <section
        aria-label="Milk price calculator and period selector"
        className="rounded-xl border border-[#24372D] bg-gradient-to-br from-[#111D18] via-[#101C17] to-[#0B1713] p-3.5 sm:p-4"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Milk Rate Inline Control */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#22D3EE]/30 bg-[#22D3EE]/12 text-[#67E8F9]">
              <Calculator className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
                Auto Milk Price Calculator
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <label className="inline-flex items-center gap-1.5 rounded-md border border-[#2A4033] bg-[#0B1511] px-2 py-1 text-xs font-bold text-[#E7EFEA]">
                  <span className="text-[10px] font-semibold text-[#829189]">KSh</span>
                  <input
                    type="number"
                    min="1"
                    max="10000"
                    step="0.5"
                    aria-label="Milk price per litre in KSh"
                    value={displayedRateDraft}
                    onChange={(e) => setRateDraft(e.target.value)}
                    onBlur={handleApplyRate}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleApplyRate();
                      }
                    }}
                    className="w-16 bg-transparent text-xs font-extrabold text-[#67E8F9] outline-none"
                  />
                  <span className="text-[10px] font-semibold text-[#829189]">/ litre</span>
                </label>
                <button
                  type="button"
                  onClick={handleApplyRate}
                  className="rounded-md border border-[#22D3EE]/35 bg-[#22D3EE]/12 px-2.5 py-1 text-[10px] font-bold text-[#67E8F9] transition-colors hover:bg-[#22D3EE]/25"
                >
                  Apply
                </button>
                <div className="hidden items-center gap-1 sm:flex">
                  {MILK_BUYER_CHANNELS.slice(0, 4).map((preset) => (
                    <button
                      key={preset.channel}
                      type="button"
                      onClick={() => {
                        setRateDraft(null);
                        onUpdatePricing({
                          defaultPricePerLitreKsh: preset.suggestedPriceKsh,
                          defaultBuyerChannel: preset.channel,
                        });
                        onNotify(
                          `Milk rate set to ${preset.shortLabel} (${formatKsh(preset.suggestedPriceKsh)}/L).`,
                        );
                      }}
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                        ledger.pricing.defaultPricePerLitreKsh === preset.suggestedPriceKsh
                          ? 'border-[#34D399]/50 bg-[#34D399]/15 text-[#6EE7B7]'
                          : 'border-[#24372D] bg-[#0B1511] text-[#829189] hover:text-white'
                      }`}
                    >
                      {preset.shortLabel} {preset.suggestedPriceKsh}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Period Switcher */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#24372D] bg-[#0B1511] p-1">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`rounded-md px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wide transition-colors ${
                  period === opt.id
                    ? 'bg-[#34D399]/20 text-[#6EE7B7]'
                    : 'text-[#829189] hover:text-white'
                }`}
              >
                <span className="sm:hidden">{opt.shortLabel}</span>
                <span className="hidden sm:inline">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Today's Live Target & Auto-Calc Strip */}
        <div className="mt-3 flex flex-col gap-2 border-t border-[#1F3429] pt-2.5 text-[11px] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-[#C4D0C9]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#67E8F9]">
              <Droplets className="size-3.5" aria-hidden="true" />
              Today: <strong>{metrics.todayLitres.toLocaleString('en-KE')} L</strong>
            </span>
            <span className="text-[#596A60]">×</span>
            <span>{formatKsh(ledger.pricing.defaultPricePerLitreKsh)}/L</span>
            <span className="text-[#596A60]">=</span>
            <strong className="rounded bg-[#34D399]/15 px-1.5 py-0.5 text-[#6EE7B7]">
              {formatKsh(metrics.todayMilkRev)} today
            </strong>
          </div>

          <div className="flex items-center gap-2">
            {editingTarget ? (
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={targetDraft}
                  onChange={(e) => setTargetDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleApplyTarget();
                  }}
                  className="w-16 rounded border border-[#34D399]/40 bg-[#0B1511] px-2 py-0.5 text-[11px] font-bold text-white outline-none"
                />
                <button
                  type="button"
                  onClick={handleApplyTarget}
                  className="rounded bg-[#34D399] px-2 py-0.5 text-[10px] font-bold text-[#07150F]"
                >
                  Save
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTargetDraft(String(ledger.pricing.dailyLitresTarget));
                  setEditingTarget(true);
                }}
                className="flex items-center gap-2 text-[10px] text-[#9AA9A0] hover:text-white"
                title="Click to edit daily litres goal"
              >
                <span>
                  Daily goal: <strong className="text-[#E7EFEA]">{ledger.pricing.dailyLitresTarget} L</strong> ({todayTargetPct}%)
                </span>
                <span className="h-1.5 w-20 overflow-hidden rounded-full bg-[#24372D]">
                  <span
                    className="block h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#34D399]"
                    style={{ width: `${todayTargetPct}%` }}
                  />
                </span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Executive P&L KPI Deck */}
      <section aria-label="Profit and expense key metrics" className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:w-[72%] [&>*]:shrink-0 [&>*]:snap-start sm:grid sm:grid-cols-2 sm:gap-3 sm:overflow-visible sm:pb-0 sm:[&>*]:w-auto xl:grid-cols-4">
        {/* 1. Milk Production Value */}
        <article className="rounded-xl border border-[#22D3EE]/25 bg-[#111D18] p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#67E8F9]">
              Milk Production Value
            </span>
            <span className="flex size-7 items-center justify-center rounded-lg bg-[#22D3EE]/12 text-[#67E8F9]">
              <Milk className="size-3.5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-lg font-black tracking-tight text-[#F0F5F2] sm:text-2xl">
            {formatKsh(metrics.milkRevenueKsh, { compact: true })}
          </p>
          <p className="mt-1 text-[10px] text-[#9AA9A0] sm:text-[11px]">
            <strong className="text-[#E7EFEA]">{metrics.totalLitres.toLocaleString('en-KE')} L</strong> @ avg{' '}
            {formatKsh(metrics.avgPricePerLitre)}/L
          </p>
          {metrics.otherIncomeKsh > 0 && (
            <p className="mt-0.5 text-[10px] font-semibold text-[#6EE7B7]">
              + {formatKsh(metrics.otherIncomeKsh)} other farm income
            </p>
          )}
        </article>

        {/* 2. Total Farm Expenses */}
        <article className="rounded-xl border border-[#FB7185]/25 bg-[#111D18] p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#FDA4AF]">
              Total Expenses
            </span>
            <span className="flex size-7 items-center justify-center rounded-lg bg-[#FB7185]/12 text-[#FDA4AF]">
              <Receipt className="size-3.5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-lg font-black tracking-tight text-[#F0F5F2] sm:text-2xl">
            {formatKsh(metrics.totalExpensesKsh, { compact: true })}
          </p>
          <p className="mt-1 text-[10px] text-[#9AA9A0] sm:text-[11px]">
            {periodExpenses.length} item{periodExpenses.length === 1 ? '' : 's'} in {periodRange.label}
          </p>
          {metrics.autoMedSum > 0 && (
            <p className="mt-0.5 text-[10px] text-[#FCD34D]">
              Includes {formatKsh(metrics.autoMedSum)} treatment logs
            </p>
          )}
        </article>

        {/* 3. Net Production Profit */}
        <article
          className={`rounded-xl border p-3.5 sm:p-4 ${
            metrics.netProfitKsh >= 0
              ? 'border-[#34D399]/35 bg-gradient-to-br from-[#10261D] to-[#111D18]'
              : 'border-[#FB7185]/40 bg-gradient-to-br from-[#28131A] to-[#111D18]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[10px] font-bold uppercase tracking-[0.12em] ${
                metrics.netProfitKsh >= 0 ? 'text-[#6EE7B7]' : 'text-[#FDA4AF]'
              }`}
            >
              {metrics.netProfitKsh >= 0 ? 'Net Profit' : 'Net Deficit'}
            </span>
            <span
              className={`flex size-7 items-center justify-center rounded-lg ${
                metrics.netProfitKsh >= 0
                  ? 'bg-[#34D399]/15 text-[#6EE7B7]'
                  : 'bg-[#FB7185]/15 text-[#FDA4AF]'
              }`}
            >
              {metrics.netProfitKsh >= 0 ? (
                <TrendingUp className="size-3.5" aria-hidden="true" />
              ) : (
                <TrendingDown className="size-3.5" aria-hidden="true" />
              )}
            </span>
          </div>
          <p
            className={`mt-2 text-lg font-black tracking-tight sm:text-2xl ${
              metrics.netProfitKsh >= 0 ? 'text-[#6EE7B7]' : 'text-[#FDA4AF]'
            }`}
          >
            {formatKsh(metrics.netProfitKsh, { compact: true, signed: true })}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] sm:text-[11px]">
            <span className="font-bold text-[#E7EFEA]">
              {metrics.marginPct !== null ? `${metrics.marginPct}% margin` : 'Log milk & costs'}
            </span>
            {prevNetProfit !== null && (
              <span
                className={`inline-flex items-center gap-0.5 font-semibold ${
                  metrics.netProfitKsh >= prevNetProfit ? 'text-[#34D399]' : 'text-[#FB7185]'
                }`}
              >
                {metrics.netProfitKsh >= prevNetProfit ? (
                  <ArrowUpRight className="size-3" />
                ) : (
                  <ArrowDownRight className="size-3" />
                )}
                vs prev
              </span>
            )}
          </div>
        </article>

        {/* 4. Unit Economics & Break-Even */}
        <article className="rounded-xl border border-[#FBBF24]/25 bg-[#111D18] p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#FCD34D]">
              Unit Economics / L
            </span>
            <span className="flex size-7 items-center justify-center rounded-lg bg-[#FBBF24]/12 text-[#FCD34D]">
              <Scale className="size-3.5" aria-hidden="true" />
            </span>
          </div>
          {metrics.costPerLitre !== null ? (
            <>
              <p className="mt-2 text-lg font-black tracking-tight text-[#F0F5F2] sm:text-2xl">
                {formatKsh(metrics.costPerLitre)}
                <span className="text-xs font-semibold text-[#829189]"> /L cost</span>
              </p>
              <p className="mt-1 text-[10px] sm:text-[11px]">
                <span
                  className={`font-bold ${
                    (metrics.profitPerLitre ?? 0) >= 0 ? 'text-[#6EE7B7]' : 'text-[#FDA4AF]'
                  }`}
                >
                  {formatKsh(metrics.profitPerLitre ?? 0, { signed: true })}/L profit
                </span>
                <span className="text-[#829189]"> · BE: {metrics.breakEvenLitres} L</span>
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 text-base font-black text-[#F0F5F2] sm:text-lg">
                BE: {metrics.breakEvenLitres.toLocaleString('en-KE')} L
              </p>
              <p className="mt-1 text-[10px] text-[#9AA9A0]">
                Log milk in {periodRange.label} to unlock exact cost &amp; profit per litre.
              </p>
            </>
          )}
        </article>
      </section>

      {/* Sub-Section Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#1F3429] pb-2">
        {[
          { id: 'overview' as const, label: 'Profit overview', icon: BarChart3, count: null },
          { id: 'expenses' as const, label: 'Expense ledger', icon: Receipt, count: periodExpenses.length },
          { id: 'milk-revenue' as const, label: 'Milk revenue (3×)', icon: Milk, count: periodMilk.length },
          { id: 'other-income' as const, label: 'Other income', icon: Coins, count: periodOtherIncomes.length },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                active
                  ? 'border-[#34D399]/45 bg-[#34D399]/15 text-white'
                  : 'border-[#24372D] bg-[#111D18] text-[#9AA9A0] hover:border-[#3B5546] hover:text-white'
              }`}
            >
              <Icon className={`size-3.5 ${active ? 'text-[#34D399]' : 'text-[#7A8A82]'}`} />
              <span>{tab.label}</span>
              {tab.count !== null && (
                <span className="rounded-full bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-bold text-[#D4DED8]">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PROFIT OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* Revenue vs Expenses Chart + 3x Milking Breakdown */}
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Production Revenue vs Expenses Chart */}
            <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-4 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-bold text-[#F0F5F2]">
                    <BarChart3 className="size-4 text-[#34D399]" /> Production Revenue vs. Expenses
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[#829189]">
                    {periodRange.label} · Auto-calculated milk revenue + other income against all expenses
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[10px] font-bold">
                  <span className="inline-flex items-center gap-1 text-[#67E8F9]">
                    <span className="size-2 rounded-full bg-[#22D3EE]" /> Revenue
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#FDA4AF]">
                    <span className="size-2 rounded-full bg-[#FB7185]" /> Expenses
                  </span>
                </div>
              </div>

              <div className="mt-4 grid h-48 items-end gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${chartBuckets.length}, minmax(0, 1fr))` }}>
                {chartBuckets.map((bucket) => {
                  const revH = Math.max(bucket.revenue > 0 ? 6 : 2, Math.round((bucket.revenue / chartMax) * 100));
                  const expH = Math.max(bucket.expenses > 0 ? 6 : 2, Math.round((bucket.expenses / chartMax) * 100));
                  return (
                    <div key={bucket.key} className="flex h-full flex-col justify-end gap-1.5">
                      <div className="flex flex-1 items-end justify-center gap-1 rounded-lg bg-[#0B1511]/70 px-1 pt-2">
                        <div
                          className="w-full max-w-[18px] rounded-t bg-gradient-to-t from-[#0891B2] to-[#22D3EE] transition-all"
                          style={{ height: `${revH}%` }}
                          title={`${bucket.label} Revenue: ${formatKsh(bucket.revenue)}`}
                        />
                        <div
                          className="w-full max-w-[18px] rounded-t bg-gradient-to-t from-[#BE123C] to-[#FB7185] transition-all"
                          style={{ height: `${expH}%` }}
                          title={`${bucket.label} Expenses: ${formatKsh(bucket.expenses)}`}
                        />
                      </div>
                      <div className="text-center">
                        <p className="truncate text-[10px] font-bold text-[#C4D0C9]">{bucket.label}</p>
                        <p
                          className={`truncate text-[9px] font-bold ${
                            bucket.net > 0
                              ? 'text-[#6EE7B7]'
                              : bucket.net < 0
                                ? 'text-[#FDA4AF]'
                                : 'text-[#596A60]'
                          }`}
                        >
                          {bucket.net === 0 ? '—' : formatKsh(bucket.net, { compact: true, signed: true })}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 3x Daily Milking Session Split */}
            <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#F0F5F2]">
                  <Milk className="size-4 text-[#67E8F9]" /> 3× Milking Split
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenAddMilk()}
                  className="rounded-md border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-2 py-1 text-[10px] font-bold text-[#67E8F9] hover:bg-[#22D3EE]/20"
                >
                  + Log 3×
                </button>
              </div>
              <p className="mt-0.5 text-[11px] text-[#829189]">
                Morning · Midday · Evening volume &amp; earnings
              </p>

              {/* Stacked Session Share Bar */}
              <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[#0B1511]">
                {metrics.totalLitres > 0 ? (
                  MILKING_SLOTS.map((slot) => {
                    const pct = (metrics.sessions[slot].litres / metrics.totalLitres) * 100;
                    if (pct <= 0) return null;
                    return (
                      <span
                        key={slot}
                        style={{ width: `${pct}%`, backgroundColor: MILKING_SLOT_META[slot].color }}
                        title={`${slot}: ${metrics.sessions[slot].litres} L`}
                      />
                    );
                  })
                ) : (
                  <span className="h-full w-full bg-[#24372D]" />
                )}
              </div>

              <div className="mt-3 space-y-2">
                {MILKING_SLOTS.map((slot) => {
                  const data = metrics.sessions[slot];
                  const share =
                    metrics.totalLitres > 0
                      ? Math.round((data.litres / metrics.totalLitres) * 100)
                      : 0;
                  const SlotIcon = slot === 'Morning' ? Sunrise : slot === 'Midday' ? Sun : Sunset;
                  return (
                    <div
                      key={slot}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#1F3429] bg-[#0B1511] px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex size-7 items-center justify-center rounded-md border ${MILKING_SLOT_META[slot].bgClass}`}
                        >
                          <SlotIcon className="size-3.5" aria-hidden="true" />
                        </span>
                        <div>
                          <p className="text-xs font-bold text-[#E7EFEA]">
                            {slot}{' '}
                            <span className="text-[10px] font-normal text-[#829189]">
                              ({share}%)
                            </span>
                          </p>
                          <p className="text-[10px] text-[#718178]">
                            {data.count} entry{data.count === 1 ? '' : ' entries'} · {MILKING_SLOT_META[slot].timeHint}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-xs font-extrabold text-[#F0F5F2]">
                          {data.litres.toLocaleString('en-KE')} L
                        </p>
                        <p className="text-[10px] font-bold text-[#6EE7B7]">
                          {formatKsh(data.revenueKsh)}
                        </p>
                      </div>
                    </div>
                  );
                })}
                {metrics.legacyAnyLitres > 0 && (
                  <p className="text-[10px] text-[#829189]">
                    + {metrics.legacyAnyLitres} L ({formatKsh(metrics.legacyAnyRev)}) from earlier unsplit records.
                  </p>
                )}
              </div>
            </section>
          </div>

          {/* Expense Category Breakdown + Feed Efficiency + Smart Advisor */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Expense Drivers & Feed Efficiency */}
            <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#F0F5F2]">
                  <PieChart className="size-4 text-[#FBBF24]" /> Expense Drivers &amp; Feed Efficiency
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('expenses')}
                  className="text-[11px] font-bold text-[#6EE7B7] hover:underline"
                >
                  Open ledger →
                </button>
              </div>

              {/* Feed-to-Milk Gauge */}
              <div className="mt-3 rounded-lg border border-[#24372D] bg-[#0B1511] p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#C4D0C9]">Feed-to-Milk Cost Ratio</span>
                  <span
                    className={`font-extrabold ${
                      metrics.feedToMilkPct === null
                        ? 'text-[#829189]'
                        : metrics.feedToMilkPct <= 45
                          ? 'text-[#34D399]'
                          : metrics.feedToMilkPct <= 58
                            ? 'text-[#FBBF24]'
                            : 'text-[#FB7185]'
                    }`}
                  >
                    {metrics.feedToMilkPct !== null ? `${metrics.feedToMilkPct}%` : 'N/A'}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#1C2D24]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, metrics.feedToMilkPct ?? 0)}%`,
                      backgroundColor:
                        (metrics.feedToMilkPct ?? 0) <= 45
                          ? '#34D399'
                          : (metrics.feedToMilkPct ?? 0) <= 58
                            ? '#FBBF24'
                            : '#FB7185',
                    }}
                  />
                </div>
                <p className="mt-1.5 text-[10px] text-[#829189]">
                  Feed + Hay + Minerals ({formatKsh(metrics.feedSpendKsh)}) vs Milk Revenue ({formatKsh(metrics.milkRevenueKsh)}) · Target &lt;45%
                </p>
              </div>

              {/* Category Bars */}
              <div className="mt-3 space-y-2.5">
                {metrics.categoryBreakdown.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#24372D] p-5 text-center">
                    <p className="text-xs font-semibold text-[#C4D0C9]">No expenses logged for {periodRange.label}</p>
                    <p className="mt-1 text-[11px] text-[#829189]">
                      Tap &ldquo;Add expense&rdquo; or use a Kenyan quick-preset to start tracking farm costs.
                    </p>
                  </div>
                ) : (
                  metrics.categoryBreakdown.slice(0, 6).map((row) => (
                    <div key={row.category}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-2 font-semibold text-[#E7EFEA]">
                          <span
                            className="size-2.5 rounded-full"
                            style={{ backgroundColor: EXPENSE_CATEGORY_COLORS[row.category] }}
                          />
                          {row.category}
                          <span className="text-[10px] font-normal text-[#718178]">({row.count})</span>
                        </span>
                        <span className="font-mono text-xs font-bold text-[#F0F5F2]">
                          {formatKsh(row.amount)}{' '}
                          <span className="text-[10px] font-normal text-[#829189]">({row.sharePct}%)</span>
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#0B1511]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(4, row.sharePct)}%`,
                            backgroundColor: EXPENSE_CATEGORY_COLORS[row.category],
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Smart Profitability Advisor + Per-Animal Profitability */}
            <div className="space-y-4">
              <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-4">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#F0F5F2]">
                  <Lightbulb className="size-4 text-[#F3C96A]" /> Smart Farm Profitability Advisor
                </h2>
                <div className="mt-3 space-y-2.5">
                  {advisorInsights.map((tip, idx) => {
                    const toneClasses =
                      tip.tone === 'emerald'
                        ? 'border-[#34D399]/30 bg-[#34D399]/[0.07] text-[#6EE7B7]'
                        : tip.tone === 'rose'
                          ? 'border-[#FB7185]/35 bg-[#FB7185]/[0.08] text-[#FDA4AF]'
                          : tip.tone === 'amber'
                            ? 'border-[#FBBF24]/30 bg-[#FBBF24]/[0.08] text-[#FDE68A]'
                            : 'border-[#22D3EE]/30 bg-[#22D3EE]/[0.07] text-[#67E8F9]';
                    return (
                      <div key={idx} className={`rounded-lg border p-3 ${toneClasses}`}>
                        <p className="text-xs font-extrabold">{tip.title}</p>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#D4DED8]">{tip.detail}</p>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-[#F0F5F2]">
                    <Sparkles className="size-4 text-[#34D399]" /> Per-Animal Contribution (Herd ROI)
                  </h2>
                  <span className="text-[10px] text-[#829189]">Milk rev − direct costs</span>
                </div>
                {animalProfitability.length === 0 ? (
                  <p className="mt-3 text-xs text-[#829189]">
                    Tag expenses or log milk against individual animals to rank your top profit-making cows.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-[#1F3429]">
                    {animalProfitability.map((item) => (
                      <div key={item.animal.id} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#F0F5F2]">
                            {item.animal.name}{' '}
                            <span className="font-mono text-[10px] font-normal text-[#829189]">
                              ({item.animal.tagNumber})
                            </span>
                          </p>
                          <p className="text-[10px] text-[#829189]">
                            {item.litres} L ({formatKsh(item.milkRev)}) · Direct cost {formatKsh(item.directCost)}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 font-mono text-xs font-extrabold ${
                            item.net >= 0 ? 'text-[#6EE7B7]' : 'text-[#FDA4AF]'
                          }`}
                        >
                          {formatKsh(item.net, { signed: true })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EXPENSE LEDGER */}
      {activeTab === 'expenses' && (
        <div className="space-y-4">
          {/* 1-Tap Kenyan Quick Presets */}
          <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#FCD34D]">
                1-Tap Kenyan Farm Expense Presets
              </p>
              <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-[#C4D0C9]">
                <input
                  type="checkbox"
                  checked={ledger.pricing.includeMedicineCostsInExpenses}
                  onChange={(e) => {
                    onUpdatePricing({ includeMedicineCostsInExpenses: e.target.checked });
                    onNotify(
                      e.target.checked
                        ? 'Treatment / medicine costs are now included in expenses.'
                        : 'Treatment / medicine costs excluded from expenses.',
                    );
                  }}
                  className="size-3.5 accent-[#34D399]"
                />
                Auto-include Medicine Log costs
              </label>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {KENYA_EXPENSE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setExpenseModalState({ open: true, preset })}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#2A4033] bg-[#0B1511] px-3 py-1.5 text-[11px] font-semibold text-[#D4DED8] transition-colors hover:border-[#FBBF24]/60 hover:bg-[#FBBF24]/10 hover:text-[#FDE68A]"
                >
                  <Plus className="size-3 text-[#FBBF24]" />
                  {preset.label}
                  <span className="text-[10px] text-[#718178]">~{preset.suggestedUnitCostKsh.toLocaleString('en-KE')}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Search & Filters */}
          <div className="grid gap-2 sm:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#718178]" />
              <input
                type="search"
                value={expenseSearch}
                onChange={(e) => setExpenseSearch(e.target.value)}
                placeholder="Search feed, vet, agro-vet vendor, animal…"
                className="h-10 w-full rounded-lg border border-[#2A4033] bg-[#111D18] pl-9 pr-3 text-xs text-[#F0F5F2] outline-none placeholder:text-[#596A60] focus:border-[#34D399]"
              />
            </div>
            <select
              value={expenseCatFilter}
              onChange={(e) => setExpenseCatFilter(e.target.value as ExpenseCategory | 'All')}
              aria-label="Filter expenses by category"
              className="h-10 rounded-lg border border-[#2A4033] bg-[#111D18] px-3 text-xs font-semibold text-[#E7EFEA] outline-none focus:border-[#34D399]"
            >
              <option value="All">All categories</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={expensePayFilter}
              onChange={(e) => setExpensePayFilter(e.target.value as ExpensePaymentMethod | 'All')}
              aria-label="Filter expenses by payment method"
              className="h-10 rounded-lg border border-[#2A4033] bg-[#111D18] px-3 text-xs font-semibold text-[#E7EFEA] outline-none focus:border-[#34D399]"
            >
              <option value="All">All payments</option>
              {EXPENSE_PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>

          {/* Expense Rows */}
          <section className="overflow-hidden rounded-xl border border-[#24372D] bg-[#111D18]">
            {filteredExpenses.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <Receipt className="mx-auto size-7 text-[#596A60]" />
                <h3 className="mt-3 text-sm font-bold text-[#E7EFEA]">No expenses recorded yet</h3>
                <p className="mt-1 text-xs text-[#829189]">
                  Add your dairy meal, hay, vet treatment, AI, or labor expenses to track true net profit.
                </p>
                <button
                  type="button"
                  onClick={() => setExpenseModalState({ open: true })}
                  className="mt-4 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#FBBF24] px-4 text-xs font-extrabold text-[#121006]"
                >
                  <Plus className="size-3.5" /> Record first expense
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#1F3429]">
                {filteredExpenses.map((exp) => {
                  const animal = exp.animalId ? animalById.get(exp.animalId) : null;
                  const manualOrigin = exp.origin === 'manual';
                  const rawManual = manualOrigin
                    ? ledger.expenses.find((item) => item.id === exp.id)
                    : undefined;
                  return (
                    <div
                      key={exp.id}
                      className="flex flex-col gap-2.5 px-4 py-3 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: `${EXPENSE_CATEGORY_COLORS[exp.category]}1F`,
                              color: EXPENSE_CATEGORY_COLORS[exp.category],
                            }}
                          >
                            {exp.category}
                          </span>
                          <span className="text-[11px] font-semibold text-[#829189]">{exp.date}</span>
                          <span className="rounded bg-[#0B1511] px-1.5 py-0.5 text-[10px] font-semibold text-[#9AA9A0]">
                            {exp.paymentMethod}
                          </span>
                          {exp.recurring !== 'none' && (
                            <span className="inline-flex items-center gap-1 rounded bg-[#818CF8]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#C7D2FE]">
                              <Repeat className="size-2.5" /> {exp.recurring}
                            </span>
                          )}
                          {!manualOrigin && (
                            <span className="rounded bg-[#FB7185]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#FDA4AF]">
                              Auto · Medicine log
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-sm font-bold text-[#F0F5F2]">{exp.title}</p>
                        <p className="mt-0.5 text-[11px] text-[#829189]">
                          {exp.quantity} {exp.unitLabel} × {formatKsh(exp.unitCostKsh)}
                          {exp.vendor ? ` · ${exp.vendor}` : ''}
                          {animal ? ` · Animal: ${animal.name} (${animal.tagNumber})` : ' · Whole Farm'}
                        </p>
                        {exp.notes && <p className="mt-0.5 text-[11px] text-[#718178]">{exp.notes}</p>}
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <span className="font-mono text-sm font-black text-[#FDA4AF]">
                          -{formatKsh(exp.amountKsh)}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDuplicateExpense(exp)}
                            title="Repeat this expense for today"
                            className="flex size-8 items-center justify-center rounded-md border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#34D399] hover:text-[#6EE7B7]"
                          >
                            <Copy className="size-3.5" />
                          </button>
                          {rawManual && (
                            <>
                              <button
                                type="button"
                                onClick={() => setExpenseModalState({ open: true, editing: rawManual })}
                                title="Edit expense"
                                className="flex size-8 items-center justify-center rounded-md border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#22D3EE] hover:text-[#67E8F9]"
                              >
                                <Pencil className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteExpense(rawManual.id);
                                  onNotify(`Deleted expense "${rawManual.title}".`);
                                }}
                                title="Delete expense"
                                className="flex size-8 items-center justify-center rounded-md border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#FB7185] hover:text-[#FDA4AF]"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: MILK REVENUE LOG (3x DAILY) */}
      {activeTab === 'milk-revenue' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#22D3EE]/25 bg-[#111D18] p-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Filter className="size-3.5 text-[#67E8F9]" />
              {(['All', ...MILKING_SLOTS] as const).map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setMilkSessionFilter(slot)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    milkSessionFilter === slot
                      ? 'border-[#22D3EE]/50 bg-[#22D3EE]/15 text-[#67E8F9]'
                      : 'border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:text-white'
                  }`}
                >
                  {slot}
                </button>
              ))}
              <select
                value={milkAnimalFilter}
                onChange={(e) => setMilkAnimalFilter(e.target.value)}
                aria-label="Filter milk records by animal"
                className="ml-1 h-8 rounded-lg border border-[#2A4033] bg-[#0B1511] px-2.5 text-[11px] font-semibold text-[#E7EFEA] outline-none"
              >
                <option value="All">All animals</option>
                {animals.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.tagNumber} · {a.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => onOpenAddMilk()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#22D3EE] px-3 text-xs font-extrabold text-[#06181C] hover:bg-[#67E8F9]"
            >
              <Plus className="size-3.5" /> Log Morning / Midday / Evening
            </button>
          </div>

          <section className="overflow-hidden rounded-xl border border-[#24372D] bg-[#111D18]">
            {filteredMilkLog.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <Milk className="mx-auto size-7 text-[#596A60]" />
                <h3 className="mt-3 text-sm font-bold text-[#E7EFEA]">No milk entries in {periodRange.label}</h3>
                <p className="mt-1 text-xs text-[#829189]">
                  Log Morning, Midday, and Evening milk with your price per litre to auto-calculate production value.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenAddMilk()}
                  className="mt-4 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#22D3EE] px-4 text-xs font-extrabold text-[#06181C]"
                >
                  <Plus className="size-3.5" /> Log milk now
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#1F3429]">
                {filteredMilkLog.map((rec) => {
                  const animal = animalById.get(rec.animalId);
                  const slotBadge =
                    rec.session === 'Morning' || rec.session === 'Midday' || rec.session === 'Evening'
                      ? MILKING_SLOT_META[rec.session].bgClass
                      : 'border-[#2A4033] bg-[#0B1511] text-[#9AA9A0]';
                  return (
                    <div
                      key={rec.id}
                      className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${slotBadge}`}>
                            {rec.session}
                          </span>
                          <span className="text-xs font-semibold text-[#C4D0C9]">{rec.recordedOn}</span>
                          <span className="rounded bg-[#0B1511] px-1.5 py-0.5 text-[10px] text-[#829189]">
                            {rec.buyerChannel}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-bold text-[#F0F5F2]">
                          {animal ? `${animal.name} (${animal.tagNumber})` : 'Farm animal'}
                        </p>
                        <p className="text-[11px] text-[#829189]">
                          {rec.amountLitres} L × {formatKsh(rec.pricePerLitreKsh)}/L
                          {!rec.hasExplicitPrice ? ' (current default rate)' : ''}
                          {rec.notes ? ` · ${rec.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <div className="text-right">
                          <p className="font-mono text-sm font-black text-[#6EE7B7]">
                            +{formatKsh(rec.totalRevenueKsh)}
                          </p>
                          <p className="font-mono text-[11px] font-bold text-[#67E8F9]">
                            {rec.amountLitres} L
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteMilkEntry(rec)}
                          title="Delete milk entry"
                          className="flex size-8 items-center justify-center rounded-md border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#FB7185] hover:text-[#FDA4AF]"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: OTHER FARM INCOME */}
      {activeTab === 'other-income' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#34D399]/25 bg-[#111D18] p-3.5">
            <div>
              <p className="text-xs font-bold text-[#F0F5F2]">
                Non-Milk Farm Income ({formatKsh(metrics.otherIncomeKsh)})
              </p>
              <p className="text-[11px] text-[#829189]">
                Track calf sales, manure, hay bales sold, or co-op bonuses alongside milk production.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIncomeModalState({ open: true })}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#34D399] px-3.5 text-xs font-extrabold text-[#07150F] hover:bg-[#6EE7B7]"
            >
              <Plus className="size-3.5" /> Add farm income
            </button>
          </div>

          <section className="overflow-hidden rounded-xl border border-[#24372D] bg-[#111D18]">
            {periodOtherIncomes.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <Coins className="mx-auto size-7 text-[#596A60]" />
                <h3 className="mt-3 text-sm font-bold text-[#E7EFEA]">No extra farm income in {periodRange.label}</h3>
                <p className="mt-1 text-xs text-[#829189]">
                  Milk revenue is calculated automatically. Use this tab for calf sales, manure, or co-op dividends.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#1F3429]">
                {periodOtherIncomes.map((inc) => {
                  const animal = inc.animalId ? animalById.get(inc.animalId) : null;
                  return (
                    <div
                      key={inc.id}
                      className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-[#34D399]/15 px-2 py-0.5 text-[10px] font-bold text-[#6EE7B7]">
                            {inc.category}
                          </span>
                          <span className="text-[11px] text-[#829189]">{inc.date}</span>
                          <span className="rounded bg-[#0B1511] px-1.5 py-0.5 text-[10px] text-[#9AA9A0]">
                            {inc.paymentMethod}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-bold text-[#F0F5F2]">{inc.title}</p>
                        <p className="text-[11px] text-[#829189]">
                          {inc.buyerName ? `Buyer: ${inc.buyerName} · ` : ''}
                          {animal ? `Animal: ${animal.name} (${animal.tagNumber})` : 'Whole Farm'}
                          {inc.notes ? ` · ${inc.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 sm:justify-end">
                        <span className="font-mono text-sm font-black text-[#6EE7B7]">
                          +{formatKsh(inc.amountKsh)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setIncomeModalState({ open: true, editing: inc })}
                          title="Edit income"
                          className="flex size-8 items-center justify-center rounded-md border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#34D399] hover:text-white"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteOtherIncome(inc.id);
                            onNotify(`Deleted income "${inc.title}".`);
                          }}
                          title="Delete income"
                          className="flex size-8 items-center justify-center rounded-md border border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:border-[#FB7185] hover:text-[#FDA4AF]"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ADD / EDIT EXPENSE MODAL */}
      {expenseModalState.open && (
        <ExpenseEditorModal
          animals={animals}
          dateToday={dateToday}
          editing={expenseModalState.editing}
          preset={expenseModalState.preset}
          onClose={() => setExpenseModalState({ open: false })}
          onSave={(entry) => {
            onSaveExpense(entry);
            setExpenseModalState({ open: false });
            onNotify(
              expenseModalState.editing
                ? `Updated expense "${entry.title}" (${formatKsh(entry.amountKsh)}).`
                : `Saved expense "${entry.title}" (${formatKsh(entry.amountKsh)}).`,
            );
          }}
        />
      )}

      {/* ADD / EDIT OTHER INCOME MODAL */}
      {incomeModalState.open && (
        <OtherIncomeModal
          animals={animals}
          dateToday={dateToday}
          editing={incomeModalState.editing}
          onClose={() => setIncomeModalState({ open: false })}
          onSave={(entry) => {
            onSaveOtherIncome(entry);
            setIncomeModalState({ open: false });
            onNotify(
              incomeModalState.editing
                ? `Updated income "${entry.title}" (${formatKsh(entry.amountKsh)}).`
                : `Saved income "${entry.title}" (+${formatKsh(entry.amountKsh)}).`,
            );
          }}
        />
      )}
    </div>
  );
}

function ExpenseEditorModal({
  animals,
  dateToday,
  editing,
  preset,
  onClose,
  onSave,
}: {
  animals: Animal[];
  dateToday: string;
  editing?: FarmExpenseEntry;
  preset?: QuickExpensePreset;
  onClose: () => void;
  onSave: (entry: FarmExpenseEntry) => void;
}) {
  const [category, setCategory] = useState<ExpenseCategory>(
    editing?.category ?? preset?.category ?? 'Feed & Concentrates',
  );
  const [title, setTitle] = useState(editing?.title ?? preset?.title ?? '');
  const [quantity, setQuantity] = useState(String(editing?.quantity ?? 1));
  const [unitLabel, setUnitLabel] = useState(editing?.unitLabel ?? preset?.unitLabel ?? 'unit');
  const [unitCost, setUnitCost] = useState(
    String(editing?.unitCostKsh ?? preset?.suggestedUnitCostKsh ?? ''),
  );
  const [date, setDate] = useState(editing?.date ?? dateToday);
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethod>(
    editing?.paymentMethod ?? preset?.paymentMethod ?? 'M-Pesa',
  );
  const [animalId, setAnimalId] = useState(editing?.animalId ?? '');
  const [vendor, setVendor] = useState(editing?.vendor ?? '');
  const [recurring, setRecurring] = useState<RecurringCadence>(editing?.recurring ?? 'none');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [error, setError] = useState('');

  const parsedQty = Number(quantity);
  const parsedUnitCost = Number(unitCost);
  const computedTotal =
    Number.isFinite(parsedQty) &&
    parsedQty > 0 &&
    Number.isFinite(parsedUnitCost) &&
    parsedUnitCost >= 0
      ? roundMoney(parsedQty * parsedUnitCost)
      : 0;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('Enter an expense description (e.g. Dairy Meal 70kg).');
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError('Quantity must be greater than zero.');
      return;
    }
    if (!Number.isFinite(parsedUnitCost) || parsedUnitCost <= 0) {
      setError('Enter a unit cost greater than KSh 0.');
      return;
    }
    if (!date) {
      setError('Pick the date this expense occurred.');
      return;
    }
    const nowIso = new Date().toISOString();
    onSave({
      id: editing?.id ?? createLocalId('exp'),
      date,
      category,
      title: title.trim(),
      quantity: roundLitres(parsedQty),
      unitLabel: unitLabel.trim() || 'unit',
      unitCostKsh: roundMoney(parsedUnitCost),
      amountKsh: computedTotal,
      paymentMethod,
      animalId: animalId || null,
      vendor: vendor.trim() || null,
      recurring,
      notes: notes.trim() || null,
      createdAt: editing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[95] grid place-items-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={editing ? 'Edit farm expense' : 'Add farm expense'}
        className="my-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#2A4033] bg-[#111D18] p-4 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-[#FBBF24]/15 text-[#FCD34D]">
              <Wallet className="size-5" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FCD34D]">
                EXPENSE LEDGER · CLOUD SYNC
              </p>
              <h2 className="text-lg font-bold text-[#F0F5F2]">
                {editing ? 'Edit farm expense' : 'Record farm expense'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close expense dialog"
            className="flex size-9 items-center justify-center rounded-md border border-[#2A4033] text-[#9AA9A0] hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Quick Preset Chips inside Modal */}
        {!editing && (
          <div className="mb-4 flex flex-wrap gap-1.5">
            {KENYA_EXPENSE_PRESETS.slice(0, 6).map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setCategory(item.category);
                  setTitle(item.title);
                  setUnitLabel(item.unitLabel);
                  setUnitCost(String(item.suggestedUnitCostKsh));
                  setPaymentMethod(item.paymentMethod);
                }}
                className="rounded-full border border-[#24372D] bg-[#0B1511] px-2.5 py-1 text-[10px] font-semibold text-[#C4D0C9] hover:border-[#FBBF24]/60 hover:text-[#FDE68A]"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs font-semibold text-[#E7EFEA] outline-none focus:border-[#FBBF24]"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Date
              <input
                type="date"
                value={date}
                max={dateToday}
                onChange={(e) => setDate(e.target.value)}
                required
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#E7EFEA] outline-none focus:border-[#FBBF24]"
              />
            </label>
          </div>

          <label className="block text-xs font-semibold text-[#C4D0C9]">
            Expense item / description
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="e.g. Pembe Dairy Meal 70kg, Boma Rhodes hay, AI service"
              className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#FBBF24]"
            />
          </label>

          {/* Quantity x Unit Cost Auto Calculator */}
          <div className="grid grid-cols-3 gap-2.5">
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Quantity
              <input
                type="number"
                min="0.1"
                step="0.1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-bold text-[#E7EFEA] outline-none focus:border-[#FBBF24]"
              />
            </label>
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Unit
              <input
                type="text"
                value={unitLabel}
                onChange={(e) => setUnitLabel(e.target.value)}
                placeholder="bag / bale"
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#E7EFEA] outline-none focus:border-[#FBBF24]"
              />
            </label>
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Unit Cost (KSh)
              <input
                type="number"
                min="1"
                step="0.5"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                required
                placeholder="3200"
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-bold text-[#FCD34D] outline-none placeholder:text-[#596A60] focus:border-[#FBBF24]"
              />
            </label>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#FBBF24]/30 bg-[#FBBF24]/[0.08] px-3.5 py-2.5">
            <span className="text-xs font-semibold text-[#FDE68A]">Auto-Calculated Total Expense</span>
            <strong className="font-mono text-base font-black text-[#FCD34D]">
              {formatKsh(computedTotal)}
            </strong>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Payment method
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as ExpensePaymentMethod)}
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs font-semibold text-[#E7EFEA] outline-none focus:border-[#FBBF24]"
              >
                {EXPENSE_PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Link to animal (optional)
              <select
                value={animalId}
                onChange={(e) => setAnimalId(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#E7EFEA] outline-none focus:border-[#FBBF24]"
              >
                <option value="">Whole Farm (Shared Cost)</option>
                {animals.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.tagNumber} · {a.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Agro-Vet / Supplier (optional)
              <input
                type="text"
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                placeholder="e.g. Sotik Agro-Vet"
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#FBBF24]"
              />
            </label>
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Recurring schedule
              <select
                value={recurring}
                onChange={(e) => setRecurring(e.target.value as RecurringCadence)}
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#E7EFEA] outline-none focus:border-[#FBBF24]"
              >
                <option value="none">One-time expense</option>
                <option value="weekly">Weekly recurring</option>
                <option value="monthly">Monthly recurring</option>
              </select>
            </label>
          </div>

          <label className="block text-xs font-semibold text-[#C4D0C9]">
            Notes (optional)
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Receipt code, batch details, or remarks…"
              className="mt-1.5 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 py-2 text-xs text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#FBBF24]"
            />
          </label>

          {error && (
            <p role="alert" className="flex items-center gap-2 rounded-md border border-[#FB7185]/30 bg-[#FB7185]/10 px-3 py-2 text-xs text-[#FDA4AF]">
              <AlertTriangle className="size-3.5 shrink-0" /> {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#24372D] pt-3.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 rounded-md border border-[#2A4033] px-4 text-xs font-semibold text-[#C4D0C9] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-[#FBBF24] px-4 text-xs font-extrabold text-[#121006] hover:bg-[#FCD34D]"
            >
              {editing ? 'Update expense' : 'Save expense'} <Check className="size-4" />
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function OtherIncomeModal({
  animals,
  dateToday,
  editing,
  onClose,
  onSave,
}: {
  animals: Animal[];
  dateToday: string;
  editing?: OtherFarmIncomeEntry;
  onClose: () => void;
  onSave: (entry: OtherFarmIncomeEntry) => void;
}) {
  const [category, setCategory] = useState<OtherIncomeCategory>(
    editing?.category ?? 'Livestock / Calf Sale',
  );
  const [title, setTitle] = useState(editing?.title ?? '');
  const [amount, setAmount] = useState(editing ? String(editing.amountKsh) : '');
  const [date, setDate] = useState(editing?.date ?? dateToday);
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethod>(
    editing?.paymentMethod ?? 'M-Pesa',
  );
  const [animalId, setAnimalId] = useState(editing?.animalId ?? '');
  const [buyerName, setBuyerName] = useState(editing?.buyerName ?? '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [error, setError] = useState('');

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const parsedAmount = Number(amount);
    if (!title.trim()) {
      setError('Enter a short title (e.g. Bull calf sale or 10 bags manure).');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter an income amount greater than KSh 0.');
      return;
    }
    const nowIso = new Date().toISOString();
    onSave({
      id: editing?.id ?? createLocalId('inc'),
      date,
      category,
      title: title.trim(),
      amountKsh: roundMoney(parsedAmount),
      paymentMethod,
      animalId: animalId || null,
      buyerName: buyerName.trim() || null,
      notes: notes.trim() || null,
      createdAt: editing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[95] grid place-items-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={editing ? 'Edit farm income' : 'Add farm income'}
        className="my-auto max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-xl border border-[#2A4033] bg-[#111D18] p-4 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-[#34D399]/15 text-[#6EE7B7]">
              <Coins className="size-5" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6EE7B7]">
                OTHER FARM INCOME
              </p>
              <h2 className="text-lg font-bold text-[#F0F5F2]">
                {editing ? 'Edit income entry' : 'Record farm income'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close income dialog"
            className="flex size-9 items-center justify-center rounded-md border border-[#2A4033] text-[#9AA9A0] hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Income category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as OtherIncomeCategory)}
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs font-semibold text-[#E7EFEA] outline-none focus:border-[#34D399]"
              >
                {OTHER_INCOME_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Date
              <input
                type="date"
                value={date}
                max={dateToday}
                onChange={(e) => setDate(e.target.value)}
                required
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#E7EFEA] outline-none focus:border-[#34D399]"
              />
            </label>
          </div>

          <label className="block text-xs font-semibold text-[#C4D0C9]">
            Description
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="e.g. Sold Friesian bull calf, 2 pickups manure"
              className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#34D399]"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Amount Received (KSh)
              <input
                type="number"
                min="1"
                step="0.5"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                placeholder="e.g. 18000"
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-bold text-[#6EE7B7] outline-none placeholder:text-[#596A60] focus:border-[#34D399]"
              />
            </label>
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Payment method
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as ExpensePaymentMethod)}
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs font-semibold text-[#E7EFEA] outline-none focus:border-[#34D399]"
              >
                {EXPENSE_PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Buyer / Co-op (optional)
              <input
                type="text"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="e.g. Local trader"
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#34D399]"
              />
            </label>
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Animal (optional)
              <select
                value={animalId}
                onChange={(e) => setAnimalId(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#E7EFEA] outline-none focus:border-[#34D399]"
              >
                <option value="">Whole Farm</option>
                {animals.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.tagNumber} · {a.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-xs font-semibold text-[#C4D0C9]">
            Notes (optional)
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional reference…"
              className="mt-1.5 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 py-2 text-xs text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#34D399]"
            />
          </label>

          {error && (
            <p role="alert" className="rounded-md border border-[#FB7185]/30 bg-[#FB7185]/10 px-3 py-2 text-xs text-[#FDA4AF]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#24372D] pt-3.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 rounded-md border border-[#2A4033] px-4 text-xs font-semibold text-[#C4D0C9] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-[#34D399] px-4 text-xs font-extrabold text-[#07150F] hover:bg-[#6EE7B7]"
            >
              {editing ? 'Update income' : 'Save income'} <Check className="size-4" />
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
