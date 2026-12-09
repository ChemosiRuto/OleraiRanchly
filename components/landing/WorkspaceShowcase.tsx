'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Beaker,
  Beef,
  CalendarDays,
  ClipboardList,
  Package,
  Pill,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Stethoscope,
  Users,
  type LucideIcon,
} from 'lucide-react';
import StartFreeTrigger from '@/components/auth/StartFreeTrigger';
import { WORKSPACE_SELECT_EVENT, type WorkspaceRoleKey } from './HeroWorkspaceDock';
import WorkspaceVideoPreview from './WorkspaceVideoPreview';

type RoleKey = WorkspaceRoleKey;

type CapabilityRow = {
  num: string;
  title: string;
  detail: string;
  icon: LucideIcon;
};

type WorkspaceDefinition = {
  key: RoleKey;
  tabLabel: string;
  shortTag: string;
  eyebrow: string;
  headline: string;
  summary: string;
  ctaLabel: string;
  icon: LucideIcon;
  accentText: string;
  accentDot: string;
  tabActive: string;
  capabilities: CapabilityRow[];
  preview: {
    shellBg: string;
    surfaceBg: string;
    border: string;
    accentHex: string;
    badgeClasses: string;
    workspaceLabel: string;
    navItems: string[];
    activeNav: string;
    kpis: { label: string; value: string; note: string }[];
    ledgerHeading: string;
    ledgerRows: { primary: string; meta: string; status: string; statusTone: string }[];
    syncNote: string;
  };
};

const WORKSPACES: WorkspaceDefinition[] = [
  {
    key: 'farmer',
    tabLabel: 'Farmer',
    shortTag: 'Herd & Market',
    eyebrow: 'WORKSPACE 01 · FARMER',
    headline: 'Every animal, milk log, vet visit, and order in one view.',
    summary:
      'Replace scattered notebooks with structured livestock records synced to your account — connected directly to practicing vets and nearby agro-vets.',
    ctaLabel: 'Open Farmer workspace',
    icon: Beef,
    accentText: 'text-[#063D2D]',
    accentDot: 'bg-[#10B981]',
    tabActive: 'border-[#063D2D] bg-[#063D2D] text-white',
    capabilities: [
      {
        num: '01',
        title: 'Individual herd register & private photos',
        detail:
          'Track ear tag, breed, weight, status, daily morning/evening milk yields, and medicine treatments per animal.',
        icon: ClipboardList,
      },
      {
        num: '02',
        title: 'Live Marketplace & Agro-Vet storefront',
        detail:
          'Browse published agro-vet supplies, place direct orders, or snap a photo to auto-fill your own livestock and feed listings.',
        icon: ShoppingBag,
      },
      {
        num: '03',
        title: 'Vet booking directory & community Q&A',
        detail:
          'View open county veterinarian booking slots, call practitioners directly, and join moderated farmer discussions and field guides.',
        icon: Users,
      },
      {
        num: '04',
        title: 'Farm insights & educational finance tools',
        detail:
          'Review weekly herd reports, milk yield trends, and illustrative herd valuation and cover calculators (non-lender planning tools).',
        icon: BarChart3,
      },
    ],
    preview: {
      shellBg: 'bg-[#0A1410]',
      surfaceBg: 'bg-[#111D18]',
      border: 'border-[#24372D]',
      accentHex: '#34D399',
      badgeClasses: 'border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]',
      workspaceLabel: 'FARMER WORKSPACE',
      navItems: ['Overview', 'My livestock', 'Marketplace', 'Vet & advisory', 'Insights', 'Community'],
      activeNav: 'My livestock',
      kpis: [
        { label: 'Herd tracked', value: 'Tag & photo', note: 'Private Supabase records' },
        { label: 'Daily milk', value: 'AM / PM logs', note: 'Per-animal yield history' },
        { label: 'Agro-store', value: 'Live stock', note: 'Direct shop fulfilment' },
      ],
      ledgerHeading: 'Connected modules inside Farmer dashboard',
      ledgerRows: [
        {
          primary: 'Animal register & medicine logs',
          meta: 'Health status · Breeding · Treatments',
          status: 'Live sync',
          statusTone: 'text-[#6EE7B7]',
        },
        {
          primary: 'Vet & advisory booking slots',
          meta: 'Published by county veterinarians',
          status: 'Direct call',
          statusTone: 'text-[#67E8F9]',
        },
        {
          primary: 'Agro-Vet online orders',
          meta: 'Feeds, dewormers, minerals & equipment',
          status: 'Pay on delivery',
          statusTone: 'text-[#FCD34D]',
        },
      ],
      syncNote: 'Included in your 7-day free trial · KSh 100/month base (+KSh 50 per extra workspace).',
    },
  },
  {
    key: 'veterinarian',
    tabLabel: 'Veterinarian',
    shortTag: 'Clinical & Bookings',
    eyebrow: 'WORKSPACE 02 · VETERINARIAN',
    headline: 'Clinical records, withdrawal stewardship, and farmer bookings.',
    summary:
      'Built for practicing field and clinic veterinarians in Kenya to track animal patients, manage follow-ups, and publish open appointment slots farmers can book.',
    ctaLabel: 'Open Veterinarian workspace',
    icon: Stethoscope,
    accentText: 'text-[#0E7490]',
    accentDot: 'bg-[#06B6D4]',
    tabActive: 'border-[#042230] bg-[#042230] text-white',
    capabilities: [
      {
        num: '01',
        title: 'Patient records & clinical status lifecycle',
        detail:
          'Manage every patient from Healthy and Under care to Critical, Quarantined, or Recovered with complete visit histories.',
        icon: Activity,
      },
      {
        num: '02',
        title: 'Active drug withdrawal & follow-up alerts',
        detail:
          'Track milk and meat antimicrobial withdrawal windows alongside scheduled clinical follow-ups so nothing slips.',
        icon: Pill,
      },
      {
        num: '03',
        title: 'Live farmer booking slots & directory presence',
        detail:
          'Publish clinic or on-farm visit slots straight into the Farmer Vet & Advisory directory, then confirm or complete requests.',
        icon: CalendarDays,
      },
      {
        num: '04',
        title: 'Clinical intelligence & printable reports',
        detail:
          'Log county biosecurity and disease surveillance observations, maintain your KVB registration profile, and print practice reports.',
        icon: Beaker,
      },
    ],
    preview: {
      shellBg: 'bg-[#041822]',
      surfaceBg: 'bg-[#062E40]',
      border: 'border-[#1C3A4A]',
      accentHex: '#22D3EE',
      badgeClasses: 'border-[#22D3EE]/35 bg-[#22D3EE]/10 text-[#67E8F9]',
      workspaceLabel: 'VETERINARIAN WORKSPACE',
      navItems: ['Overview', 'My patients', 'Schedule', 'Bookings', 'Clinical intel', 'Reports'],
      activeNav: 'Bookings',
      kpis: [
        { label: 'Patient states', value: '6 clinical', note: 'Healthy → Quarantined' },
        { label: 'Withdrawals', value: 'Tracked', note: 'Milk & meat timers' },
        { label: 'Directory', value: 'Live slots', note: 'Visible to farmers' },
      ],
      ledgerHeading: 'Connected modules inside Veterinarian dashboard',
      ledgerRows: [
        {
          primary: 'Patient & consultation records',
          meta: 'Owner phone · Location · Treatment plan',
          status: 'Private RLS',
          statusTone: 'text-[#67E8F9]',
        },
        {
          primary: 'Published farm & clinic slots',
          meta: 'Synced with Farmer Vet & Advisory',
          status: 'Live bookings',
          statusTone: 'text-[#6EE7B7]',
        },
        {
          primary: 'Biosecurity & surveillance logs',
          meta: 'County disease watch · Printable summaries',
          status: 'Field ready',
          statusTone: 'text-[#FCD34D]',
        },
      ],
      syncNote: 'Includes KVB license listing & direct farmer phone booking workflow.',
    },
  },
  {
    key: 'agro-chemist',
    tabLabel: 'Agro-Vet',
    shortTag: 'POS & Storefront',
    eyebrow: 'WORKSPACE 03 · AGRO-VET',
    headline: 'Run counter POS, inventory control, and your online shop together.',
    summary:
      'One shop operations hub that connects your back-office stock, expiry alerts, and customer ledger directly to farmers shopping on Olerai Ranchly.',
    ctaLabel: 'Open Agro-Vet workspace',
    icon: ShoppingCart,
    accentText: 'text-[#9A6600]',
    accentDot: 'bg-[#E49B0F]',
    tabActive: 'border-[#4A2D0C] bg-[#4A2D0C] text-white',
    capabilities: [
      {
        num: '01',
        title: 'Online storefront synced to Farmer Marketplace',
        detail:
          'Publish feeds, supplements, equipment, and animal supplies online — farmer orders arrive in real time and auto-adjust stock.',
        icon: ShoppingCart,
      },
      {
        num: '02',
        title: 'Fast walk-in POS & smart inventory tracking',
        detail:
          'Record counter sales across Cash, M-Pesa, or credit while monitoring low-stock thresholds, batch numbers, and expiry dates.',
        icon: Package,
      },
      {
        num: '03',
        title: 'Customer credit ledger & supplier invoices',
        detail:
          'Track overdue farmer balances, supplier bills, restock purchase orders, and printable shop receipts in one place.',
        icon: Receipt,
      },
      {
        num: '04',
        title: 'Shop analytics & licensing readiness',
        detail:
          'Review sales mix, margins, and restock velocity with dedicated PCPB/VMD profile fields and eTIMS-ready invoice records.',
        icon: ShieldCheck,
      },
    ],
    preview: {
      shellBg: 'bg-[#100A03]',
      surfaceBg: 'bg-[#1A1208]',
      border: 'border-[#3A2C17]',
      accentHex: '#FBBF24',
      badgeClasses: 'border-[#FBBF24]/35 bg-[#FBBF24]/10 text-[#FCD34D]',
      workspaceLabel: 'AGRO-VET WORKSPACE',
      navItems: ['Overview', 'Storefront', 'Orders', 'Inventory', 'POS & Debts', 'Analytics'],
      activeNav: 'Orders',
      kpis: [
        { label: 'Counter POS', value: 'Walk-in', note: 'Cash · M-Pesa · Credit' },
        { label: 'Storefront', value: 'Published', note: 'Synced to Farmer app' },
        { label: 'Inventory', value: 'Alerts', note: 'Low stock & expiry' },
      ],
      ledgerHeading: 'Connected modules inside Agro-Vet dashboard',
      ledgerRows: [
        {
          primary: 'Online farmer order queue',
          meta: 'Instant stock deduction on order placement',
          status: 'Live queue',
          statusTone: 'text-[#FCD34D]',
        },
        {
          primary: 'Walk-in POS & customer credit',
          meta: 'Overdue balance flags & printable receipts',
          status: 'Shop ERP',
          statusTone: 'text-[#6EE7B7]',
        },
        {
          primary: 'Supplier invoices & restock plan',
          meta: 'Batch expiry watch · Category margins',
          status: 'Tracked',
          statusTone: 'text-[#67E8F9]',
        },
      ],
      syncNote: 'Physical goods settle directly between shop and farmer outside Play Billing.',
    },
  },
];

export default function WorkspaceShowcase() {
  const [selectedKey, setSelectedKey] = useState<RoleKey>('farmer');
  const active = WORKSPACES.find((w) => w.key === selectedKey) ?? WORKSPACES[0];

  const handleCycleComplete = useCallback(() => {
    setSelectedKey((current) => {
      if (current === 'farmer') return 'veterinarian';
      if (current === 'veterinarian') return 'agro-chemist';
      return 'farmer';
    });
  }, []);

  useEffect(() => {
    const onSelectWorkspace = (event: Event) => {
      const role = (event as CustomEvent<RoleKey>).detail;
      if (role === 'farmer' || role === 'veterinarian' || role === 'agro-chemist') {
        setSelectedKey(role);
      }
    };
    window.addEventListener(WORKSPACE_SELECT_EVENT, onSelectWorkspace);
    return () => window.removeEventListener(WORKSPACE_SELECT_EVENT, onSelectWorkspace);
  }, []);

  return (
    <section
      id="workspaces"
      className="scroll-mt-20 border-b border-zinc-900/10 bg-white py-16 sm:py-20 lg:py-24"
      aria-labelledby="workspaces-heading"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header + Role Switcher */}
        <div className="flex flex-col justify-between gap-6 border-b border-zinc-900/10 pb-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#063D2D]">
              Three focused workspaces · One account
            </p>
            <h2
              id="workspaces-heading"
              className="mt-2.5 text-3xl font-bold tracking-[-0.025em] text-zinc-950 sm:text-4xl"
            >
              Purpose-built for every role in the livestock chain.
            </h2>
          </div>

          {/* Segmented Role Tabs — single crisp control instead of card grids */}
          <div
            role="tablist"
            aria-label="Inspect Olerai Ranchly workspaces"
            className="grid grid-cols-3 gap-1.5 rounded-lg border border-zinc-900/10 bg-[#F7F6F1] p-1 sm:inline-grid sm:w-auto"
          >
            {WORKSPACES.map((ws) => {
              const isSelected = ws.key === active.key;
              const Icon = ws.icon;
              return (
                <button
                  key={ws.key}
                  type="button"
                  role="tab"
                  id={`workspace-tab-${ws.key}`}
                  aria-selected={isSelected}
                  aria-controls={`workspace-panel-${ws.key}`}
                  onClick={() => setSelectedKey(ws.key)}
                  className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-bold transition-all sm:px-4 sm:text-sm ${
                    isSelected
                      ? ws.tabActive
                      : 'border-transparent text-zinc-700 hover:bg-white hover:text-zinc-950'
                  }`}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  <span>{ws.tabLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Workspace Split Panel: Editorial Capability Ledger + Live Architecture Preview */}
        <div
          id={`workspace-panel-${active.key}`}
          role="tabpanel"
          aria-labelledby={`workspace-tab-${active.key}`}
          className="mt-10 grid items-start gap-10 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-14"
        >
          {/* Left: Clean hairline capability ledger (no boxes/cards) */}
          <div className="min-w-0">
            <p className={`text-[11px] font-bold uppercase tracking-[0.18em] ${active.accentText}`}>
              {active.eyebrow}
            </p>
            <h3 className="mt-2.5 text-2xl font-bold tracking-[-0.02em] text-zinc-950 sm:text-3xl">
              {active.headline}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 sm:text-base">
              {active.summary}
            </p>

            <ol className="mt-7 divide-y divide-zinc-900/10 border-y border-zinc-900/10">
              {active.capabilities.map((cap) => {
                const CapIcon = cap.icon;
                return (
                  <li key={cap.num} className="grid grid-cols-[auto_1fr] gap-4 py-4">
                    <div className="flex items-start gap-3 pt-0.5">
                      <span className="font-mono text-xs font-semibold text-zinc-400">
                        {cap.num}
                      </span>
                      <CapIcon
                        aria-hidden="true"
                        className={`size-4 shrink-0 ${active.accentText}`}
                      />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-zinc-950 sm:text-base">{cap.title}</h4>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-600 sm:text-sm">
                        {cap.detail}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <StartFreeTrigger className="h-11 rounded-md bg-[#063D2D] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#08523D]">
                {active.ctaLabel}
                <ArrowRight aria-hidden="true" className="ml-2 size-4" />
              </StartFreeTrigger>
              <span className="text-xs text-zinc-500">
                Add or switch roles anytime inside the Member Portal.
              </span>
            </div>
          </div>

          {/* Right: Animated Desktop-Mode Dashboard Video Preview */}
          <div className="min-w-0">
            <WorkspaceVideoPreview
              activeRole={active.key}
              onCycleComplete={handleCycleComplete}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
