'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Banknote,
  Building2,
  Calculator,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  CreditCard,
  ExternalLink,
  FileCheck2,
  FileText,
  Filter,
  HeartPulse,
  Info,
  Landmark,
  Milk,
  Scale,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Tag,
  TrendingUp,
  X,
} from 'lucide-react';
import type { Animal } from '@/lib/animals';
import type { MedicineRecord, MilkRecord } from '@/lib/records';

export type FinanceQuickNavTarget = 'livestock' | 'analytics' | 'vet' | 'profile';
export type FinanceTab = 'overview' | 'loans' | 'cover' | 'calculators';

type LenderInstitutionType =
  | 'All'
  | 'Commercial Bank'
  | 'Microfinance Bank'
  | 'Agri-Microfinance';

type LoanPurposeFilter =
  | 'All purposes'
  | 'Dairy & herd expansion'
  | 'Livestock purchase & breeding'
  | 'Feeds, pasture & infrastructure'
  | 'Livestock trading & fattening';

type InterestBasis = 'reducing' | 'flat';
type LivestockCoverClass = 'dairy-cattle' | 'beef-cattle' | 'shoats' | 'pigs';

type LoanProvider = {
  id: string;
  institutionType: Exclude<LenderInstitutionType, 'All'>;
  providerName: string;
  shortName: string;
  productName: string;
  officialUrl: string;
  officialDomain: string;
  purposes: Exclude<LoanPurposeFilter, 'All purposes'>[];
  limitLabel: string;
  tenorLabel: string;
  structureLabel: string;
  pricingNote: string;
  simulatorAmountKsh: number;
  simulatorMonths: number;
  simulatorSampleRatePct: number;
  bestFor: string;
  supportedActivities: string[];
  eligibilityGuidelines: string[];
  requiredDocs: string[];
  applicationChannelNote: string;
};

type InsuranceProvider = {
  id: string;
  providerName: string;
  shortName: string;
  productName: string;
  officialUrl: string;
  officialDomain: string;
  regulatorLabel: string;
  pricingGuidance: string;
  targetLivestock: string;
  creditUtilityNote: string;
  summary: string;
  coveredPerils: string[];
  keyExclusions: string[];
  underwritingGuidelines: string[];
  applicationChannelNote: string;
  simulatorSampleRatePct: number;
};

type FarmerFinanceSectionProps = {
  animals: Animal[];
  milkRecords: MilkRecord[];
  medicineRecords: MedicineRecord[];
  farmName: string;
  farmLocation: string;
  farmType: 'Ranch' | 'Small-scale';
  primarySpecies: string;
  currency: string;
  dateToday: string;
  initialTab?: FinanceTab;
  onNotify: (message: string) => void;
  onNavigateSection: (section: FinanceQuickNavTarget) => void;
};

const LOAN_PROVIDERS: LoanProvider[] = [
  {
    id: 'kcb-livestock-farming',
    institutionType: 'Commercial Bank',
    providerName: 'KCB Bank Kenya',
    shortName: 'KCB Bank',
    productName: 'Livestock Farming Loan',
    officialUrl: 'https://ke.kcbgroup.com/products/livestock-farming-loan',
    officialDomain: 'ke.kcbgroup.com',
    purposes: [
      'Livestock purchase & breeding',
      'Feeds, pasture & infrastructure',
      'Livestock trading & fattening',
    ],
    limitLabel: 'Up to KSh 250M',
    tenorLabel: '3, 6, or 12 months (by activity)',
    structureLabel: '80% Bank financing · 20% customer contribution',
    pricingNote: 'Interest & fees quoted directly by KCB upon appraisal',
    simulatorAmountKsh: 500000,
    simulatorMonths: 12,
    simulatorSampleRatePct: 16,
    bestFor:
      'Commercial livestock producers, breeders, feedlot operators, pasture developers, and livestock traders needing structured working capital or pasture and holding infrastructure finance.',
    supportedActivities: [
      'Pasture production & infrastructure (up to 12 months): land leasing, fencing, seeds, tillage, holding pens, and boreholes',
      'Animal fattening, egg production & breeding (up to 6 months)',
      'Livestock trading — purchase, sale & transport (up to 3 months)',
    ],
    eligibilityGuidelines: [
      'Bank provides 80% of the total project requirement; customer contributes at least 20% equity',
      'Active commercial livestock farming or trading track record (typically at least 1 year)',
      'Active KCB bank account history or 6 months bank statements for new-to-bank applicants',
      'Verifiable cashflow capacity aligned to KCB’s activity-specific repayment timelines (3, 6, or 12 months)',
    ],
    requiredDocs: [
      'National ID / Passport & KRA PIN Certificate',
      'Proof of minimum 20% customer equity contribution',
      'Bank statements (6 months if new to KCB) & business registration documents where applicable',
      'Livestock production / cashflow records (e.g. Olerai Ranchly herd register & logs)',
      'Collateral / security documentation per approved loan size',
    ],
    applicationChannelNote:
      'Apply and confirm current interest rates, fees, and separate Dairy Loan options directly on KCB Bank Kenya’s website or branch network.',
  },
  {
    id: 'kwft-kilimo-bora',
    institutionType: 'Microfinance Bank',
    providerName: 'KWFT Bank (Kenya Women Microfinance Bank)',
    shortName: 'KWFT Bank',
    productName: 'Kilimo Bora — Agribusiness',
    officialUrl: 'https://kwftbank.com/kilimo-bora-agribusiness/',
    officialDomain: 'kwftbank.com',
    purposes: [
      'Dairy & herd expansion',
      'Livestock purchase & breeding',
      'Feeds, pasture & infrastructure',
    ],
    limitLabel: 'Tailored to farm value chain',
    tenorLabel: 'Aligned to milk & farm income cycles',
    structureLabel: 'Flexible collateral (group or asset security)',
    pricingNote: 'Interest, limit & fees quoted directly by KWFT',
    simulatorAmountKsh: 200000,
    simulatorMonths: 18,
    simulatorSampleRatePct: 16,
    bestFor:
      'Practicing smallholder and commercial farmers across Kenya investing in dairy cows or goats, forage, dairy structures, biogas units, poultry sheds, or farm inputs and agri-assets.',
    supportedActivities: [
      'Dairy Loans: high-quality dairy breeds (cows/goats), quality forage, dairy structures & dairy asset financing',
      'Poultry Farming: chicks, feeds, vaccines, chicken sheds & poultry cages',
      'Biogas systems, farm inputs, agro-dealer support, fish farming, beekeeping & greenhouses',
    ],
    eligibilityGuidelines: [
      'Must be an actively practicing farmer or agribusiness operator in the selected value chain',
      'Flexible collateral options — social/group guarantees for smaller facilities and asset/conventional security for larger agribusiness loans',
      'Active running farm enterprise with verifiable income stream and KWFT account relationship',
      'Selected dairy and livestock facilities support integrated livestock insurance to protect financed animals',
    ],
    requiredDocs: [
      'National ID & KRA PIN Certificate',
      'Active KWFT account relationship & KYC verification',
      'Proof of active dairy, poultry, or agribusiness income (e.g. milk delivery & Olerai Ranchly yield records)',
      'Group guarantee forms or asset/collateral documentation depending on loan tier',
    ],
    applicationChannelNote:
      'Confirm specific Dairy Loan limits, collateral requirements, and current rates directly on KWFT Bank’s official Kilimo Bora page or nearest branch.',
  },
  {
    id: 'juhudi-kilimo-farm-animals',
    institutionType: 'Agri-Microfinance',
    providerName: 'Juhudi Kilimo',
    shortName: 'Juhudi Kilimo',
    productName: 'Farm Animal Loans',
    officialUrl: 'https://juhudikilimo.com/loan/farm-animal-loans/',
    officialDomain: 'juhudikilimo.com',
    purposes: [
      'Dairy & herd expansion',
      'Livestock purchase & breeding',
      'Feeds, pasture & infrastructure',
    ],
    limitLabel: 'Typically KSh 10K – 500K',
    tenorLabel: 'Typically 6 – 24 months',
    structureLabel: 'Individual or group/chama lending · USSD *410#',
    pricingNote: 'Interest & insurance bundling quoted by Juhudi Kilimo',
    simulatorAmountKsh: 150000,
    simulatorMonths: 12,
    simulatorSampleRatePct: 18,
    bestFor:
      'Rural smallholder farmers and micro-entrepreneurs acquiring productive livestock assets — high-breed dairy cows, dairy goats, sheep, poultry, rabbits, beekeeping, or fish farming — plus feeds.',
    supportedActivities: [
      'High-breed dairy cows, dairy goats, sheep, poultry (including coops & inputs), rabbits, beekeeping & fish farming',
      'Productive livestock asset acquisition, animal feeds & related operational farm needs',
      'Flexible repayment schedules matched to milk production and farm income cycles',
    ],
    eligibilityGuidelines: [
      'Open to smallholder farmers and rural micro-entrepreneurs within Juhudi Kilimo operational counties',
      'Must show adequate space, land ownership, or a valid lease agreement with suitable animal housing',
      'Available through individual tracks or registered farmer groups/chamas with guarantors',
      'High-value financed assets such as dairy cattle often require or bundle livestock mortality insurance',
    ],
    requiredDocs: [
      'Valid Kenyan National ID (applicant & guarantors), KRA PIN certificate & passport photos',
      '6 months M-Pesa or bank statements (for individual loans) & farm cashflow / yield records',
      'Proof of land ownership or valid lease agreement for animal housing',
      'Group/guarantor sign-off or collateral (e.g. title deed or logbook) per chosen loan track',
      'Signed Juhudi Kilimo loan application form',
    ],
    applicationChannelNote:
      'Apply directly via juhudikilimo.com, Juhudi Kilimo branches, or their USSD channel (*410#). Head office line: +254 709 69 20 00.',
  },
  {
    id: 'ep-capital-livestock',
    institutionType: 'Agri-Microfinance',
    providerName: 'EP Capital',
    shortName: 'EP Capital',
    productName: 'Livestock Loans',
    officialUrl: 'https://epcapital.co.ke/products/livestock-loans',
    officialDomain: 'epcapital.co.ke',
    purposes: [
      'Dairy & herd expansion',
      'Livestock purchase & breeding',
      'Feeds, pasture & infrastructure',
    ],
    limitLabel: 'KSh 25K – 10M',
    tenorLabel: '6 – 48 months',
    structureLabel: '3 – 5 working days typical processing',
    pricingNote: 'Interest & security terms quoted by EP Capital',
    simulatorAmountKsh: 300000,
    simulatorMonths: 24,
    simulatorSampleRatePct: 18,
    bestFor:
      'Small-scale and commercial Kenyan farmers buying quality dairy cows, beef cattle, goats, sheep, pigs, or poultry from reputable suppliers, or constructing modern animal housing, fencing, water systems, and milking parlors.',
    supportedActivities: [
      'Livestock purchase: quality dairy cows, beef cattle, goats, sheep, pigs & poultry from reputable suppliers',
      'Farm infrastructure: modern animal housing, fencing, water systems & milking parlors',
      'Operational support for animal feed and farm inputs',
    ],
    eligibilityGuidelines: [
      'Open to Kenyan farmers, agribusiness entrepreneurs & agricultural groups starting or scaling livestock farms',
      'Loan size spans KSh 25,000 to KSh 10,000,000 with flexible 6 to 48 month repayment terms',
      'Typical application processing takes 3 to 5 working days upon submission of complete records',
      'Subject to EP Capital’s internal credit evaluation, farm viability review & repayment capacity verification',
    ],
    requiredDocs: [
      'Completed EP Capital loan application form, National ID & KRA PIN Certificate',
      'Proof of ongoing or well-planned livestock operation & supplier quotes for stock or construction',
      'Bank / M-Pesa statements and Olerai Ranchly herd & milk records supporting repayment capacity',
      'Credit evaluation and security documentation specified during EP Capital onboarding',
    ],
    applicationChannelNote:
      'Inquire and apply directly via epcapital.co.ke, email info@epcapital.co.ke, or phone +254 104 969911 (Commerce House, Nairobi).',
  },
];

const INSURANCE_PROVIDERS: InsuranceProvider[] = [
  {
    id: 'old-mutual-livestock',
    providerName: 'Old Mutual Kenya',
    shortName: 'Old Mutual',
    productName: 'Livestock Insurance',
    officialUrl: 'https://www.oldmutual.co.ke/business/employer-needs/livestock-insurance/',
    officialDomain: 'oldmutual.co.ke',
    regulatorLabel: 'IRA-Regulated Insurer · Kenya',
    pricingGuidance: 'Indicative 4%–9% of sum insured (varies by species & risk)',
    targetLivestock: 'Dairy cattle, beef cattle, sheep & goats, pigs, poultry & rabbits (individual or whole herd)',
    creditUtilityNote:
      'Policy document can serve as alternative security to support agricultural credit and protects both farmer and lender if financed stock is lost.',
    summary:
      '24/7 livestock indemnity cover protecting Kenyan farmers and pastoralists against financial losses from animal death, accidental injury, emergency slaughter, or theft, customizable from single animals to commercial herds.',
    coveredPerils: [
      'Accidental death & injury (lightning, windstorms, snakebites, electrocution, flooding)',
      'Terminal or severe animal illnesses & diseases',
      'Emergency slaughter on explicit advice of a qualified veterinary surgeon',
      'Theft from secured raising units or paddocks (subject to minimum security standards)',
      'Drought mortality in ASAL areas under applicable cover terms',
      'Acts of God & natural perils',
    ],
    keyExclusions: [
      'Illegal acts, confiscation, or government-imposed quarantine losses',
      'Pre-existing illnesses or conditions present prior to policy inception',
      'Unidentified animals lacking ear tags, tattoos, or verifiable identification markers',
      'Disposal of a carcass before underwriter notification and registered veterinary verification',
    ],
    underwritingGuidelines: [
      'Completed Old Mutual Kenya livestock insurance application form (farm details, species & counts)',
      'Current veterinary health & valuation report compiled and signed by a registered veterinary surgeon',
      'Proof of clear animal identification (ear tags, tattoos, or approved verifiable markers)',
      'Premium confirmation & direct payment with Old Mutual Kenya (subject to minimum premium thresholds)',
    ],
    applicationChannelNote:
      'Request an official quote, policy schedule, and exact wording directly on Old Mutual Kenya’s website.',
    simulatorSampleRatePct: 5.0,
  },
  {
    id: 'britam-connect-livestock',
    providerName: 'Britam Connect Kenya',
    shortName: 'Britam Connect',
    productName: 'Livestock Insurance',
    officialUrl: 'https://connect.britam.com/our-products/livestock-insurance',
    officialDomain: 'connect.britam.com',
    regulatorLabel: 'IRA-Regulated Insurer · Kenya',
    pricingGuidance: 'Published cover starting from KSh 12,000 (quote by herd value)',
    targetLivestock: 'Dairy & beef cattle, poultry & other commercial or pastoral livestock',
    creditUtilityNote:
      'Includes 250 km transit protection plus optional 1-month loss-of-milk revenue cover for dead dairy animals upon request.',
    summary:
      'Safeguards Kenyan farmers, pastoralists, and agribusinesses against financial loss from accidental death, natural disasters, specified diseases, calving complications, theft, and transit risks within a 250 km radius.',
    coveredPerils: [
      'Accidental death & natural disasters (lightning, fire, windstorms, snake bites, flooding — on-site or in transit)',
      'External & internal injuries occurring on-location or during transit',
      'Terminal or specified animal diseases',
      'Emergency slaughter recommended by a qualified veterinarian',
      'Calving / birthing complications',
      'Stock theft & transit risks within a 250 km radius',
      'Optional 1-month loss of milk income from a dead dairy animal (on request)',
    ],
    keyExclusions: [
      'Willful misconduct, gross negligence, or poor farm management',
      'Mysterious disappearance, unexplained escape, or routine culling',
      'Hereditary defects, pre-existing conditions/accidents, impotence, or sterility',
      'Famine, malnutrition, feed-related poisoning/illnesses, mastitis & general treatment costs',
      'Water pump breakdown, generalized water shortages & fire brigade/police administrative fees',
      'Political risks, civil unrest, war & terrorism',
    ],
    underwritingGuidelines: [
      'Completed Britam proposal/application form detailing applicant info and livestock type, breed, count & value',
      'Farm and livestock valuation/assessment by Britam or an authorized agent prior to cover activation',
      'Clear animal identification and up-to-date herd health documentation',
      'Direct sign-up, quoting, and claims initiation through Britam Connect (web, WhatsApp, SMS, or call-back)',
    ],
    applicationChannelNote:
      'Get an official quote, request a call-back/WhatsApp onboarding, or review full policy terms directly on Britam Connect.',
    simulatorSampleRatePct: 5.0,
  },
];

const LIVESTOCK_CLASS_DEFAULTS: Record<
  LivestockCoverClass,
  { label: string; defaultValueKsh: number; tluWeight: number; tip: string }
> = {
  'dairy-cattle': {
    label: 'Dairy Cattle (Friesian, Ayrshire, Guernsey, Jersey)',
    defaultValueKsh: 120000,
    tluWeight: 1,
    tip: 'Typically valued KSh 80,000 – 220,000 per head depending on pedigree and daily yield; veterinary valuation required by underwriters.',
  },
  'beef-cattle': {
    label: 'Beef & Ranch Cattle (Boran, Sahiwal, Crosses)',
    defaultValueKsh: 75000,
    tluWeight: 1,
    tip: 'Insured based on registered vet valuation and verifiable identification (ear tag or tattoo).',
  },
  shoats: {
    label: 'Dairy Goats & Sheep (Toggenburg, Galla, Dorper)',
    defaultValueKsh: 18000,
    tluWeight: 0.1,
    tip: 'Confirm minimum herd/batch thresholds and minimum premium amounts directly with Old Mutual or Britam.',
  },
  pigs: {
    label: 'Commercial Breeding Pigs (Large White, Landrace)',
    defaultValueKsh: 35000,
    tluWeight: 0.2,
    tip: 'Strong biosecurity, secure housing, and veterinary health reports are required during underwriting.',
  },
};

function formatCurrency(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${currency} ${safe.toLocaleString('en-KE')}`;
}

function isoDaysAgo(baseIsoDate: string, daysAgo: number): string {
  const parts = baseIsoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return baseIsoDate;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  dt.setUTCDate(dt.getUTCDate() - daysAgo);
  return dt.toISOString().slice(0, 10);
}

export default function FarmerFinanceSection({
  animals,
  milkRecords,
  medicineRecords,
  farmName,
  farmLocation,
  farmType,
  primarySpecies,
  currency,
  dateToday,
  initialTab,
  onNotify,
  onNavigateSection,
}: FarmerFinanceSectionProps) {
  const [activeTab, setActiveTab] = useState<FinanceTab>(initialTab ?? 'overview');

  // Configurable farm-gate milk price used across cashflow & affordability indicators
  const [milkPricePerLitre, setMilkPricePerLitre] = useState<number>(50);

  // Loan filters & detail modal
  const [lenderFilter, setLenderFilter] = useState<LenderInstitutionType>('All');
  const [purposeFilter, setPurposeFilter] = useState<LoanPurposeFilter>('All purposes');
  const [selectedLoanModal, setSelectedLoanModal] = useState<LoanProvider | null>(null);

  // Cover detail modal & schedule rate
  const [selectedCoverModal, setSelectedCoverModal] = useState<InsuranceProvider | null>(null);
  const [herdPreviewRatePct, setHerdPreviewRatePct] = useState<number>(5.0);

  // Loan Budget Simulator state (user-editable — Olerai does not quote official lender rates)
  const [simPrincipal, setSimPrincipal] = useState<number>(250000);
  const [simRatePct, setSimRatePct] = useState<number>(16.0);
  const [simMonths, setSimMonths] = useState<number>(18);
  const [simBasis, setSimBasis] = useState<InterestBasis>('reducing');
  const [simGraceMonths, setSimGraceMonths] = useState<number>(0);
  const [simSourceLabel, setSimSourceLabel] = useState<string>('Custom budget scenario');

  // Cover Budget Estimator state
  const [covClass, setCovClass] = useState<LivestockCoverClass>('dairy-cattle');
  const [covHeadCount, setCovHeadCount] = useState<number>(() => Math.max(animals.length, 5));
  const [covAvgValue, setCovAvgValue] = useState<number>(() => {
    const valued = animals.filter((a) => (a.purchasePriceKsh ?? 0) > 0);
    if (valued.length > 0) {
      const avg =
        valued.reduce((sum, a) => sum + (a.purchasePriceKsh ?? 0), 0) / valued.length;
      return Math.round(avg / 1000) * 1000;
    }
    return 120000;
  });
  const [covRatePct, setCovRatePct] = useState<number>(5.0);
  const [includeStatutoryLevies, setIncludeStatutoryLevies] = useState<boolean>(true);
  const [covSourceLabel, setCovSourceLabel] = useState<string>('Illustrative budget (5.0% mid-range)');

  // =========================================================================
  // LIVE HERD FINANCIAL & UNDERWRITING METRICS (Read-only from existing props)
  // =========================================================================
  const herdMetrics = useMemo(() => {
    const totalAnimals = animals.length;
    const valuedAnimals = animals.filter((a) => (a.purchasePriceKsh ?? 0) > 0);
    const totalAssetValue = valuedAnimals.reduce(
      (sum, a) => sum + (a.purchasePriceKsh ?? 0),
      0,
    );
    const taggedCount = animals.filter((a) => a.tagNumber.trim().length > 0).length;
    const healthyCount = animals.filter((a) => a.status === 'Healthy').length;
    const vaccinatedOrTreatedIds = new Set<string>();
    for (const animal of animals) {
      if (animal.vaccinationDate || animal.dewormingDate) {
        vaccinatedOrTreatedIds.add(animal.id);
      }
    }
    for (const rec of medicineRecords) {
      if (rec.animalId) vaccinatedOrTreatedIds.add(rec.animalId);
    }

    const cutoff30 = isoDaysAgo(dateToday, 30);
    const milkLast30Litres = milkRecords
      .filter((r) => r.recordedOn >= cutoff30)
      .reduce((sum, r) => sum + r.amountLitres, 0);
    const milkLast30DaysLogged = new Set(
      milkRecords.filter((r) => r.recordedOn >= cutoff30).map((r) => r.recordedOn),
    ).size;

    const estMonthlyMilkRevenue = milkLast30Litres * Math.max(0, milkPricePerLitre);

    const speciesMap = new Map<string, number>();
    for (const a of animals) {
      const label = a.species || 'Livestock';
      speciesMap.set(label, (speciesMap.get(label) ?? 0) + 1);
    }
    const speciesBreakdown = Array.from(speciesMap.entries()).sort((a, b) => b[1] - a[1]);

    const tagRatio = totalAnimals > 0 ? taggedCount / totalAnimals : 0;
    const healthRatio = totalAnimals > 0 ? healthyCount / totalAnimals : 0;
    const vetTrailRatio =
      totalAnimals > 0
        ? Math.min(1, vaccinatedOrTreatedIds.size / totalAnimals)
        : medicineRecords.length > 0
          ? 0.5
          : 0;
    const productionScore =
      milkLast30DaysLogged >= 15
        ? 25
        : milkLast30DaysLogged >= 5
          ? 16
          : milkLast30DaysLogged > 0
            ? 8
            : 0;
    const valuationRatio = totalAnimals > 0 ? valuedAnimals.length / totalAnimals : 0;

    const score = Math.round(
      tagRatio * 25 +
        healthRatio * 15 +
        vetTrailRatio * 20 +
        productionScore +
        valuationRatio * 15,
    );

    const readinessTier: 'Bankable' | 'Developing' | 'Foundation' =
      score >= 75 ? 'Bankable' : score >= 40 ? 'Developing' : 'Foundation';

    const indicativeAnnualCover = totalAssetValue * 0.05;

    return {
      totalAnimals,
      valuedCount: valuedAnimals.length,
      totalAssetValue,
      taggedCount,
      healthyCount,
      vetDocumentedCount: vaccinatedOrTreatedIds.size,
      milkLast30Litres,
      milkLast30DaysLogged,
      estMonthlyMilkRevenue,
      speciesBreakdown,
      score,
      readinessTier,
      indicativeAnnualCover,
    };
  }, [animals, medicineRecords, milkRecords, dateToday, milkPricePerLitre]);

  const visibleLoans = useMemo(() => {
    return LOAN_PROVIDERS.filter((loan) => {
      const matchesCategory =
        lenderFilter === 'All' || loan.institutionType === lenderFilter;
      const matchesPurpose =
        purposeFilter === 'All purposes' || loan.purposes.includes(purposeFilter);
      return matchesCategory && matchesPurpose;
    });
  }, [lenderFilter, purposeFilter]);

  const loanSimulation = useMemo(() => {
    const P = Math.max(0, simPrincipal);
    const annualRate = Math.max(0, simRatePct) / 100;
    const r = annualRate / 12;
    const n = Math.max(1, Math.round(simMonths));
    const grace = Math.max(0, Math.min(6, Math.round(simGraceMonths)));

    const reducingMonthly =
      r === 0 ? P / n : (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    const graceInterest = P * r * grace;
    const reducingTotalPayable = reducingMonthly * n + graceInterest;
    const reducingTotalInterest = reducingTotalPayable - P;

    const flatTotalInterest = P * annualRate * ((n + grace) / 12);
    const flatTotalPayable = P + flatTotalInterest;
    const flatMonthly = flatTotalPayable / n;

    const activeMonthly = simBasis === 'reducing' ? reducingMonthly : flatMonthly;
    const activeTotalInterest =
      simBasis === 'reducing' ? reducingTotalInterest : flatTotalInterest;
    const activeTotalPayable =
      simBasis === 'reducing' ? reducingTotalPayable : flatTotalPayable;

    const reducingSavingsVsFlat = Math.max(0, flatTotalInterest - reducingTotalInterest);

    const effectivePrice = Math.max(1, milkPricePerLitre);
    const requiredLitresPerMonth = activeMonthly / effectivePrice;
    const requiredLitresPerDay = requiredLitresPerMonth / 30;

    const dscrRatio =
      herdMetrics.estMonthlyMilkRevenue > 0 && activeMonthly > 0
        ? herdMetrics.estMonthlyMilkRevenue / activeMonthly
        : null;

    const principalSharePct =
      activeTotalPayable > 0 ? Math.round((P / activeTotalPayable) * 100) : 100;

    return {
      monthlyInstallment: activeMonthly,
      totalInterest: activeTotalInterest,
      totalPayable: activeTotalPayable,
      graceInterest,
      reducingSavingsVsFlat,
      requiredLitresPerMonth,
      requiredLitresPerDay,
      dscrRatio,
      principalSharePct,
      interestSharePct: Math.max(0, 100 - principalSharePct),
    };
  }, [
    simPrincipal,
    simRatePct,
    simMonths,
    simBasis,
    simGraceMonths,
    milkPricePerLitre,
    herdMetrics.estMonthlyMilkRevenue,
  ]);

  const coverSimulation = useMemo(() => {
    const heads = Math.max(0, Math.round(covHeadCount));
    const avgVal = Math.max(0, covAvgValue);
    const sumInsured = heads * avgVal;
    const basePremium = sumInsured * (Math.max(0, covRatePct) / 100);
    const iraAndPcfLevy = includeStatutoryLevies ? basePremium * 0.0045 : 0;
    const stampDuty = includeStatutoryLevies && sumInsured > 0 ? 40 : 0;
    const totalAnnualPremium = basePremium + iraAndPcfLevy + stampDuty;
    const monthlyEquivalent = totalAnnualPremium / 12;
    const tluTotal = heads * LIVESTOCK_CLASS_DEFAULTS[covClass].tluWeight;

    return {
      sumInsured,
      basePremium,
      iraAndPcfLevy,
      stampDuty,
      totalAnnualPremium,
      monthlyEquivalent,
      tluTotal,
    };
  }, [covHeadCount, covAvgValue, covRatePct, includeStatutoryLevies, covClass]);

  const handleLoadLoanIntoSimulator = (loan: LoanProvider) => {
    setSimPrincipal(loan.simulatorAmountKsh);
    setSimRatePct(loan.simulatorSampleRatePct);
    setSimMonths(loan.simulatorMonths);
    setSimBasis('reducing');
    setSimGraceMonths(0);
    setSimSourceLabel(`${loan.shortName} — ${loan.productName} (enter quoted rate)`);
    setSelectedLoanModal(null);
    setActiveTab('calculators');
    onNotify(`Loaded ${loan.shortName} sample tenor into the budget planner. Enter the rate quoted by ${loan.shortName}.`);
  };

  const handleLoadCoverIntoSimulator = (cover: InsuranceProvider) => {
    setCovRatePct(cover.simulatorSampleRatePct);
    setCovSourceLabel(`${cover.shortName} — ${cover.productName} (adjust rate from quote)`);
    setCovClass('dairy-cattle');
    if (herdMetrics.valuedCount > 0) {
      setCovAvgValue(Math.round(herdMetrics.totalAssetValue / herdMetrics.valuedCount));
      setCovHeadCount(herdMetrics.totalAnimals);
    } else {
      setCovAvgValue(LIVESTOCK_CLASS_DEFAULTS['dairy-cattle'].defaultValueKsh);
    }
    setSelectedCoverModal(null);
    setActiveTab('calculators');
    onNotify(`Loaded ${cover.shortName} into the budget estimator. Request an official quote on ${cover.officialDomain}.`);
  };

  const readinessItems = [
    {
      id: 'tags',
      label: 'Unique animal ear-tagging & identification',
      status:
        herdMetrics.totalAnimals > 0 && herdMetrics.taggedCount === herdMetrics.totalAnimals
          ? ('ready' as const)
          : herdMetrics.taggedCount > 0
            ? ('partial' as const)
            : ('action' as const),
      metric:
        herdMetrics.totalAnimals > 0
          ? `${herdMetrics.taggedCount}/${herdMetrics.totalAnimals} head ear-tagged`
          : 'No animals registered yet',
      why: 'Old Mutual and Britam require verifiable animal identification (ear tags, tattoos, or markers) on applications and claim records.',
      actionLabel: 'Manage herd tags',
      target: 'livestock' as FinanceQuickNavTarget,
    },
    {
      id: 'vet',
      label: 'Veterinary health & vaccination audit trail',
      status:
        herdMetrics.totalAnimals > 0 &&
        herdMetrics.vetDocumentedCount >= Math.ceil(herdMetrics.totalAnimals * 0.7)
          ? ('ready' as const)
          : herdMetrics.vetDocumentedCount > 0 || medicineRecords.length > 0
            ? ('partial' as const)
            : ('action' as const),
      metric:
        medicineRecords.length > 0 || herdMetrics.vetDocumentedCount > 0
          ? `${herdMetrics.vetDocumentedCount} head with health logs · ${medicineRecords.length} treatment records`
          : 'No vaccination or vet logs recorded',
      why: 'Underwriters require a registered veterinarian’s health and valuation report before cover activates and post-mortem verification for claims.',
      actionLabel: 'Book KVB Vet',
      target: 'vet' as FinanceQuickNavTarget,
    },
    {
      id: 'milk',
      label: 'Verifiable 30–90 day production & income records',
      status:
        herdMetrics.milkLast30DaysLogged >= 15
          ? ('ready' as const)
          : herdMetrics.milkLast30DaysLogged > 0
            ? ('partial' as const)
            : ('action' as const),
      metric:
        herdMetrics.milkLast30Litres > 0
          ? `${Math.round(herdMetrics.milkLast30Litres).toLocaleString('en-KE')} L across ${herdMetrics.milkLast30DaysLogged} days (30d)`
          : 'No milk production logged in last 30 days',
      why: 'Lenders such as KCB, KWFT, Juhudi Kilimo, and EP Capital evaluate ongoing farm output and cashflow capacity during credit appraisal.',
      actionLabel: 'Open Farm insights',
      target: 'analytics' as FinanceQuickNavTarget,
    },
    {
      id: 'valuation',
      label: 'Recorded herd asset valuations',
      status:
        herdMetrics.totalAnimals > 0 && herdMetrics.valuedCount === herdMetrics.totalAnimals
          ? ('ready' as const)
          : herdMetrics.valuedCount > 0
            ? ('partial' as const)
            : ('action' as const),
      metric:
        herdMetrics.valuedCount > 0
          ? `${herdMetrics.valuedCount}/${herdMetrics.totalAnimals} head valued (${formatCurrency(herdMetrics.totalAssetValue, currency)})`
          : 'No purchase or market values recorded',
      why: 'Helps you prepare accurate sum-insured estimates for Old Mutual / Britam and asset schedules for livestock loan appraisals.',
      actionLabel: 'Update valuations',
      target: 'livestock' as FinanceQuickNavTarget,
    },
  ];

  const tabs: { id: FinanceTab; label: string; icon: typeof CreditCard; badge?: string }[] = [
    {
      id: 'overview',
      label: 'Overview & readiness',
      icon: ClipboardCheck,
      badge: `${herdMetrics.score}%`,
    },
    {
      id: 'loans',
      label: 'Livestock loans',
      icon: Landmark,
      badge: String(LOAN_PROVIDERS.length),
    },
    {
      id: 'cover',
      label: 'Livestock insurance',
      icon: ShieldCheck,
      badge: String(INSURANCE_PROVIDERS.length),
    },
    {
      id: 'calculators',
      label: 'Budget calculators',
      icon: Calculator,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#34D399]">
            SERVICES / EXTERNAL FINANCE &amp; INSURANCE DIRECTORY
          </p>
          <h1 className="text-2xl font-bold leading-tight text-[#F0F5F2] sm:text-3xl">
            Finance &amp; livestock cover
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#9AA9A0]">
            Prepare your farm records and connect directly to independent Kenyan livestock lenders
            (KCB, KWFT, Juhudi Kilimo, EP Capital) and licensed insurers (Old Mutual, Britam Connect).
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('loans')}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 text-sm font-bold shadow-sm transition-colors ${
              activeTab === 'loans'
                ? 'border-[#6EE7B7] bg-[#1E4736] text-white ring-1 ring-[#34D399]/40'
                : 'border-[#34D399]/65 bg-[#163026] text-[#F0F5F2] hover:border-[#6EE7B7] hover:bg-[#1D3E31] hover:text-white'
            }`}
          >
            <Landmark className="size-4 text-[#6EE7B7]" />
            Loan providers ({LOAN_PROVIDERS.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cover')}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#34D399] px-4 text-sm font-bold text-[#07150F] shadow-sm transition-colors hover:bg-[#6EE7B7]"
          >
            <ShieldCheck className="size-4" />
            Insurance providers ({INSURANCE_PROVIDERS.length})
          </button>
        </div>
      </div>

      {/* Prominent Referral-Only / Non-Lender & Non-Insurer Disclosure */}
      <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-[#FBBF24]/35 bg-[#161A13] px-4 py-3.5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5 text-xs text-[#D5DDD8]">
          <Info className="mt-0.5 size-4 shrink-0 text-[#FBBF24]" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-[#F0F5F2]">
              External links only — Olerai Ranchly does NOT provide loans or insurance:
            </strong>{' '}
            Olerai Ranchly is not a bank, microfinance institution, Digital Credit Provider (DCP),
            insurance broker, or underwriter. We only organize your herd records and link you to the
            official websites of independent third-party providers. All quotes, applications,
            approvals, terms, and claims are handled exclusively by the provider you choose.
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-[#FBBF24]/35 bg-[#FBBF24]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#FCD34D] sm:self-center">
          Third-party links
        </span>
      </div>

      {/* 4-Card Executive Financial Snapshot Strip */}
      <section aria-label="Farm financial snapshot" className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:w-[72%] [&>*]:shrink-0 [&>*]:snap-start sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 sm:[&>*]:w-auto xl:grid-cols-4">
        <div className="rounded-xl border border-[#24372D] bg-[#111D18] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#829189]">Recorded herd value</span>
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#34D399]/10 text-[#34D399]">
              <Coins className="size-4" />
            </span>
          </div>
          <p className="mt-2.5 font-mono text-2xl font-bold tracking-tight text-[#F0F5F2]">
            {formatCurrency(herdMetrics.totalAssetValue, currency)}
          </p>
          <p className="mt-1 text-[11px] text-[#829189]">
            {herdMetrics.totalAnimals > 0
              ? `${herdMetrics.valuedCount} of ${herdMetrics.totalAnimals} head valued in register`
              : 'Add animals & values in My livestock'}
          </p>
        </div>

        <div className="rounded-xl border border-[#24372D] bg-[#111D18] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#829189]">30-day milk cashflow (est.)</span>
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#22D3EE]/10 text-[#22D3EE]">
              <Milk className="size-4" />
            </span>
          </div>
          <p className="mt-2.5 font-mono text-2xl font-bold tracking-tight text-[#F0F5F2]">
            {formatCurrency(herdMetrics.estMonthlyMilkRevenue, currency)}
          </p>
          <p className="mt-1 text-[11px] text-[#829189]">
            {Math.round(herdMetrics.milkLast30Litres).toLocaleString('en-KE')} L logged @ {currency}{' '}
            {milkPricePerLitre}/L
          </p>
        </div>

        <div className="rounded-xl border border-[#24372D] bg-[#111D18] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#829189]">Record readiness score</span>
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#60A5FA]/10 text-[#60A5FA]">
              <BadgeCheck className="size-4" />
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <p className="font-mono text-2xl font-bold tracking-tight text-[#F0F5F2]">
              {herdMetrics.score}%
            </p>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                herdMetrics.readinessTier === 'Bankable'
                  ? 'border-[#34D399]/35 bg-[#34D399]/15 text-[#6EE7B7]'
                  : herdMetrics.readinessTier === 'Developing'
                    ? 'border-[#FBBF24]/35 bg-[#FBBF24]/15 text-[#FCD34D]'
                    : 'border-[#60A5FA]/35 bg-[#60A5FA]/15 text-[#93C5FD]'
              }`}
            >
              {herdMetrics.readinessTier}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#829189]">
            Tags, vet logs, milk proof &amp; valuations
          </p>
        </div>

        <div className="rounded-xl border border-[#24372D] bg-[#111D18] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#829189]">Herd cover planning</span>
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#FBBF24]/10 text-[#FBBF24]">
              <ShieldAlert className="size-4" />
            </span>
          </div>
          <p className="mt-2.5 font-mono text-2xl font-bold tracking-tight text-[#F0F5F2]">
            {herdMetrics.totalAnimals > 0
              ? `${herdMetrics.totalAnimals} head tracked`
              : '0 head logged'}
          </p>
          <p className="mt-1 text-[11px] text-[#829189]">
            {herdMetrics.totalAssetValue > 0
              ? `Est. ~${formatCurrency(herdMetrics.indicativeAnnualCover, currency)}/yr @ 5% sample`
              : 'Request quotes directly on Old Mutual or Britam'}
          </p>
        </div>
      </section>

      {/* Segmented Workspace Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Finance and cover sections"
        className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#24372D] bg-[#0B1511] p-1.5"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg px-3.5 text-xs font-bold transition-all sm:flex-initial ${
                active
                  ? 'border border-[#34D399]/50 bg-[#183328] text-[#6EE7B7] shadow-sm'
                  : 'border border-transparent text-[#B0BFB7] hover:bg-[#13221C] hover:text-white'
              }`}
            >
              <Icon className={`size-4 ${active ? 'text-[#34D399]' : 'text-[#8BA396]'}`} />
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    active
                      ? 'bg-[#34D399]/20 text-[#6EE7B7]'
                      : 'bg-[#17261F] text-[#829189]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: OVERVIEW & RECORD READINESS                                  */}
      {/* =================================================================== */}
      {activeTab === 'overview' && (
        <div className="grid gap-5 xl:grid-cols-12">
          {/* Left 7 Columns: Readiness Diagnostic + Quick Provider Entry */}
          <div className="space-y-5 xl:col-span-7">
            <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-5">
              <div className="flex flex-col justify-between gap-3 border-b border-[#24372D] pb-4 sm:flex-row sm:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="size-4 text-[#34D399]" />
                    <h2 className="text-base font-bold text-[#F0F5F2]">
                      Farm record readiness checklist
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-[#829189]">
                    Live diagnostic from your Olerai Ranchly records to help you prepare before
                    applying directly with external lenders or livestock insurers.
                  </p>
                </div>
                <div className="flex items-center gap-3 rounded-lg border border-[#24372D] bg-[#0B1511] px-3.5 py-2">
                  <div className="text-right">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#829189]">
                      Readiness
                    </p>
                    <p className="font-mono text-lg font-extrabold text-[#6EE7B7]">
                      {herdMetrics.score}/100
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#0B1511]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#34D399] to-[#22D3EE] transition-all duration-300"
                    style={{ width: `${Math.max(4, herdMetrics.score)}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-[#829189]">
                  <span>Foundation (0–39%)</span>
                  <span>Developing (40–74%)</span>
                  <span className="text-[#6EE7B7]">Bankable (75–100%)</span>
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {readinessItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-[#24372D] bg-[#0C1713] p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                            item.status === 'ready'
                              ? 'border-[#34D399]/35 bg-[#34D399]/15 text-[#6EE7B7]'
                              : item.status === 'partial'
                                ? 'border-[#FBBF24]/35 bg-[#FBBF24]/15 text-[#FCD34D]'
                                : 'border-[#FB7185]/35 bg-[#FB7185]/10 text-[#FDA4AF]'
                          }`}
                        >
                          {item.status === 'ready' ? (
                            <CheckCircle2 className="size-3" />
                          ) : (
                            <AlertTriangle className="size-3" />
                          )}
                          {item.status === 'ready'
                            ? 'Ready'
                            : item.status === 'partial'
                              ? 'In progress'
                              : 'Action needed'}
                        </span>
                        <h3 className="text-sm font-bold text-[#F0F5F2]">{item.label}</h3>
                      </div>
                      <p className="font-mono text-xs font-semibold text-[#C4D0C9]">
                        {item.metric}
                      </p>
                      <p className="text-xs leading-relaxed text-[#829189]">{item.why}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateSection(item.target)}
                      className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#385445] bg-[#162720] px-3 text-xs font-semibold text-[#E7EFEA] transition-colors hover:border-[#34D399]/70 hover:bg-[#1C3329] hover:text-[#6EE7B7]"
                    >
                      {item.actionLabel}
                      <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Quick Navigation Cards into Real External Providers */}
            <div className="grid gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setActiveTab('loans')}
                className="group rounded-xl border border-[#24372D] bg-[#111D18] p-4 text-left transition-colors hover:border-[#34D399]/50"
              >
                <div className="flex items-center justify-between">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-[#34D399]/10 text-[#34D399]">
                    <Landmark className="size-4" />
                  </span>
                  <ArrowRight className="size-4 text-[#6A7B72] transition-transform group-hover:translate-x-0.5 group-hover:text-[#34D399]" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-[#F0F5F2]">
                  Livestock loan providers ({LOAN_PROVIDERS.length})
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#829189]">
                  Compare KCB Bank, KWFT Kilimo Bora, Juhudi Kilimo, and EP Capital guidelines and
                  open their official portals directly.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('cover')}
                className="group rounded-xl border border-[#24372D] bg-[#111D18] p-4 text-left transition-colors hover:border-[#60A5FA]/50"
              >
                <div className="flex items-center justify-between">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-[#60A5FA]/10 text-[#60A5FA]">
                    <ShieldCheck className="size-4" />
                  </span>
                  <ArrowRight className="size-4 text-[#6A7B72] transition-transform group-hover:translate-x-0.5 group-hover:text-[#60A5FA]" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-[#F0F5F2]">
                  Livestock insurance providers ({INSURANCE_PROVIDERS.length})
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#829189]">
                  Review Old Mutual Kenya and Britam Connect livestock cover perks, exclusions, and
                  underwriting checklists, then visit their official sites.
                </p>
              </button>
            </div>
          </div>

          {/* Right 5 Columns: Farm Profile Context + Provider Guidelines Essentials */}
          <div className="space-y-5 xl:col-span-5">
            <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-5">
              <div className="flex items-center justify-between border-b border-[#24372D] pb-3.5">
                <div className="flex items-center gap-2">
                  <Building2 className="size-4 text-[#60A5FA]" />
                  <h2 className="text-sm font-bold text-[#F0F5F2]">Farm profile snapshot</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection('profile')}
                  className="text-[11px] font-semibold text-[#6EE7B7] hover:underline"
                >
                  Edit profile
                </button>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-3">
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                    Enterprise
                  </dt>
                  <dd className="mt-1 font-semibold text-[#F0F5F2]">{farmName || 'Unnamed farm'}</dd>
                </div>
                <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-3">
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                    County / Zone
                  </dt>
                  <dd className="mt-1 font-semibold text-[#F0F5F2]">
                    {farmLocation || 'Not set'}
                  </dd>
                </div>
                <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-3">
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                    Operation Scale
                  </dt>
                  <dd className="mt-1 font-semibold text-[#F0F5F2]">
                    {farmType} · {primarySpecies}
                  </dd>
                </div>
                <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-3">
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                    Herd Mix
                  </dt>
                  <dd className="mt-1 font-semibold text-[#F0F5F2]">
                    {herdMetrics.speciesBreakdown.length > 0
                      ? herdMetrics.speciesBreakdown
                          .slice(0, 2)
                          .map(([sp, count]) => `${sp} (${count})`)
                          .join(', ')
                      : '0 head logged'}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 rounded-lg border border-[#24372D] bg-[#0B1511] p-3.5">
                <label className="flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-semibold text-[#E7EFEA]">
                      Farm-gate milk price ({currency}/L)
                    </span>
                    <p className="mt-0.5 text-[11px] text-[#829189]">
                      Adjusts cashflow &amp; milk-litre budgeting estimates.
                    </p>
                  </div>
                  <input
                    type="number"
                    min={15}
                    max={250}
                    step={1}
                    value={milkPricePerLitre}
                    onChange={(e) => setMilkPricePerLitre(Math.max(1, Number(e.target.value) || 0))}
                    className="h-10 w-24 rounded-lg border border-[#2A4033] bg-[#111D18] px-3 text-right font-mono text-sm font-bold text-[#6EE7B7] outline-none focus:border-[#34D399]"
                  />
                </label>
              </div>
            </section>

            {/* Key Provider Guidelines Summary */}
            <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-5">
              <div className="flex items-center gap-2 border-b border-[#24372D] pb-3.5">
                <Sparkles className="size-4 text-[#FBBF24]" />
                <h2 className="text-sm font-bold text-[#F0F5F2]">
                  Key guidelines before you apply
                </h2>
              </div>

              <div className="mt-4 space-y-3">
                <div className="rounded-lg border border-[#24372D] bg-[#0C1713] p-3.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#6EE7B7]">
                    <Scale className="size-3.5" />
                    Match loan structure to your farm cycle
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#9AA9A0]">
                    <strong className="text-[#E7EFEA]">KCB</strong> splits financing 80% bank / 20%
                    equity with 3–12 month activity tenors.{' '}
                    <strong className="text-[#E7EFEA]">KWFT</strong> and{' '}
                    <strong className="text-[#E7EFEA]">Juhudi Kilimo</strong> support group or
                    individual dairy/animal finance, while{' '}
                    <strong className="text-[#E7EFEA]">EP Capital</strong> spans 6–48 months for
                    stock and farm infrastructure.
                  </p>
                </div>

                <div className="rounded-lg border border-[#24372D] bg-[#0C1713] p-3.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#93C5FD]">
                    <ShieldCheck className="size-3.5" />
                    Insurance can strengthen credit applications
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#9AA9A0]">
                    Both <strong className="text-[#E7EFEA]">Old Mutual</strong> and{' '}
                    <strong className="text-[#E7EFEA]">Britam Connect</strong> insure cattle and
                    other livestock against accidents, disease, emergency slaughter, and theft — and
                    lenders like KWFT and Juhudi Kilimo commonly require or integrate livestock
                    cover on financed dairy stock.
                  </p>
                </div>

                <div className="rounded-lg border border-[#24372D] bg-[#0C1713] p-3.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#FCD34D]">
                    <Stethoscope className="size-3.5" />
                    Registered vet reports &amp; strict exclusions
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#9AA9A0]">
                    Always keep ear-tags and registered vet health/valuation reports current.
                    Insurers exclude pre-existing conditions, negligence, mysterious disappearance,
                    and carcass disposal before underwriter notification.
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: VERIFIED EXTERNAL LIVESTOCK LOAN PROVIDERS                   */}
      {/* =================================================================== */}
      {activeTab === 'loans' && (
        <div className="space-y-5">
          {/* Filter Controls Bar */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#24372D] bg-[#111D18] p-4 lg:flex-row lg:items-center">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#829189]">
                <Filter className="size-3.5" /> Institution:
              </span>
              {(
                ['All', 'Commercial Bank', 'Microfinance Bank', 'Agri-Microfinance'] as const
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setLenderFilter(cat)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    lenderFilter === cat
                      ? 'border border-[#34D399]/40 bg-[#34D399]/15 text-[#6EE7B7]'
                      : 'border border-[#24372D] bg-[#0B1511] text-[#829189] hover:text-[#E7EFEA]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <label className="flex w-full min-w-0 flex-col gap-1.5 text-xs font-semibold text-[#9AA9A0] sm:w-auto sm:flex-row sm:items-center sm:gap-2">
              <span className="shrink-0">Use case:</span>
              <select
                value={purposeFilter}
                onChange={(e) => setPurposeFilter(e.target.value as LoanPurposeFilter)}
                className="h-10 w-full min-w-0 max-w-full flex-1 rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-xs font-medium text-[#E7EFEA] outline-none focus:border-[#34D399] sm:w-auto"
              >
                {(
                  [
                    'All purposes',
                    'Dairy & herd expansion',
                    'Livestock purchase & breeding',
                    'Feeds, pasture & infrastructure',
                    'Livestock trading & fattening',
                  ] as const
                ).map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {visibleLoans.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2A4033] bg-[#111D18] p-8 text-center">
              <p className="text-sm font-bold text-[#F0F5F2]">
                No loan providers match that filter combination
              </p>
              <p className="mt-1 text-xs text-[#829189]">
                Reset your filters to view all 4 linked Kenyan livestock loan providers.
              </p>
              <button
                type="button"
                onClick={() => {
                  setLenderFilter('All');
                  setPurposeFilter('All purposes');
                }}
                className="mt-4 inline-flex min-h-9 items-center rounded-lg border border-[#2A4033] bg-[#0B1511] px-4 text-xs font-semibold text-[#6EE7B7] hover:border-[#34D399]"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {visibleLoans.map((loan) => (
                <article
                  key={loan.id}
                  className="flex flex-col justify-between rounded-xl border border-[#24372D] bg-[#111D18] p-5 transition-colors hover:border-[#34D399]/40"
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/30 bg-[#34D399]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#6EE7B7]">
                          <Landmark className="size-3" />
                          {loan.institutionType}
                        </span>
                        <h3 className="mt-2 text-base font-bold text-[#F0F5F2]">
                          {loan.providerName} — {loan.productName}
                        </h3>
                        <p className="mt-0.5 font-mono text-[11px] text-[#829189]">
                          Official site: {loan.officialDomain}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#2A4033] bg-[#0B1511] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#9AA9A0]">
                        <ExternalLink className="size-3 text-[#6EE7B7]" />
                        External
                      </span>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-[#B8C5BE]">{loan.bestFor}</p>

                    {/* Published Key Guidelines Grid */}
                    <dl className="mt-4 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                      <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-2.5">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                          Published loan range
                        </dt>
                        <dd className="mt-1 font-mono font-bold text-[#6EE7B7]">{loan.limitLabel}</dd>
                      </div>
                      <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-2.5">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                          Repayment period
                        </dt>
                        <dd className="mt-1 font-medium text-[#E7EFEA]">{loan.tenorLabel}</dd>
                      </div>
                      <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-2.5">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                          Structure / Access
                        </dt>
                        <dd className="mt-1 font-medium text-[#E7EFEA]">{loan.structureLabel}</dd>
                      </div>
                      <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-2.5">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                          Rates &amp; fees
                        </dt>
                        <dd className="mt-1 text-[11px] font-medium text-[#C4D0C9]">
                          {loan.pricingNote}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-3.5 rounded-lg border border-[#24372D] bg-[#0C1713] p-3 text-xs">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                        What this facility covers
                      </p>
                      <ul className="mt-1.5 space-y-1">
                        {loan.supportedActivities.map((activity) => (
                          <li key={activity} className="flex items-start gap-2 text-[#C4D0C9]">
                            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#34D399]" />
                            <span>{activity}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <ul className="mt-3.5 space-y-1.5">
                      {loan.eligibilityGuidelines.slice(0, 3).map((point) => (
                        <li key={point} className="flex items-start gap-2 text-xs text-[#9AA9A0]">
                          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-[#34D399]" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Card Footer */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#24372D] pt-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedLoanModal(loan)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#385445] bg-[#162720] px-3 text-xs font-semibold text-[#E7EFEA] transition-colors hover:border-[#60A5FA]/70 hover:bg-[#1A2F26] hover:text-white"
                      >
                        <FileText className="size-3.5 text-[#60A5FA]" />
                        Guidelines &amp; docs
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadLoanIntoSimulator(loan)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-xs font-semibold text-[#C4D0C9] transition-colors hover:border-[#34D399]/60 hover:text-white"
                      >
                        <Calculator className="size-3.5 text-[#34D399]" />
                        Budget planner
                      </button>
                    </div>
                    <a
                      href={loan.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#34D399] px-3.5 text-xs font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7]"
                    >
                      Visit {loan.shortName}
                      <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: VERIFIED EXTERNAL LIVESTOCK INSURANCE PROVIDERS              */}
      {/* =================================================================== */}
      {activeTab === 'cover' && (
        <div className="space-y-6">
          {/* Insurer Header Strip */}
          <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#24372D] bg-[#111D18] p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#E7EFEA]">
              <Shield className="size-4 text-[#60A5FA]" />
              <span>
                {INSURANCE_PROVIDERS.length} Kenyan Livestock Insurance Providers · Direct Official
                Links
              </span>
            </div>
            <p className="text-[11px] text-[#829189]">
              Olerai Ranchly does not issue or underwrite policies — quotes &amp; claims happen directly
              with Old Mutual or Britam.
            </p>
          </div>

          {/* Real Insurer Cards */}
          <div className="grid gap-4 xl:grid-cols-2">
            {INSURANCE_PROVIDERS.map((cover) => (
              <article
                key={cover.id}
                className="flex flex-col justify-between rounded-xl border border-[#24372D] bg-[#111D18] p-5 transition-colors hover:border-[#60A5FA]/45"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#60A5FA]/35 bg-[#60A5FA]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#93C5FD]">
                        <ShieldCheck className="size-3" />
                        {cover.regulatorLabel}
                      </span>
                      <h3 className="mt-2 text-base font-bold text-[#F0F5F2]">
                        {cover.providerName} — {cover.productName}
                      </h3>
                      <p className="mt-0.5 font-mono text-[11px] text-[#829189]">
                        Official site: {cover.officialDomain}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#2A4033] bg-[#0B1511] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#9AA9A0]">
                      <ExternalLink className="size-3 text-[#60A5FA]" />
                      External
                    </span>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[#B8C5BE]">{cover.summary}</p>

                  <dl className="mt-4 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                    <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-2.5">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                        Published pricing guidance
                      </dt>
                      <dd className="mt-1 font-medium text-[#6EE7B7]">{cover.pricingGuidance}</dd>
                    </div>
                    <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-2.5">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                        Covered livestock
                      </dt>
                      <dd className="mt-1 font-medium text-[#E7EFEA]">{cover.targetLivestock}</dd>
                    </div>
                  </dl>

                  <div className="mt-3.5 rounded-lg border border-[#60A5FA]/20 bg-[#0C171E] p-3 text-xs text-[#C7DCF0]">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#93C5FD]">
                      Notable policy highlight
                    </p>
                    <p className="mt-1 leading-relaxed">{cover.creditUtilityNote}</p>
                  </div>

                  {/* Covered Perils */}
                  <div className="mt-4">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                      Published covered perils
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {cover.coveredPerils.map((peril) => (
                        <span
                          key={peril}
                          className="rounded-md border border-[#24372D] bg-[#0C1713] px-2.5 py-1 text-[11px] font-medium text-[#C4D0C9]"
                        >
                          {peril}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#24372D] pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedCoverModal(cover)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#385445] bg-[#162720] px-3 text-xs font-semibold text-[#E7EFEA] transition-colors hover:border-[#FBBF24]/70 hover:bg-[#1A2F26] hover:text-white"
                    >
                      <FileCheck2 className="size-3.5 text-[#FBBF24]" />
                      Guidelines &amp; exclusions
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadCoverIntoSimulator(cover)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-xs font-semibold text-[#C4D0C9] transition-colors hover:border-[#60A5FA]/60 hover:text-white"
                    >
                      <Calculator className="size-3.5 text-[#60A5FA]" />
                      Budget estimator
                    </button>
                  </div>
                  <a
                    href={cover.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#34D399] px-3.5 text-xs font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7]"
                  >
                    Visit {cover.shortName}
                    <ExternalLink className="size-3.5" />
                  </a>
                </div>
              </article>
            ))}
          </div>

          {/* Live Herd Insurability Preview Schedule */}
          <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-5">
            <div className="flex flex-col justify-between gap-3 border-b border-[#24372D] pb-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <Tag className="size-4 text-[#34D399]" />
                  <h2 className="text-base font-bold text-[#F0F5F2]">
                    Your herd underwriting schedule preview
                  </h2>
                </div>
                <p className="mt-1 text-xs text-[#829189]">
                  Illustrative budgeting preview from your recorded herd values — final premiums and
                  valuations are confirmed directly by Old Mutual or Britam.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-[#829189]">Sample rate:</span>
                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#24372D] bg-[#0B1511] p-1">
                  {[
                    { label: '4.0%', value: 4.0 },
                    { label: '5.0%', value: 5.0 },
                    { label: '7.0%', value: 7.0 },
                    { label: '9.0%', value: 9.0 },
                  ].map((tier) => (
                    <button
                      key={tier.label}
                      type="button"
                      onClick={() => setHerdPreviewRatePct(tier.value)}
                      className={`rounded-md px-2 py-1 text-[10px] font-bold transition-colors sm:px-2.5 ${
                        herdPreviewRatePct === tier.value
                          ? 'bg-[#34D399]/15 text-[#6EE7B7]'
                          : 'text-[#829189] hover:text-white'
                      }`}
                    >
                      {tier.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {animals.length === 0 ? (
              <div className="mt-4 flex flex-col items-center justify-center rounded-lg border border-dashed border-[#2A4033] bg-[#0B1511] px-4 py-8 text-center">
                <ShieldCheck className="size-7 text-[#596A60]" />
                <p className="mt-2.5 text-sm font-bold text-[#F0F5F2]">
                  No registered animals to schedule yet
                </p>
                <p className="mt-1 max-w-md text-xs text-[#829189]">
                  Add ear-tagged animals with purchase or market values in My livestock to organize
                  your animal register before requesting an insurer quote.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateSection('livestock')}
                  className="mt-4 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#34D399] px-4 text-xs font-bold text-[#07150F] hover:bg-[#6EE7B7]"
                >
                  Go to My livestock
                  <ArrowRight className="size-3.5" />
                </button>
              </div>
            ) : (
              <>
                <div className="mt-4 space-y-2.5 md:hidden">
                  {animals.slice(0, 8).map((animal) => {
                    const val = animal.purchasePriceKsh ?? 0;
                    const estPrem = val * (herdPreviewRatePct / 100);
                    const hasTag = animal.tagNumber.trim().length > 0;
                    const isHealthy = animal.status === 'Healthy';
                    return (
                      <article
                        key={animal.id}
                        className="rounded-lg border border-[#24372D] bg-[#0B1511] p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[#F0F5F2]">{animal.name}</p>
                            <p className="mt-0.5 font-mono text-[11px] text-[#829189]">
                              {hasTag ? animal.tagNumber : 'No ear tag'} · {animal.species}
                            </p>
                          </div>
                          {hasTag && isHealthy && val > 0 ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#34D399]/35 bg-[#34D399]/10 px-2 py-0.5 text-[10px] font-bold text-[#6EE7B7]">
                              <CheckCircle2 className="size-3" /> Ready
                            </span>
                          ) : !isHealthy ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#FB7185]/35 bg-[#FB7185]/10 px-2 py-0.5 text-[10px] font-bold text-[#FDA4AF]">
                              <HeartPulse className="size-3" /> Vet needed
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#FBBF24]/35 bg-[#FBBF24]/10 px-2 py-0.5 text-[10px] font-bold text-[#FCD34D]">
                              <AlertTriangle className="size-3" /> Add value/tag
                            </span>
                          )}
                        </div>
                        <dl className="mt-2.5 grid grid-cols-2 gap-2 border-t border-[#1D2D25] pt-2">
                          <div>
                            <dt className="text-[9px] font-bold uppercase tracking-wider text-[#718178]">
                              Recorded value
                            </dt>
                            <dd className="mt-0.5 font-mono font-semibold text-[#E7EFEA]">
                              {val > 0 ? formatCurrency(val, currency) : '—'}
                            </dd>
                          </div>
                          <div className="text-right">
                            <dt className="text-[9px] font-bold uppercase tracking-wider text-[#718178]">
                              Sample ({herdPreviewRatePct.toFixed(1)}%/yr)
                            </dt>
                            <dd className="mt-0.5 font-mono font-bold text-[#6EE7B7]">
                              {val > 0 ? formatCurrency(estPrem, currency) : 'Set value'}
                            </dd>
                          </div>
                        </dl>
                      </article>
                    );
                  })}
                  {animals.length > 8 && (
                    <p className="pt-1 text-right text-[11px] text-[#829189]">
                      Showing 8 of {animals.length} registered animals. Total valued herd:{' '}
                      <strong className="font-mono text-[#E7EFEA]">
                        {formatCurrency(herdMetrics.totalAssetValue, currency)}
                      </strong>
                      .
                    </p>
                  )}
                </div>

                <div className="mt-4 hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#24372D] text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                        <th className="pb-2.5 pr-3">Ear tag / Animal</th>
                        <th className="pb-2.5 pr-3">Species &amp; breed</th>
                        <th className="pb-2.5 pr-3">Record readiness</th>
                        <th className="pb-2.5 pr-3 text-right">Recorded value</th>
                        <th className="pb-2.5 text-right">
                          Sample budget ({herdPreviewRatePct.toFixed(1)}%/yr)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1D2D25]">
                      {animals.slice(0, 8).map((animal) => {
                        const val = animal.purchasePriceKsh ?? 0;
                        const estPrem = val * (herdPreviewRatePct / 100);
                        const hasTag = animal.tagNumber.trim().length > 0;
                        const isHealthy = animal.status === 'Healthy';
                        return (
                          <tr key={animal.id} className="hover:bg-[#0C1713]">
                            <td className="py-3 pr-3">
                              <p className="font-bold text-[#F0F5F2]">{animal.name}</p>
                              <p className="font-mono text-[11px] text-[#829189]">
                                {hasTag ? animal.tagNumber : 'No ear tag'}
                              </p>
                            </td>
                            <td className="py-3 pr-3 text-[#C4D0C9]">
                              {animal.species} · {animal.breed}
                            </td>
                            <td className="py-3 pr-3">
                              {hasTag && isHealthy && val > 0 ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/35 bg-[#34D399]/10 px-2 py-0.5 text-[10px] font-bold text-[#6EE7B7]">
                                  <CheckCircle2 className="size-3" /> Records ready
                                </span>
                              ) : !isHealthy ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#FB7185]/35 bg-[#FB7185]/10 px-2 py-0.5 text-[10px] font-bold text-[#FDA4AF]">
                                  <HeartPulse className="size-3" /> Vet review needed
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#FBBF24]/35 bg-[#FBBF24]/10 px-2 py-0.5 text-[10px] font-bold text-[#FCD34D]">
                                  <AlertTriangle className="size-3" /> Add value / tag
                                </span>
                              )}
                            </td>
                            <td className="py-3 pr-3 text-right font-mono font-semibold text-[#E7EFEA]">
                              {val > 0 ? formatCurrency(val, currency) : '—'}
                            </td>
                            <td className="py-3 text-right font-mono font-bold text-[#6EE7B7]">
                              {val > 0 ? formatCurrency(estPrem, currency) : 'Set value'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {animals.length > 8 && (
                    <p className="mt-3 text-right text-[11px] text-[#829189]">
                      Showing 8 of {animals.length} registered animals. Total valued herd:{' '}
                      <strong className="font-mono text-[#E7EFEA]">
                        {formatCurrency(herdMetrics.totalAssetValue, currency)}
                      </strong>
                      .
                    </p>
                  )}
                </div>
              </>
            )}
          </section>

          {/* 4-Step Kenyan Livestock Claims & KVB Vet Protocol */}
          <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-5">
            <div className="flex flex-col justify-between gap-3 border-b border-[#24372D] pb-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <Stethoscope className="size-4 text-[#60A5FA]" />
                  <h2 className="text-base font-bold text-[#F0F5F2]">
                    Standard livestock claims &amp; veterinary verification protocol
                  </h2>
                </div>
                <p className="mt-1 text-xs text-[#829189]">
                  General steps expected by Kenyan insurers (always follow the exact instructions in
                  your Old Mutual or Britam policy document).
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('vet')}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#60A5FA]/50 bg-[#152836] px-3.5 text-xs font-semibold text-[#BFDBFE] transition-colors hover:border-[#93C5FD] hover:bg-[#1B3447] hover:text-white"
              >
                <Stethoscope className="size-3.5" />
                Book a KVB Veterinarian
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  step: '01',
                  title: 'Notify insurer promptly',
                  detail:
                    'Alert your insurer immediately upon severe illness, accident, or mortality. Never bury or dispose of a carcass before insurer authorization.',
                },
                {
                  step: '02',
                  title: 'Registered vet verification',
                  detail:
                    'Engage a KVB-registered veterinarian for emergency slaughter recommendation or post-mortem report plus clear ear-tag & carcass photos.',
                },
                {
                  step: '03',
                  title: 'Police / local authority report',
                  detail:
                    'For stock theft, transit accidents, or natural disasters, obtain an official Police Abstract or local authority report promptly.',
                },
                {
                  step: '04',
                  title: 'Submit directly to insurer',
                  detail:
                    'Lodge your completed claim form, vet report, and ID proof directly through Old Mutual or Britam Connect — never through third parties.',
                },
              ].map((phase) => (
                <div
                  key={phase.step}
                  className="rounded-lg border border-[#24372D] bg-[#0B1511] p-3.5"
                >
                  <span className="font-mono text-[11px] font-extrabold text-[#34D399]">
                    STEP {phase.step}
                  </span>
                  <h3 className="mt-1 text-sm font-bold text-[#F0F5F2]">{phase.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#829189]">{phase.detail}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: BUDGET CALCULATORS & DOCUMENT PREP DOSSIER                   */}
      {/* =================================================================== */}
      {activeTab === 'calculators' && (
        <div className="space-y-6">
          <div className="grid gap-5 xl:grid-cols-2">
            {/* Calculator 1: Loan Repayment Budget Planner */}
            <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-5">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#24372D] pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Banknote className="size-4 text-[#34D399]" />
                    <h2 className="text-base font-bold text-[#F0F5F2]">
                      Loan repayment budget planner
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-[#829189]">
                    Scenario: <span className="font-semibold text-[#C4D0C9]">{simSourceLabel}</span>
                  </p>
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-[#24372D] bg-[#0B1511] p-0.5">
                  <button
                    type="button"
                    onClick={() => setSimBasis('reducing')}
                    className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition-colors ${
                      simBasis === 'reducing'
                        ? 'bg-[#34D399]/15 text-[#6EE7B7]'
                        : 'text-[#829189] hover:text-white'
                    }`}
                  >
                    Reducing bal.
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimBasis('flat')}
                    className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition-colors ${
                      simBasis === 'flat'
                        ? 'bg-[#FBBF24]/15 text-[#FCD34D]'
                        : 'text-[#829189] hover:text-white'
                    }`}
                  >
                    Flat rate
                  </button>
                </div>
              </div>

              <p className="mt-3 rounded-lg border border-[#24372D] bg-[#0C1713] px-3 py-2 text-[11px] text-[#9AA9A0]">
                Enter the exact amount, tenor, and interest rate quoted directly by KCB, KWFT,
                Juhudi Kilimo, or EP Capital to test monthly affordability against your milk yield.
              </p>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Loan amount ({currency})
                  <input
                    type="number"
                    min={10000}
                    max={250000000}
                    step={10000}
                    value={simPrincipal}
                    onChange={(e) => {
                      setSimPrincipal(Math.max(0, Number(e.target.value) || 0));
                      setSimSourceLabel('Custom budget scenario');
                    }}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 font-mono text-sm text-[#F0F5F2] outline-none focus:border-[#34D399]"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Quoted annual interest rate (% p.a.)
                  <input
                    type="number"
                    min={1}
                    max={45}
                    step={0.5}
                    value={simRatePct}
                    onChange={(e) => {
                      setSimRatePct(Math.max(0, Number(e.target.value) || 0));
                      setSimSourceLabel('Custom budget scenario');
                    }}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 font-mono text-sm text-[#F0F5F2] outline-none focus:border-[#34D399]"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Repayment tenor (months)
                  <input
                    type="number"
                    min={1}
                    max={72}
                    step={1}
                    value={simMonths}
                    onChange={(e) => {
                      setSimMonths(Math.max(1, Number(e.target.value) || 1));
                      setSimSourceLabel('Custom budget scenario');
                    }}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 font-mono text-sm text-[#F0F5F2] outline-none focus:border-[#34D399]"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Grace period (months, 0–6)
                  <input
                    type="number"
                    min={0}
                    max={6}
                    step={1}
                    value={simGraceMonths}
                    onChange={(e) =>
                      setSimGraceMonths(Math.max(0, Math.min(6, Number(e.target.value) || 0)))
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 font-mono text-sm text-[#F0F5F2] outline-none focus:border-[#34D399]"
                  />
                </label>
              </div>

              <div className="mt-5 rounded-xl border border-[#24372D] bg-[#0B1511] p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-[#829189]">
                    Estimated monthly installment
                  </span>
                  <span className="font-mono text-2xl font-extrabold text-[#6EE7B7]">
                    {formatCurrency(loanSimulation.monthlyInstallment, currency)}
                  </span>
                </div>

                <div className="mt-3">
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#182720]">
                    <div
                      className="bg-[#34D399]"
                      style={{ width: `${loanSimulation.principalSharePct}%` }}
                    />
                    <div
                      className="bg-[#FBBF24]"
                      style={{ width: `${loanSimulation.interestSharePct}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-[#829189]">
                    <span>
                      Principal ({loanSimulation.principalSharePct}%):{' '}
                      <strong className="font-mono text-[#E7EFEA]">
                        {formatCurrency(simPrincipal, currency)}
                      </strong>
                    </span>
                    <span>
                      Interest ({loanSimulation.interestSharePct}%):{' '}
                      <strong className="font-mono text-[#FCD34D]">
                        {formatCurrency(loanSimulation.totalInterest, currency)}
                      </strong>
                    </span>
                  </div>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#1D2D25] pt-3.5 text-xs">
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                      Total payable (excl. fees)
                    </dt>
                    <dd className="mt-0.5 font-mono font-bold text-[#F0F5F2]">
                      {formatCurrency(loanSimulation.totalPayable, currency)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-[#718178]">
                      Milk-litre equivalent
                    </dt>
                    <dd className="mt-0.5 font-mono font-bold text-[#67E8F9]">
                      {loanSimulation.requiredLitresPerDay.toFixed(1)} L/day{' '}
                      <span className="font-sans text-[10px] font-normal text-[#829189]">
                        (@ {currency} {milkPricePerLitre}/L)
                      </span>
                    </dd>
                  </div>
                </dl>

                <div className="mt-3.5 space-y-2 border-t border-[#1D2D25] pt-3 text-[11px]">
                  <p className="flex items-start gap-2 text-[#9AA9A0]">
                    <TrendingUp className="mt-0.5 size-3.5 shrink-0 text-[#34D399]" />
                    <span>
                      {simBasis === 'reducing' ? (
                        <>
                          A <strong className="text-[#6EE7B7]">reducing balance</strong> schedule
                          saves{' '}
                          <strong className="font-mono text-[#F0F5F2]">
                            {formatCurrency(loanSimulation.reducingSavingsVsFlat, currency)}
                          </strong>{' '}
                          compared to a {simRatePct}% flat-rate quote.
                        </>
                      ) : (
                        <>
                          Comparing against a{' '}
                          <strong className="text-[#FCD34D]">reducing balance</strong> schedule
                          would save{' '}
                          <strong className="font-mono text-[#F0F5F2]">
                            {formatCurrency(loanSimulation.reducingSavingsVsFlat, currency)}
                          </strong>{' '}
                          in interest.
                        </>
                      )}
                    </span>
                  </p>
                  {loanSimulation.dscrRatio !== null ? (
                    <p className="flex items-start gap-2 text-[#9AA9A0]">
                      <CalendarClock className="mt-0.5 size-3.5 shrink-0 text-[#60A5FA]" />
                      <span>
                        Your recorded 30-day milk revenue covers this installment{' '}
                        <strong
                          className={`font-mono ${
                            loanSimulation.dscrRatio >= 1.5
                              ? 'text-[#6EE7B7]'
                              : loanSimulation.dscrRatio >= 1
                                ? 'text-[#FCD34D]'
                                : 'text-[#FDA4AF]'
                          }`}
                        >
                          {loanSimulation.dscrRatio.toFixed(2)}×
                        </strong>{' '}
                        (lenders typically look for comfortable cashflow headroom).
                      </span>
                    </p>
                  ) : (
                    <p className="flex items-start gap-2 text-[#829189]">
                      <CalendarClock className="mt-0.5 size-3.5 shrink-0 text-[#60A5FA]" />
                      <span>
                        Log daily milk yields in Farm insights to compare installments against your
                        farm cashflow.
                      </span>
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* Calculator 2: Livestock Insurance Budget Estimator */}
            <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-5">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#24372D] pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="size-4 text-[#60A5FA]" />
                    <h2 className="text-base font-bold text-[#F0F5F2]">
                      Livestock cover budget estimator
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-[#829189]">
                    Scenario: <span className="font-semibold text-[#C4D0C9]">{covSourceLabel}</span>
                  </p>
                </div>
                <span className="rounded-md border border-[#60A5FA]/30 bg-[#60A5FA]/10 px-2 py-1 font-mono text-[10px] font-bold text-[#93C5FD]">
                  {coverSimulation.tluTotal.toFixed(1)} TLU
                </span>
              </div>

              <p className="mt-3 rounded-lg border border-[#24372D] bg-[#0C1713] px-3 py-2 text-[11px] text-[#9AA9A0]">
                Illustrative planning estimate only. Request an official quote directly from Old
                Mutual Kenya (indicative 4%–9% range) or Britam Connect (from KSh 12,000).
              </p>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#C4D0C9] sm:col-span-2">
                  Livestock class
                  <select
                    value={covClass}
                    onChange={(e) => {
                      const nextClass = e.target.value as LivestockCoverClass;
                      setCovClass(nextClass);
                      setCovAvgValue(LIVESTOCK_CLASS_DEFAULTS[nextClass].defaultValueKsh);
                    }}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 text-xs font-medium text-[#F0F5F2] outline-none focus:border-[#34D399]"
                  >
                    {(Object.keys(LIVESTOCK_CLASS_DEFAULTS) as LivestockCoverClass[]).map((key) => (
                      <option key={key} value={key}>
                        {LIVESTOCK_CLASS_DEFAULTS[key].label}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1 block text-[11px] font-normal text-[#829189]">
                    {LIVESTOCK_CLASS_DEFAULTS[covClass].tip}
                  </span>
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Number of head to budget for
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    step={1}
                    value={covHeadCount}
                    onChange={(e) => setCovHeadCount(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 font-mono text-sm text-[#F0F5F2] outline-none focus:border-[#34D399]"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Avg. value per head ({currency})
                  <input
                    type="number"
                    min={2000}
                    max={1000000}
                    step={5000}
                    value={covAvgValue}
                    onChange={(e) => setCovAvgValue(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#2A4033] bg-[#0B1511] px-3 font-mono text-sm text-[#F0F5F2] outline-none focus:border-[#34D399]"
                  />
                </label>

                <div className="sm:col-span-2">
                  <span className="block text-xs font-semibold text-[#C4D0C9]">
                    Sample annual rate (% of sum insured)
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      { label: '4.0% Low', rate: 4.0 },
                      { label: '5.0% Mid', rate: 5.0 },
                      { label: '7.0% High', rate: 7.0 },
                      { label: '9.0% Max', rate: 9.0 },
                    ].map((tier) => (
                      <button
                        key={tier.label}
                        type="button"
                        onClick={() => {
                          setCovRatePct(tier.rate);
                          setCovSourceLabel(`Sample rate (${tier.label})`);
                        }}
                        className={`min-h-9 rounded-lg border px-2 text-[11px] font-bold transition-colors ${
                          covRatePct === tier.rate
                            ? 'border-[#34D399]/50 bg-[#34D399]/15 text-[#6EE7B7]'
                            : 'border-[#24372D] bg-[#0B1511] text-[#829189] hover:text-white'
                        }`}
                      >
                        {tier.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[#24372D] bg-[#0B1511] px-3.5 py-2.5 text-xs">
                <span className="min-w-0 text-[#C4D0C9]">
                  Include Kenyan statutory levies{' '}
                  <span className="text-[11px] text-[#829189]">
                    (0.20% IRA + 0.25% PCF + KSh 40 Stamp Duty)
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={includeStatutoryLevies}
                  onChange={(e) => setIncludeStatutoryLevies(e.target.checked)}
                  className="size-4 shrink-0 accent-[#34D399]"
                />
              </label>

              <div className="mt-4 rounded-xl border border-[#24372D] bg-[#0B1511] p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-[#829189]">
                    Illustrative annual budget
                  </span>
                  <span className="font-mono text-2xl font-extrabold text-[#93C5FD]">
                    {formatCurrency(coverSimulation.totalAnnualPremium, currency)}
                  </span>
                </div>

                <dl className="mt-3.5 space-y-2 border-t border-[#1D2D25] pt-3 text-xs">
                  <div className="flex items-start justify-between gap-3 text-[#9AA9A0]">
                    <dt>Total sum insured ({covHeadCount} head)</dt>
                    <dd className="shrink-0 text-right font-mono font-semibold text-[#F0F5F2]">
                      {formatCurrency(coverSimulation.sumInsured, currency)}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3 text-[#9AA9A0]">
                    <dt>Sample base premium ({covRatePct.toFixed(1)}%)</dt>
                    <dd className="shrink-0 text-right font-mono font-semibold text-[#E7EFEA]">
                      {formatCurrency(coverSimulation.basePremium, currency)}
                    </dd>
                  </div>
                  {includeStatutoryLevies && (
                    <div className="flex items-start justify-between gap-3 text-[#9AA9A0]">
                      <dt>IRA Training Levy + PCF (0.45%) &amp; Stamp Duty</dt>
                      <dd className="shrink-0 text-right font-mono font-semibold text-[#E7EFEA]">
                        {formatCurrency(
                          coverSimulation.iraAndPcfLevy + coverSimulation.stampDuty,
                          currency,
                        )}
                      </dd>
                    </div>
                  )}
                  <div className="flex items-start justify-between gap-3 border-t border-[#1D2D25] pt-2 text-[#9AA9A0]">
                    <dt>Monthly budgeting equivalent</dt>
                    <dd className="shrink-0 text-right font-mono font-bold text-[#6EE7B7]">
                      {formatCurrency(coverSimulation.monthlyEquivalent, currency)}/mo
                    </dd>
                  </div>
                </dl>
              </div>
            </section>
          </div>

          {/* Document Prep Checklist */}
          <section className="rounded-xl border border-[#24372D] bg-[#111D18] p-5">
            <div className="flex flex-col justify-between gap-2 border-b border-[#24372D] pb-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <FileCheck2 className="size-4 text-[#34D399]" />
                  <h2 className="text-base font-bold text-[#F0F5F2]">
                    Document preparation checklist
                  </h2>
                </div>
                <p className="mt-1 text-xs text-[#829189]">
                  Gather these records before submitting an application directly on a provider’s
                  website or branch.
                </p>
              </div>
              <span className="rounded-full border border-[#2A4033] bg-[#0B1511] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#9AA9A0]">
                Prepare before applying externally
              </span>
            </div>

            <div className="mt-4 grid gap-5 md:grid-cols-2">
              <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-4">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6EE7B7]">
                  <Landmark className="size-3.5" /> For Livestock Loans (KCB · KWFT · Juhudi · EP
                  Capital)
                </h3>
                <ul className="mt-3 space-y-2 text-xs text-[#C4D0C9]">
                  {[
                    {
                      text: 'Herd Asset Register & Ear-Tag Schedule',
                      inApp: herdMetrics.totalAnimals > 0,
                      tag: 'Olerai Ranchly',
                    },
                    {
                      text: 'Milk Yield & Farm Production History',
                      inApp: herdMetrics.milkLast30Litres > 0,
                      tag: 'Olerai Ranchly',
                    },
                    {
                      text: 'National ID / Passport & KRA PIN Certificate',
                      inApp: false,
                      tag: 'KYC Doc',
                    },
                    {
                      text: '6-Month Bank or M-Pesa Statements & Proof of Equity (e.g. 20% for KCB)',
                      inApp: false,
                      tag: 'Financial Proof',
                    },
                    {
                      text: 'Land Ownership / Lease Proof, Group Guarantors, or Security Docs',
                      inApp: false,
                      tag: 'Eligibility / Security',
                    },
                  ].map((doc) => (
                    <li key={doc.text} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <CheckCircle2
                          className={`size-3.5 shrink-0 ${
                            doc.inApp ? 'text-[#34D399]' : 'text-[#4B5D53]'
                          }`}
                        />
                        <span>{doc.text}</span>
                      </span>
                      <span
                        className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold ${
                          doc.inApp
                            ? 'bg-[#34D399]/15 text-[#6EE7B7]'
                            : 'bg-[#17261F] text-[#829189]'
                        }`}
                      >
                        {doc.inApp ? 'In dashboard' : doc.tag}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-4">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#93C5FD]">
                  <ShieldCheck className="size-3.5" /> For Livestock Insurance (Old Mutual · Britam
                  Connect)
                </h3>
                <ul className="mt-3 space-y-2 text-xs text-[#C4D0C9]">
                  {[
                    {
                      text: 'Animal Ear-Tag / Tattoo IDs & Herd Valuations',
                      inApp: herdMetrics.taggedCount > 0 && herdMetrics.valuedCount > 0,
                      tag: 'Olerai Ranchly',
                    },
                    {
                      text: 'Vaccination & Treatment History Log',
                      inApp: herdMetrics.vetDocumentedCount > 0 || medicineRecords.length > 0,
                      tag: 'Olerai Ranchly',
                    },
                    {
                      text: 'Registered Veterinarian Health & Valuation Report',
                      inApp: false,
                      tag: 'Vet Inspection',
                    },
                    {
                      text: 'Completed Insurer Proposal Form (species, breed, count & value)',
                      inApp: false,
                      tag: 'Provider Form',
                    },
                    {
                      text: 'Farm Security / Paddock Inspection & Direct Premium Payment',
                      inApp: false,
                      tag: 'Underwriting',
                    },
                  ].map((doc) => (
                    <li key={doc.text} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <CheckCircle2
                          className={`size-3.5 shrink-0 ${
                            doc.inApp ? 'text-[#60A5FA]' : 'text-[#4B5D53]'
                          }`}
                        />
                        <span>{doc.text}</span>
                      </span>
                      <span
                        className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold ${
                          doc.inApp
                            ? 'bg-[#60A5FA]/15 text-[#93C5FD]'
                            : 'bg-[#17261F] text-[#829189]'
                        }`}
                      >
                        {doc.inApp ? 'In dashboard' : doc.tag}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: EXTERNAL LOAN PROVIDER GUIDELINES & CHECKLIST                */}
      {/* =================================================================== */}
      {selectedLoanModal && (
        <div
          className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedLoanModal(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedLoanModal.providerName} ${selectedLoanModal.productName}`}
            className="my-auto flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#2A4033] bg-[#111D18] shadow-2xl"
          >
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#24372D] p-4 sm:p-6">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/30 bg-[#34D399]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#6EE7B7]">
                  {selectedLoanModal.institutionType}
                </span>
                <h2 className="mt-2 break-words text-lg font-bold text-[#F0F5F2]">
                  {selectedLoanModal.providerName} — {selectedLoanModal.productName}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-[#829189]">
                  {selectedLoanModal.officialDomain}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLoanModal(null)}
                aria-label="Close modal"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#2A4033] text-[#9AA9A0] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-xs sm:p-6">
              <p className="leading-relaxed text-[#C4D0C9]">{selectedLoanModal.bestFor}</p>

              <div className="grid grid-cols-1 gap-2.5 rounded-lg border border-[#24372D] bg-[#0B1511] p-3 sm:grid-cols-2">
                <div>
                  <span className="text-[10px] font-bold uppercase text-[#718178]">
                    Published range
                  </span>
                  <p className="mt-0.5 font-mono font-bold text-[#6EE7B7]">
                    {selectedLoanModal.limitLabel}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-[#718178]">
                    Repayment period
                  </span>
                  <p className="mt-0.5 font-medium text-[#F0F5F2]">
                    {selectedLoanModal.tenorLabel}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[10px] font-bold uppercase text-[#718178]">
                    Structure / Access
                  </span>
                  <p className="mt-0.5 font-medium text-[#E7EFEA]">
                    {selectedLoanModal.structureLabel}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#6EE7B7]">
                  Eligibility &amp; service guidelines
                </h3>
                <ul className="mt-2 space-y-1.5">
                  {selectedLoanModal.eligibilityGuidelines.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-[#C4D0C9]">
                      <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-[#34D399]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#829189]">
                  Typical documents to prepare
                </h3>
                <ul className="mt-2 space-y-1.5">
                  {selectedLoanModal.requiredDocs.map((doc) => (
                    <li key={doc} className="flex items-start gap-2 text-[#C4D0C9]">
                      <FileText className="mt-0.5 size-3.5 shrink-0 text-[#60A5FA]" />
                      <span>{doc}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-[#FBBF24]/25 bg-[#FBBF24]/5 p-3 text-[11px] leading-relaxed text-[#FDE68A]">
                <strong className="font-semibold">Independent external provider:</strong> Olerai
                Ranchly does not originate, approve, or disburse loans.{' '}
                {selectedLoanModal.applicationChannelNote}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[#24372D] p-4 sm:px-6">
              <button
                type="button"
                onClick={() => handleLoadLoanIntoSimulator(selectedLoanModal)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#2A4033] px-3.5 text-xs font-semibold text-[#C4D0C9] hover:border-[#34D399]/60 hover:text-white"
              >
                <Calculator className="size-3.5 text-[#34D399]" />
                Budget planner
              </button>
              <a
                href={selectedLoanModal.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#34D399] px-4 text-xs font-bold text-[#07150F] hover:bg-[#6EE7B7]"
              >
                Open {selectedLoanModal.shortName} official site
                <ExternalLink className="size-3.5" />
              </a>
            </div>
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: EXTERNAL INSURER GUIDELINES & EXCLUSIONS                     */}
      {/* =================================================================== */}
      {selectedCoverModal && (
        <div
          className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedCoverModal(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedCoverModal.providerName} ${selectedCoverModal.productName}`}
            className="my-auto flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#2A4033] bg-[#111D18] shadow-2xl"
          >
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#24372D] p-4 sm:p-6">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#60A5FA]/35 bg-[#60A5FA]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#93C5FD]">
                  {selectedCoverModal.regulatorLabel}
                </span>
                <h2 className="mt-2 break-words text-lg font-bold text-[#F0F5F2]">
                  {selectedCoverModal.providerName} — {selectedCoverModal.productName}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-[#829189]">
                  {selectedCoverModal.officialDomain}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCoverModal(null)}
                aria-label="Close modal"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#2A4033] text-[#9AA9A0] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-xs sm:p-6">
              <div className="rounded-lg border border-[#24372D] bg-[#0B1511] p-3">
                <p className="text-[10px] font-bold uppercase text-[#718178]">Target livestock</p>
                <p className="mt-0.5 font-medium text-[#F0F5F2]">
                  {selectedCoverModal.targetLivestock}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase text-[#718178]">
                  Published pricing guidance
                </p>
                <p className="mt-0.5 font-semibold text-[#6EE7B7]">
                  {selectedCoverModal.pricingGuidance}
                </p>
              </div>

              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#6EE7B7]">
                  Application &amp; underwriting guidelines
                </h3>
                <ul className="mt-2 space-y-1.5">
                  {selectedCoverModal.underwritingGuidelines.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-[#C4D0C9]">
                      <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-[#34D399]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#FDA4AF]">
                  Key policy exclusions
                </h3>
                <ul className="mt-2 space-y-1.5">
                  {selectedCoverModal.keyExclusions.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-[#C4D0C9]">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-[#FB7185]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-[#FBBF24]/25 bg-[#FBBF24]/5 p-3 text-[11px] leading-relaxed text-[#FDE68A]">
                <strong className="font-semibold">Independent external insurer:</strong> Olerai
                Ranchly does not broker, underwrite, or sell insurance policies.{' '}
                {selectedCoverModal.applicationChannelNote}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[#24372D] p-4 sm:px-6">
              <button
                type="button"
                onClick={() => handleLoadCoverIntoSimulator(selectedCoverModal)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#2A4033] px-3.5 text-xs font-semibold text-[#C4D0C9] hover:border-[#60A5FA]/60 hover:text-white"
              >
                <Calculator className="size-3.5 text-[#60A5FA]" />
                Budget estimator
              </button>
              <a
                href={selectedCoverModal.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#34D399] px-4 text-xs font-bold text-[#07150F] hover:bg-[#6EE7B7]"
              >
                Open {selectedCoverModal.shortName} official site
                <ExternalLink className="size-3.5" />
              </a>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
