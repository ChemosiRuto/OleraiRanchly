'use client';

import { type FormEvent, useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Activity,
  AlertTriangle,
  Beaker,
  Check,
  Download,
  HeartPulse,
  MapPin,
  Pill,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  COMMON_DISEASE_PRESETS,
  COMMON_DRUG_PRESETS,
  DRUG_CATEGORIES,
  type DrugCategory,
  type VetSurveillanceEntry,
  addVetSurveillanceEntry,
  computeClinicalIntelligence,
  deleteVetSurveillanceEntry,
  getServerVetSurveillanceSnapshot,
  loadVetSurveillanceLogs,
  subscribeVetSurveillance,
} from '@/lib/vetSurveillance';
import {
  syncSurveillanceLogToSupabase,
  deleteSurveillanceLogFromSupabase,
} from '@/lib/vetSupabaseSync';
import {
  MEDICATION_ROUTES,
  PATIENT_SPECIES_OPTIONS,
  getLocalIsoDate,
  type VetPatient,
} from '@/lib/vetPatients';
import type { VetConsult } from './VetRecordConsultModal';

type TrendPeriod = 'daily' | 'weekly' | 'monthly';
type TrendMetric = 'cases' | 'drugs';

type TrendBucket = {
  key: string;
  label: string;
  cases: number;
  drugs: number;
};

const DRUG_CATEGORY_COLORS: Record<DrugCategory, string> = {
  'Antibiotic / Antimicrobial': '#FBBF24',
  'Antiparasitic / Dewormer': '#22D3EE',
  'Vaccine / Biological': '#34D399',
  'Anti-inflammatory / Analgesic': '#60A5FA',
  'Acaricide / Ectoparasiticide': '#C084FC',
  'Vitamin / Mineral Supplement': '#67E8F9',
  'Reproductive / Hormone': '#FB7185',
  Other: '#7A95A3',
};

function buildClinicalTrendBuckets(
  period: TrendPeriod,
  patients: VetPatient[],
  consults: VetConsult[],
  logs: VetSurveillanceEntry[],
): TrendBucket[] {
  const now = new Date();
  const buckets: TrendBucket[] = [];

  const weeklyWindows: { startIso: string; endIso: string }[] = [];

  if (period === 'daily') {
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const iso = getLocalIsoDate(d);
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      buckets.push({ key: iso, label, cases: 0, drugs: 0 });
    }
  } else if (period === 'weekly') {
    for (let i = 5; i >= 0; i -= 1) {
      const end = new Date(now);
      end.setDate(end.getDate() - i * 7);
      const start = new Date(end);
      start.setDate(start.getDate() - 6);
      const startIso = getLocalIsoDate(start);
      const endIso = getLocalIsoDate(end);
      const label = `Wk ${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
      weeklyWindows.push({ startIso, endIso });
      buckets.push({ key: startIso, label, cases: 0, drugs: 0 });
    }
  } else {
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      buckets.push({ key: ym, label, cases: 0, drugs: 0 });
    }
  }

  const addEvent = (isoDate: string, caseDelta: number, drugDelta: number) => {
    if (!isoDate) return;
    if (period === 'daily') {
      const b = buckets.find((item) => item.key === isoDate);
      if (b) {
        b.cases += caseDelta;
        b.drugs += drugDelta;
      }
    } else if (period === 'monthly') {
      const ym = isoDate.slice(0, 7);
      const b = buckets.find((item) => item.key === ym);
      if (b) {
        b.cases += caseDelta;
        b.drugs += drugDelta;
      }
    } else {
      for (let i = 0; i < weeklyWindows.length; i += 1) {
        if (isoDate >= weeklyWindows[i].startIso && isoDate <= weeklyWindows[i].endIso) {
          buckets[i].cases += caseDelta;
          buckets[i].drugs += drugDelta;
          break;
        }
      }
    }
  };

  for (const p of patients) {
    if (p.primaryDiagnosis && !/^healthy|^routine|^none/i.test(p.primaryDiagnosis.trim())) {
      addEvent(p.updatedAt, 1, 0);
    }
    for (const med of p.medications) {
      addEvent(med.startDate || p.updatedAt, 0, 1);
    }
  }
  for (const c of consults) {
    if (c.diagnosis) addEvent(c.date, 1, 0);
  }
  for (const log of logs) {
    addEvent(log.date, log.disease ? Math.max(1, log.affectedCount) : 0, log.drugName ? 1 : 0);
  }

  return buckets;
}

function ClinicalSplineAreaChart({
  buckets,
  metric,
}: {
  buckets: TrendBucket[];
  metric: TrendMetric;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const width = 720;
  const height = 210;
  const padX = 32;
  const padY = 22;
  const n = buckets.length;
  const values = buckets.map((b) => (metric === 'cases' ? b.cases : b.drugs));
  const maxVal = Math.max(...values, 1);
  const ceiling = Math.max(maxVal * 1.18, 1);
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const stepX = n > 1 ? innerW / (n - 1) : 0;

  const pts = values.map((v, i) => ({
    x: padX + i * stepX,
    y: padY + innerH - (v / ceiling) * innerH,
    value: v,
    label: buckets[i].label,
  }));

  const linePath = pts.reduce((acc, p, i) => {
    if (i === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    const p0 = pts[Math.max(0, i - 2)];
    const p1 = pts[Math.max(0, i - 1)];
    const p3 = pts[Math.min(n - 1, i + 1)];
    const c1x = p1.x + (p.x - p0.x) / 6;
    const c1y = p1.y + (p.y - p0.y) / 6;
    const c2x = p.x - (p3.x - p1.x) / 6;
    const c2y = p.y - (p3.y - p1.y) / 6;
    return `${acc} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  }, '');

  const areaPath =
    linePath && pts[0]
      ? `${linePath} L ${pts[n - 1].x.toFixed(1)} ${padY + innerH} L ${pts[0].x.toFixed(1)} ${padY + innerH} Z`
      : '';

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || n === 0) return;
    const fraction = (e.clientX - rect.left) / rect.width;
    setHoverIdx(Math.max(0, Math.min(n - 1, Math.round(fraction * (n - 1)))));
  };

  const activePoint = hoverIdx !== null ? pts[hoverIdx] : null;
  const lastPoint = pts[n - 1];
  const strokeColor = metric === 'cases' ? '#22D3EE' : '#67E8F9';

  const handleSelectAtClientX = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || n === 0) return;
    const fraction = (clientX - rect.left) / rect.width;
    setHoverIdx(Math.max(0, Math.min(n - 1, Math.round(fraction * (n - 1)))));
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onClick={(e) => handleSelectAtClientX(e.clientX)}
      onTouchStart={(e) => {
        if (e.touches[0]) handleSelectAtClientX(e.touches[0].clientX);
      }}
      onMouseLeave={() => setHoverIdx(null)}
      className="relative select-none"
    >
      <svg
        viewBox={`0 0 ${width} ${height - 22}`}
        preserveAspectRatio="none"
        className="h-36 w-full overflow-hidden sm:h-48"
        role="img"
        aria-label="Clinical trend chart"
      >
        <defs>
          <linearGradient id="vetClinicalAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.34" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((ratio) => {
          const y = padY + innerH * ratio;
          return (
            <line
              key={ratio}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="#1C3A4A"
              strokeDasharray="4 4"
              strokeWidth="1"
            />
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#vetClinicalAreaGrad)" />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.75"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            className="milk-area-line"
          />
        )}

        {pts.map((p, idx) => (
          <circle
            key={buckets[idx].key}
            cx={p.x}
            cy={p.y}
            r={hoverIdx === idx ? 5 : 3}
            fill="#042230"
            stroke={strokeColor}
            strokeWidth="2"
          />
        ))}

        {lastPoint && (
          <circle
            cx={lastPoint.x}
            cy={lastPoint.y}
            r="5"
            fill={strokeColor}
            className="milk-pulse"
          />
        )}

        {activePoint && (
          <line
            x1={activePoint.x}
            x2={activePoint.x}
            y1={padY}
            y2={padY + innerH}
            stroke="#67E8F9"
            strokeOpacity="0.45"
            strokeDasharray="3 3"
          />
        )}
      </svg>

      <div className="mt-1.5 flex items-center justify-between gap-1 overflow-hidden px-1">
        {pts.map((p, idx) => (
          <button
            key={`lbl-${buckets[idx].key}`}
            type="button"
            onClick={() => setHoverIdx(idx)}
            className={`min-w-0 truncate font-mono text-[9px] transition-colors sm:text-[10px] ${
              hoverIdx === idx ? 'font-bold text-[#67E8F9]' : 'text-[#7A95A3]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {activePoint && (
        <div
          style={{
            left: `${Math.min(82, Math.max(18, (activePoint.x / width) * 100))}%`,
          }}
          className="pointer-events-none absolute top-2 max-w-[90%] -translate-x-1/2 whitespace-nowrap rounded-lg border border-[#22D3EE]/40 bg-[#042230]/95 px-2.5 py-1 text-[11px] shadow-lg"
        >
          <span className="font-mono text-[#93B3C3]">{activePoint.label}: </span>
          <strong className="font-mono text-[#67E8F9]">
            {activePoint.value} {metric === 'cases' ? 'case' : 'dose'}
            {activePoint.value === 1 ? '' : 's'}
          </strong>
        </div>
      )}
    </div>
  );
}

type VetClinicalIntelligenceProps = {
  email: string;
  patients: VetPatient[];
  consults: VetConsult[];
  onNotify: (message: string) => void;
};

export default function VetClinicalIntelligence({
  email,
  patients,
  consults,
  onNotify,
}: VetClinicalIntelligenceProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'diseases' | 'drugs' | 'logs'>('overview');
  const [trendPeriod, setTrendPeriod] = useState<TrendPeriod>('daily');
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('cases');
  const [searchQuery, setSearchQuery] = useState('');

  const getLogsSnapshot = useCallback(() => loadVetSurveillanceLogs(email), [email]);
  const logs = useSyncExternalStore(
    subscribeVetSurveillance,
    getLogsSnapshot,
    getServerVetSurveillanceSnapshot,
  );

  const intel = useMemo(
    () => computeClinicalIntelligence(patients, consults, logs),
    [patients, consults, logs],
  );

  // Modal Form State
  const today = getLocalIsoDate();
  const [date, setDate] = useState(today);
  const [disease, setDisease] = useState('');
  const [species, setSpecies] = useState<string>(PATIENT_SPECIES_OPTIONS[0]);
  const [affectedCount, setAffectedCount] = useState('1');
  const [location, setLocation] = useState('');
  const [farmerName, setFarmerName] = useState('');
  const [drugName, setDrugName] = useState('');
  const [drugCategory, setDrugCategory] = useState<DrugCategory>('Antibiotic / Antimicrobial');
  const [dosage, setDosage] = useState('');
  const [route, setRoute] = useState<string>(MEDICATION_ROUTES[0]);
  const [milkWithdrawalDays, setMilkWithdrawalDays] = useState('0');
  const [meatWithdrawalDays, setMeatWithdrawalDays] = useState('0');
  const [isContagiousAlert, setIsContagiousAlert] = useState(false);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const handleApplyDrugPreset = (presetName: string) => {
    const preset = COMMON_DRUG_PRESETS.find((p) => p.name === presetName);
    if (!preset) return;
    setDrugName(preset.name);
    setDrugCategory(preset.category);
    setRoute(preset.defaultRoute);
    setMilkWithdrawalDays(String(preset.milkWithdrawalDays));
    setMeatWithdrawalDays(String(preset.meatWithdrawalDays));
  };

  const handleSaveEntry = (event: FormEvent) => {
    event.preventDefault();
    setFormError('');

    if (!disease.trim() && !drugName.trim()) {
      setFormError('Enter at least a diagnosed disease/condition or an administered drug.');
      return;
    }

    const parsedCount = Math.max(1, Number(affectedCount) || 1);
    const parsedMilk = Math.max(0, Number(milkWithdrawalDays) || 0);
    const parsedMeat = Math.max(0, Number(meatWithdrawalDays) || 0);

    const created = addVetSurveillanceEntry(email, {
      date: date || today,
      disease: disease.trim(),
      species,
      affectedCount: parsedCount,
      location: location.trim() || 'Unspecified area',
      farmerName: farmerName.trim(),
      drugName: drugName.trim(),
      drugCategory,
      dosage: dosage.trim(),
      route,
      milkWithdrawalDays: parsedMilk,
      meatWithdrawalDays: parsedMeat,
      isContagiousAlert,
      notes: notes.trim(),
    });
    void syncSurveillanceLogToSupabase(email, created);

    setDisease('');
    setDrugName('');
    setDosage('');
    setMilkWithdrawalDays('0');
    setMeatWithdrawalDays('0');
    setIsContagiousAlert(false);
    setNotes('');
    setModalOpen(false);
    onNotify('Clinical disease & drug surveillance record saved.');
  };

  const handleExportSurveillanceCsv = () => {
    const headers = [
      'Type',
      'Name',
      'Category / Species',
      'Count / Administrations',
      'Locations / Routes',
      'Alert / Withdrawal Flag',
    ];
    const escapeCsv = (val: string) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ...intel.topDiseases.map((d) => [
        'Disease',
        d.disease,
        d.species.join(' | ') || 'Livestock',
        String(d.affectedAnimals),
        d.locations.join(' | '),
        d.contagiousFlag ? 'Biosecurity / Contagious Watch' : 'Standard',
      ]),
      ...intel.topDrugs.map((dr) => [
        'Drug',
        dr.drugName,
        dr.category,
        String(dr.administrations),
        dr.routes.join(' | '),
        dr.hasWithdrawalRisk ? 'Withdrawal Required' : 'Zero Withdrawal',
      ]),
    ];
    const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `olerai-disease-drug-intelligence-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('Exported disease & drug intelligence summary to CSV.');
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredDiseases = intel.topDiseases.filter(
    (d) =>
      !q ||
      d.disease.toLowerCase().includes(q) ||
      d.locations.some((l) => l.toLowerCase().includes(q)) ||
      d.species.some((s) => s.toLowerCase().includes(q)),
  );
  const filteredDrugs = intel.topDrugs.filter(
    (dr) =>
      !q ||
      dr.drugName.toLowerCase().includes(q) ||
      dr.category.toLowerCase().includes(q) ||
      dr.routes.some((r) => r.toLowerCase().includes(q)),
  );

  const maxDiseaseCount = Math.max(1, intel.topDiseases[0]?.affectedAnimals ?? 1);
  const maxDrugCount = Math.max(1, intel.topDrugs[0]?.administrations ?? 1);

  const trendBuckets = useMemo(
    () => buildClinicalTrendBuckets(trendPeriod, patients, consults, logs),
    [trendPeriod, patients, consults, logs],
  );
  const trendValues = trendBuckets.map((b) => (trendMetric === 'cases' ? b.cases : b.drugs));
  const trendTotal = trendValues.reduce((sum, v) => sum + v, 0);
  const trendAvg = trendBuckets.length > 0 ? trendTotal / trendBuckets.length : 0;
  const trendPeak = Math.max(0, ...trendValues);

  const categoryTotals = useMemo(() => {
    const map = new Map<DrugCategory, number>();
    for (const d of intel.topDrugs) {
      map.set(d.category, (map.get(d.category) ?? 0) + d.administrations);
    }
    return Array.from(map.entries())
      .map(([category, count]) => ({
        category,
        count,
        pct: intel.totalDrugUses > 0 ? Math.round((count / intel.totalDrugUses) * 100) : 0,
        color: DRUG_CATEGORY_COLORS[category],
      }))
      .sort((a, b) => b.count - a.count);
  }, [intel.topDrugs, intel.totalDrugUses]);

  const donutGradient = useMemo(() => {
    if (categoryTotals.length === 0 || intel.totalDrugUses === 0) {
      return 'conic-gradient(#1C3A4A 0% 100%)';
    }
    let acc = 0;
    const stops = categoryTotals.map((seg, idx) => {
      const from = acc;
      acc = idx === categoryTotals.length - 1 ? 100 : Math.min(100, acc + Math.max(1, seg.pct));
      return `${seg.color} ${from}% ${acc}%`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  }, [categoryTotals, intel.totalDrugUses]);

  return (
    <>
      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 text-[10px] font-bold tracking-[0.18em] text-[#22D3EE]">
            PRACTICE / CLINICAL INTELLIGENCE
          </p>
          <h1 className="text-2xl font-bold leading-tight text-[#F0F7FA] sm:text-3xl">
            Clinical intelligence
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#93B3C3]">
            Identify common livestock diseases, track your most-used veterinary drugs, monitor antimicrobial stewardship, and visualize clinical trends.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportSurveillanceCsv}
            className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[#26536B] bg-[#062E40] px-3 text-xs font-semibold text-[#B8CDD8] hover:border-[#22D3EE] hover:text-white"
          >
            <Download className="size-4" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#22D3EE] px-4 py-2 text-xs font-bold text-[#031A26] shadow-[0_4px_12px_rgba(34,211,238,0.2)] hover:bg-[#67E8F9]"
          >
            <Plus className="size-4" /> Log disease / drug entry
          </button>
        </div>
      </div>

      {/* KPI Cards (All starting at 0 from real entries) */}
      <div className="mb-5 flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:w-[72%] [&>*]:shrink-0 [&>*]:snap-start sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:pb-0 sm:[&>*]:w-auto lg:grid-cols-4">
        <article className="relative min-w-0 overflow-hidden rounded-lg border border-[#1C3A4A] bg-[#062E40] p-3 transition-colors hover:border-[#22D3EE]/40 sm:p-5">
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-[#22D3EE]/70 to-transparent" />
          <div className="mb-3 flex items-start justify-between gap-1.5 sm:mb-4 sm:gap-2">
            <p className="min-w-0 break-words text-[9px] font-bold uppercase tracking-[0.06em] text-[#7A95A3] sm:text-[10px] sm:tracking-[0.12em]">
              Common diseases tracked
            </p>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-[#22D3EE]/20 bg-[#22D3EE]/10 text-[#67E8F9] sm:size-8">
              <Stethoscope className="size-3.5 sm:size-4" />
            </span>
          </div>
          <p className="text-lg font-black leading-none tracking-tight text-[#F0F7FA] sm:text-[1.7rem]">{intel.topDiseases.length}</p>
          <p className="mt-2 text-[10px] leading-snug text-[#93B3C3]">
            {intel.totalDiseaseCases} affected animal{intel.totalDiseaseCases === 1 ? '' : 's'} logged
          </p>
        </article>

        <article className="relative min-w-0 overflow-hidden rounded-lg border border-[#1C3A4A] bg-[#062E40] p-3 transition-colors hover:border-[#22D3EE]/40 sm:p-5">
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-[#22D3EE]/70 to-transparent" />
          <div className="mb-3 flex items-start justify-between gap-1.5 sm:mb-4 sm:gap-2">
            <p className="min-w-0 break-words text-[9px] font-bold uppercase tracking-[0.06em] text-[#7A95A3] sm:text-[10px] sm:tracking-[0.12em]">
              Drug administrations
            </p>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-[#60A5FA]/20 bg-[#60A5FA]/10 text-[#93C5FD] sm:size-8">
              <Pill className="size-3.5 sm:size-4" />
            </span>
          </div>
          <p className="text-lg font-black leading-none tracking-tight text-[#F0F7FA] sm:text-[1.7rem]">{intel.totalDrugUses}</p>
          <p className="mt-2 truncate text-[10px] leading-snug text-[#93B3C3]">
            {intel.topDrugs[0] ? `Top: ${intel.topDrugs[0].drugName}` : 'No drugs logged yet'}
          </p>
        </article>

        <article className="relative min-w-0 overflow-hidden rounded-lg border border-[#1C3A4A] bg-[#062E40] p-3 transition-colors hover:border-[#22D3EE]/40 sm:p-5">
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-[#22D3EE]/70 to-transparent" />
          <div className="mb-3 flex items-start justify-between gap-1.5 sm:mb-4 sm:gap-2">
            <p className="min-w-0 break-words text-[9px] font-bold uppercase tracking-[0.06em] text-[#7A95A3] sm:text-[10px] sm:tracking-[0.12em]">
              Antimicrobial share
            </p>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-[#FBBF24]/20 bg-[#FBBF24]/10 text-[#FCD34D] sm:size-8">
              <Beaker className="size-3.5 sm:size-4" />
            </span>
          </div>
          <p className="text-lg font-black leading-none tracking-tight text-[#F0F7FA] sm:text-[1.7rem]">{intel.antibioticSharePct}%</p>
          <p className="mt-2 text-[10px] leading-snug text-[#93B3C3]">
            {intel.activeWithdrawalPatients} active withdrawal hold{intel.activeWithdrawalPatients === 1 ? '' : 's'}
          </p>
        </article>

        <article className="relative min-w-0 overflow-hidden rounded-lg border border-[#1C3A4A] bg-[#062E40] p-3 transition-colors hover:border-[#22D3EE]/40 sm:p-5">
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-[#22D3EE]/70 to-transparent" />
          <div className="mb-3 flex items-start justify-between gap-1.5 sm:mb-4 sm:gap-2">
            <p className="min-w-0 break-words text-[9px] font-bold uppercase tracking-[0.06em] text-[#7A95A3] sm:text-[10px] sm:tracking-[0.12em]">
              Biosecurity / outbreak watch
            </p>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-[#34D399]/20 bg-[#34D399]/10 text-[#6EE7B7] sm:size-8">
              <ShieldAlert className="size-3.5 sm:size-4" />
            </span>
          </div>
          <p className="text-lg font-black leading-none tracking-tight text-[#F0F7FA] sm:text-[1.7rem]">{intel.contagiousAlertsCount}</p>
          <p className="mt-2 truncate text-[10px] leading-snug text-[#93B3C3]">
            {intel.hotspots[0] ? `Active area: ${intel.hotspots[0].location}` : 'No outbreak alerts'}
          </p>
        </article>
      </div>

      {/* Filter & View Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'overview', label: 'Intelligence overview' },
              { id: 'diseases', label: `Common diseases (${intel.topDiseases.length})` },
              { id: 'drugs', label: `Most used drugs (${intel.topDrugs.length})` },
              { id: 'logs', label: `Field logs (${logs.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
                activeTab === tab.id
                  ? 'border-[#22D3EE] bg-[#22D3EE]/10 text-white'
                  : 'border-[#1C3A4A] bg-[#062E40] text-[#93B3C3] hover:border-[#22D3EE]/50 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search disease, drug, species, or county…"
          className="w-full sm:w-64 rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
        />
      </div>

      {/* Visual Analytics Charts (Area Spline Trend + Conic Donut Breakdown) */}
      {activeTab === 'overview' && (
        <section aria-label="Clinical intelligence charts" className="mb-5 grid gap-4 lg:grid-cols-3">
          {/* Spline Area Chart */}
          <div className="rounded-lg border border-[#1C3A4A] bg-[#062E40] p-4 sm:p-5 lg:col-span-2">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="size-4 text-[#22D3EE]" />
                <h3 className="text-sm font-semibold text-[#F0F7FA]">
                  {trendMetric === 'cases' ? 'Disease case trend' : 'Drug utilization trend'}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-md border border-[#1C3A4A] bg-[#042230] p-0.5">
                  {(
                    [
                      { id: 'cases', label: 'Diseases' },
                      { id: 'drugs', label: 'Drugs' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setTrendMetric(m.id)}
                      className={`rounded px-2.5 py-1 text-[10px] font-bold transition-colors ${
                        trendMetric === m.id
                          ? 'bg-[#22D3EE]/15 text-[#67E8F9]'
                          : 'text-[#7A95A3] hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 rounded-md border border-[#1C3A4A] bg-[#042230] p-0.5">
                  {(['daily', 'weekly', 'monthly'] as const).map((period) => (
                    <button
                      key={period}
                      type="button"
                      onClick={() => setTrendPeriod(period)}
                      className={`rounded px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide transition-colors ${
                        trendPeriod === period
                          ? 'bg-[#22D3EE]/15 text-[#67E8F9]'
                          : 'text-[#7A95A3] hover:text-white'
                      }`}
                    >
                      {period}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {trendTotal > 0 ? (
              <ClinicalSplineAreaChart buckets={trendBuckets} metric={trendMetric} />
            ) : (
              <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-[#1C3A4A] bg-[#042230]/50 px-4 text-center sm:h-52">
                <p className="text-xs font-semibold text-[#B8CDD8]">
                  No {trendMetric === 'cases' ? 'disease cases' : 'drug administrations'} logged in this period yet
                </p>
                <p className="mt-1 text-[11px] text-[#7A95A3]">
                  Start logging patient diagnoses, consultations, or drug entries and the trend curve will draw here automatically.
                </p>
              </div>
            )}

            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#1C3A4A] pt-3 text-center">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">Average</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-[#F0F7FA]">
                  {trendAvg.toFixed(1)}
                </p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">Peak</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-[#67E8F9]">{trendPeak}</p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">Total</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-[#F0F7FA]">{trendTotal}</p>
              </div>
            </div>
          </div>

          {/* Drug Class Conic-Gradient Donut Chart */}
          <div className="flex flex-col justify-between rounded-lg border border-[#1C3A4A] bg-[#062E40] p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Beaker className="size-4 text-[#22D3EE]" />
                <h3 className="text-sm font-semibold text-[#F0F7FA]">Drug class mix</h3>
              </div>
              <span className="font-mono text-[11px] text-[#7A95A3]">
                {intel.totalDrugUses} total
              </span>
            </div>

            <div className="my-2 flex items-center justify-center">
              <div
                className="relative flex size-36 items-center justify-center rounded-full shadow-inner"
                style={{ background: donutGradient }}
              >
                <div className="flex size-24 flex-col items-center justify-center rounded-full border border-[#1C3A4A] bg-[#042230] text-center">
                  <span className="font-mono text-xl font-bold text-[#F0F7FA]">
                    {intel.totalDrugUses}
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-wider text-[#7A95A3]">
                    Doses
                  </span>
                </div>
              </div>
            </div>

            {categoryTotals.length > 0 ? (
              <div className="mt-3 space-y-1.5 border-t border-[#1C3A4A] pt-3">
                {categoryTotals.slice(0, 4).map((item) => (
                  <div key={item.category} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-[#B8CDD8]">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.category.split(' / ')[0]}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] font-bold text-[#F0F7FA]">
                      {item.count} ({item.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 border-t border-[#1C3A4A] pt-3 text-center text-[11px] text-[#7A95A3]">
                Drug class distribution populates automatically as prescriptions are recorded.
              </p>
            )}
          </div>
        </section>
      )}

      {/* Main Content Grids */}
      {(activeTab === 'overview' || activeTab === 'diseases') && (
        <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Top Common Diseases */}
          <section className="min-w-0 rounded-lg border border-[#1C3A4A] bg-[#062E40] p-3.5 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <HeartPulse className="size-4 shrink-0 text-[#22D3EE]" />
                <h3 className="min-w-0 text-sm font-semibold text-[#F0F7FA]">Most common diseases &amp; conditions</h3>
              </div>
              <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-[#7A95A3]">
                Ranked by cases
              </span>
            </div>

            {filteredDiseases.length > 0 ? (
              <div className="space-y-3">
                {filteredDiseases.slice(0, activeTab === 'diseases' ? 25 : 6).map((item, idx) => {
                  const pct = Math.max(8, Math.round((item.affectedAnimals / maxDiseaseCount) * 100));
                  return (
                    <div
                      key={item.disease}
                      className="space-y-2 rounded-xl border border-[#1C3A4A] bg-[#042230] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="flex size-5 shrink-0 items-center justify-center rounded bg-[#22D3EE]/15 font-mono text-[10px] font-bold text-[#67E8F9]">
                            {idx + 1}
                          </span>
                          <span className="break-words text-sm font-bold text-[#F0F7FA]">{item.disease}</span>
                          {item.contagiousFlag && (
                            <span className="shrink-0 rounded border border-[#FB7185]/40 bg-[#FB7185]/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#FDA4AF]">
                              Biosecurity watch
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 whitespace-nowrap font-mono text-xs font-bold text-[#67E8F9]">
                          {item.affectedAnimals} animal{item.affectedAnimals === 1 ? '' : 's'} ({item.caseCount} log{item.caseCount === 1 ? '' : 's'})
                        </span>
                      </div>

                      <div className="h-1.5 w-full overflow-hidden rounded-full border border-[#1C3A4A] bg-[#062E40]">
                        <div
                          className={`h-full rounded-full ${item.contagiousFlag ? 'bg-[#FB7185]' : 'bg-[#22D3EE]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#93B3C3]">
                        <span>
                          {item.species.length ? item.species.join(', ') : 'All livestock'} ·{' '}
                          {item.locations.length ? item.locations.join(', ') : 'Practice area'}
                        </span>
                        <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-[#7A95A3]">Last: {item.lastSeen}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-10 text-center">
                <p className="text-sm font-semibold text-[#F0F7FA]">No disease trends recorded yet</p>
                <p className="mt-1 text-xs text-[#7A95A3]">
                  Diseases automatically populate here from patient diagnoses, consultations, or field logs.
                </p>
              </div>
            )}
          </section>

          {/* County / Farm Area Hotspots & Symptoms */}
          <section className="min-w-0 rounded-lg border border-[#1C3A4A] bg-[#062E40] p-3.5 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <MapPin className="size-4 shrink-0 text-[#22D3EE]" />
                <h3 className="min-w-0 text-sm font-semibold text-[#F0F7FA]">Geographic hotspots &amp; clinical signs</h3>
              </div>
              <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-[#7A95A3]">
                {intel.hotspots.length} area{intel.hotspots.length === 1 ? '' : 's'}
              </span>
            </div>

            {intel.hotspots.length > 0 ? (
              <div className="space-y-2.5">
                {intel.hotspots.slice(0, 5).map((spot) => (
                  <div
                    key={spot.location}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#1C3A4A] bg-[#042230] px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#F0F7FA]">{spot.location}</p>
                      <p className="truncate text-xs text-[#93B3C3]">
                        Primary condition: <strong className="text-[#B8CDD8]">{spot.topDisease}</strong>
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="block whitespace-nowrap font-mono text-xs font-bold text-[#67E8F9]">
                        {spot.totalCases} case{spot.totalCases === 1 ? '' : 's'}
                      </span>
                      {spot.contagiousCount > 0 && (
                        <span className="whitespace-nowrap text-[10px] font-bold text-[#FDA4AF]">
                          {spot.contagiousCount} contagious
                        </span>
                      )}
                    </div>
                  </div>
                ))}

                {intel.topSymptoms.length > 0 && (
                  <div className="mt-4 border-t border-[#1C3A4A] pt-3">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">
                      Frequent presenting clinical signs
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {intel.topSymptoms.slice(0, 8).map((s) => (
                        <span
                          key={s.symptom}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#1C3A4A] bg-[#042230] px-2.5 py-1 text-xs text-[#B8CDD8]"
                        >
                          {s.symptom}
                          <strong className="font-mono text-[#67E8F9]">{s.count}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-10 text-center">
                <p className="text-sm font-semibold text-[#F0F7FA]">No hotspot areas flagged</p>
                <p className="mt-1 text-xs text-[#7A95A3]">
                  Location clusters and presenting symptoms appear automatically as cases are logged.
                </p>
              </div>
            )}
          </section>
        </div>
      )}

      {(activeTab === 'overview' || activeTab === 'drugs') && (
        <section className="mb-5 min-w-0 rounded-lg border border-[#1C3A4A] bg-[#062E40] p-3.5 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Pill className="size-4 shrink-0 text-[#22D3EE]" />
              <h3 className="min-w-0 text-sm font-semibold text-[#F0F7FA]">
                Most used veterinary drugs &amp; antimicrobial stewardship
              </h3>
            </div>
            <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-[#7A95A3]">
              {intel.topDrugs.length} distinct medicine{intel.topDrugs.length === 1 ? '' : 's'}
            </span>
          </div>

          {filteredDrugs.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredDrugs.slice(0, activeTab === 'drugs' ? 30 : 6).map((drug, idx) => {
                const pct = Math.max(8, Math.round((drug.administrations / maxDrugCount) * 100));
                const isAntibiotic = drug.category === 'Antibiotic / Antimicrobial';
                return (
                  <div
                    key={drug.drugName}
                    className="min-w-0 space-y-2 rounded-xl border border-[#1C3A4A] bg-[#042230] p-3.5 sm:p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex size-5 shrink-0 items-center justify-center rounded bg-[#22D3EE]/15 font-mono text-[10px] font-bold text-[#67E8F9]">
                            {idx + 1}
                          </span>
                          <p className="break-words text-sm font-bold text-[#F0F7FA]">{drug.drugName}</p>
                        </div>
                        <p className="mt-1 break-words text-[11px] text-[#93B3C3]">
                          {drug.category}
                          {drug.routes.length ? ` · ${drug.routes.join(', ')}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 whitespace-nowrap font-mono text-xs font-bold text-[#67E8F9]">
                        {drug.administrations}x used
                      </span>
                    </div>

                    <div className="h-1.5 w-full overflow-hidden rounded-full border border-[#1C3A4A] bg-[#062E40]">
                      <div
                        className={`h-full rounded-full ${isAntibiotic ? 'bg-[#FBBF24]' : 'bg-[#22D3EE]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[10px]">
                      {isAntibiotic && (
                        <span className="rounded border border-[#FBBF24]/35 bg-[#FBBF24]/10 px-2 py-0.5 font-bold text-[#FCD34D]">
                          Antimicrobial stewardship tracked
                        </span>
                      )}
                      {drug.hasWithdrawalRisk ? (
                        <span className="rounded border border-[#FB7185]/35 bg-[#FB7185]/10 px-2 py-0.5 font-bold text-[#FDA4AF]">
                          Milk / meat withdrawal required
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded border border-[#34D399]/35 bg-[#34D399]/10 px-2 py-0.5 font-bold text-[#6EE7B7]">
                          <ShieldCheck className="size-3" /> Zero withdrawal
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center">
              <p className="text-sm font-semibold text-[#F0F7FA]">No drug usage recorded yet</p>
              <p className="mt-1 text-xs text-[#7A95A3]">
                Prescriptions added on patient charts or via Log disease / drug entry are automatically ranked here.
              </p>
            </div>
          )}
        </section>
      )}

      {/* Field Surveillance & Dispensing Logs */}
      {(activeTab === 'overview' || activeTab === 'logs') && logs.length > 0 && (
        <section className="min-w-0 rounded-lg border border-[#1C3A4A] bg-[#062E40] p-3.5 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Activity className="size-4 shrink-0 text-[#22D3EE]" />
              <h3 className="min-w-0 text-sm font-semibold text-[#F0F7FA]">Logged field disease &amp; drug entries</h3>
            </div>
            <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-[#7A95A3]">{logs.length} entries</span>
          </div>

          <div className="space-y-2.5">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col gap-2 rounded-xl border border-[#1C3A4A] bg-[#042230] p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#F0F7FA]">
                      {entry.disease || 'Preventive / Drug Administration'}
                    </span>
                    <span className="rounded border border-[#1C3A4A] bg-[#062E40] px-2 py-0.5 text-[10px] font-semibold text-[#B8CDD8]">
                      {entry.species} · {entry.affectedCount} head
                    </span>
                    {entry.isContagiousAlert && (
                      <span className="rounded border border-[#FB7185]/40 bg-[#FB7185]/10 px-2 py-0.5 text-[10px] font-bold text-[#FDA4AF]">
                        Contagious alert
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#93B3C3]">
                    {entry.drugName ? (
                      <>
                        Drug: <strong className="text-[#67E8F9]">{entry.drugName}</strong> ({entry.drugCategory} · {entry.route}
                        {entry.dosage ? ` · ${entry.dosage}` : ''}) ·{' '}
                      </>
                    ) : null}
                    {entry.location}
                    {entry.farmerName ? ` · Farmer: ${entry.farmerName}` : ''} ·{' '}
                    <span className="font-mono">{entry.date}</span>
                  </p>
                  {(entry.milkWithdrawalDays > 0 || entry.meatWithdrawalDays > 0) && (
                    <p className="text-[11px] text-[#FCD34D]">
                      Withdrawal: Milk {entry.milkWithdrawalDays}d · Meat {entry.meatWithdrawalDays}d
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    deleteVetSurveillanceEntry(email, entry.id);
                    void deleteSurveillanceLogFromSupabase(entry.id);
                    onNotify('Surveillance entry removed.');
                  }}
                  className="self-start rounded-md border border-[#1C3A4A] bg-[#062E40] px-2.5 py-1.5 text-[11px] font-semibold text-[#93B3C3] hover:border-[#FB7185]/40 hover:text-[#FDA4AF] sm:self-center"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Modal: Log Disease / Drug Surveillance Entry */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="surveillance-modal-title"
        >
          <div className="absolute inset-0 flex items-center justify-center p-3 sm:p-5">
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#1C3A4A] bg-[#062E40] shadow-2xl"
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#1C3A4A] bg-[#042230] px-4 py-3.5 sm:px-5 sm:py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#22D3EE]/40 bg-[#22D3EE]/15 text-[#22D3EE]">
                    <Beaker className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 id="surveillance-modal-title" className="text-sm font-bold text-[#F0F7FA] sm:text-base">
                      Log disease case &amp; drug usage
                    </h3>
                    <p className="text-[11px] text-[#93B3C3]">
                      Record field diagnoses, herd treatments, and dispensed drugs to track clinical trends.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close modal"
                  className="shrink-0 rounded-md p-1.5 text-[#93B3C3] hover:bg-white/5 hover:text-white"
                >
                  <X className="size-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEntry} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5 sm:p-5">
                {formError && (
                  <div className="flex items-center gap-2 rounded-lg border border-[#FB7185]/40 bg-[#FB7185]/10 px-3 py-2.5 text-xs font-medium text-[#FDA4AF]">
                    <AlertTriangle className="size-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Quick Disease Presets */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#67E8F9]">
                    01 · Disease / Clinical Condition
                  </label>
                  <input
                    type="text"
                    list="common-diseases-list"
                    value={disease}
                    onChange={(e) => setDisease(e.target.value)}
                    placeholder="Type or select disease (e.g. Clinical Mastitis, ECF, Foot Rot)…"
                    className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                  />
                  <datalist id="common-diseases-list">
                    {COMMON_DISEASE_PRESETS.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {COMMON_DISEASE_PRESETS.slice(0, 6).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDisease(preset)}
                        className="rounded border border-[#1C3A4A] bg-[#042230] px-2 py-0.5 text-[10px] font-semibold text-[#B8CDD8] hover:border-[#22D3EE]/50 hover:text-[#67E8F9]"
                      >
                        + {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Species
                    </label>
                    <select
                      value={species}
                      onChange={(e) => setSpecies(e.target.value)}
                      className="mt-1 w-full min-w-0 max-w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-2.5 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                    >
                      {PATIENT_SPECIES_OPTIONS.map((sp) => (
                        <option key={sp} value={sp}>
                          {sp}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Affected headcount
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={affectedCount}
                      onChange={(e) => setAffectedCount(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs font-mono text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      County / Ward
                    </label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Bomet Central"
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Date
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="mt-1 w-full min-w-0 max-w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-2.5 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                </div>

                {/* Drug Section */}
                <div className="space-y-3 rounded-xl border border-[#1C3A4A] bg-[#042230] p-3 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
                      02 · Drug Administered &amp; Withdrawal Tracking
                    </p>
                    <select
                      aria-label="Quick fill common veterinary drug"
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) handleApplyDrugPreset(e.target.value);
                      }}
                      className="w-full min-w-0 max-w-full rounded border border-[#26536B] bg-[#062E40] px-2.5 py-1.5 text-[11px] font-semibold text-[#67E8F9] outline-none sm:w-auto"
                    >
                      <option value="">Quick-fill common vet drug…</option>
                      {COMMON_DRUG_PRESETS.map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name} ({p.category.split(' ')[0]})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                        Drug / Medicine name
                      </label>
                      <input
                        type="text"
                        value={drugName}
                        onChange={(e) => setDrugName(e.target.value)}
                        placeholder="e.g. Oxytetracycline 20% LA"
                        className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                        Drug class
                      </label>
                      <select
                        value={drugCategory}
                        onChange={(e) => setDrugCategory(e.target.value as DrugCategory)}
                        className="mt-1 w-full min-w-0 max-w-full rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                      >
                        {DRUG_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                        Route
                      </label>
                      <select
                        value={route}
                        onChange={(e) => setRoute(e.target.value)}
                        className="mt-1 w-full min-w-0 max-w-full rounded-md border border-[#1C3A4A] bg-[#062E40] px-2.5 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                      >
                        {MEDICATION_ROUTES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                        Dosage
                      </label>
                      <input
                        type="text"
                        value={dosage}
                        onChange={(e) => setDosage(e.target.value)}
                        placeholder="e.g. 20 ml IM"
                        className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                        Milk hold (days)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={milkWithdrawalDays}
                        onChange={(e) => setMilkWithdrawalDays(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-2 text-xs font-mono text-white outline-none focus:border-[#22D3EE]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                        Meat hold (days)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={meatWithdrawalDays}
                        onChange={(e) => setMeatWithdrawalDays(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-2 text-xs font-mono text-white outline-none focus:border-[#22D3EE]"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Farmer / Client (optional)
                    </label>
                    <input
                      type="text"
                      value={farmerName}
                      onChange={(e) => setFarmerName(e.target.value)}
                      placeholder="Farmer name"
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                      Clinical notes (optional)
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Batch no., response, or biosecurity advice"
                      className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-xs text-white outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#1C3A4A] bg-[#042230] px-3.5 py-2.5 text-xs text-[#B8CDD8]">
                  <input
                    type="checkbox"
                    checked={isContagiousAlert}
                    onChange={(e) => setIsContagiousAlert(e.target.checked)}
                    className="size-4 shrink-0 accent-[#22D3EE]"
                  />
                  <span>
                    Flag as <strong>notifiable / contagious biosecurity alert</strong> (highlights area on outbreak watch)
                  </span>
                </label>
                </div>

                <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-[#1C3A4A] bg-[#042230] px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-5 sm:py-4">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="min-h-10 rounded-md border border-[#26536B] px-4 text-xs font-semibold text-[#B8CDD8] hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md bg-[#22D3EE] px-5 text-xs font-bold text-[#031A26] hover:bg-[#67E8F9]"
                  >
                    <Check className="size-4" /> Save surveillance record
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
