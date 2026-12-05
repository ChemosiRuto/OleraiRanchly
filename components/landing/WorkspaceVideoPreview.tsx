'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Beaker,
  Beef,
  Bell,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  CloudSun,
  CreditCard,
  Package,
  Pill,
  Receipt,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Stethoscope,
  Users,
} from 'lucide-react';
import BrandLogo from '@/components/brand/BrandLogo';
import type { WorkspaceRoleKey } from './HeroWorkspaceDock';

type WorkspaceVideoPreviewProps = {
  activeRole: WorkspaceRoleKey;
  onCycleComplete: () => void;
};

/**
 * Each dashboard reel has 3 choreographed beats (2.4s each = 7.2s total per dashboard).
 * Beat 0 -> Beat 1 -> Beat 2 -> automatically progresses to the next dashboard.
 * No playback controls, no duration/length indicator, and users cannot stop or pause it.
 */
const BEAT_DURATION_MS = 2600;
const BEATS_PER_DASH = 3;

const VIRTUAL_WIDTH = 760;
const VIRTUAL_HEIGHT = 445;

type CursorPose = {
  approachX: number;
  approachY: number;
  x: number; // px in 760x445 virtual desktop coordinates
  y: number;
  clicking?: boolean;
  ringColor: string;
  callout?: string;
};

const CURSOR_SCRIPT: Record<WorkspaceRoleKey, CursorPose[]> = {
  farmer: [
    // Beat 0: Cursor enters via Overview nav -> glides onto Herd Health & Daily Milk curve
    {
      approachX: 96,
      approachY: 162,
      x: 560,
      y: 218,
      ringColor: '#34D399',
      callout: 'Live milk trend · +14 L vs yesterday',
    },
    // Beat 1: Cursor clicks Marketplace sidebar -> glides onto Photo Auto-Detect bar
    {
      approachX: 96,
      approachY: 216,
      x: 455,
      y: 148,
      clicking: true,
      ringColor: '#22D3EE',
      callout: 'AI photo detect · Auto-fills listing & breed',
    },
    // Beat 2: Cursor clicks Vet & advisory -> glides onto Book Visit CTA
    {
      approachX: 96,
      approachY: 244,
      x: 676,
      y: 186,
      clicking: true,
      ringColor: '#34D399',
      callout: 'Instant slot request · Direct vet call',
    },
  ],
  veterinarian: [
    // Beat 0: Cursor enters My patients -> hovers active Friesian patient row
    {
      approachX: 96,
      approachY: 188,
      x: 500,
      y: 162,
      ringColor: '#22D3EE',
      callout: '6-state clinical status · Full case history',
    },
    // Beat 1: Cursor clicks Clinical intel -> hovers Drug Withdrawal countdown guard
    {
      approachX: 96,
      approachY: 272,
      x: 342,
      y: 226,
      clicking: true,
      ringColor: '#FBBF24',
      callout: 'Live withdrawal guard · Zero residue risk',
    },
    // Beat 2: Cursor clicks Bookings -> hovers Confirm Visit button
    {
      approachX: 96,
      approachY: 244,
      x: 668,
      y: 154,
      clicking: true,
      ringColor: '#22D3EE',
      callout: 'Confirmed visit · Synced to Farmer app',
    },
  ],
  'agro-chemist': [
    // Beat 0: Cursor enters Online Orders -> hovers Confirm & Pack on live farmer order
    {
      approachX: 96,
      approachY: 216,
      x: 666,
      y: 158,
      clicking: true,
      ringColor: '#FBBF24',
      callout: 'Live farmer order · Auto-deducts stock',
    },
    // Beat 1: Cursor clicks Walk-in POS -> hovers Complete Sale · M-Pesa
    {
      approachX: 96,
      approachY: 244,
      x: 616,
      y: 226,
      clicking: true,
      ringColor: '#34D399',
      callout: 'Fast counter POS · Receipt & ledger sync',
    },
    // Beat 2: Cursor clicks Inventory -> hovers Low-Stock & Expiry radar badge
    {
      approachX: 96,
      approachY: 272,
      x: 656,
      y: 140,
      ringColor: '#FB7185',
      callout: 'Expiry & reorder radar · Never run dry',
    },
  ],
};

function VirtualCursor({
  pose,
  settled,
  hovered,
}: {
  pose: CursorPose;
  settled: boolean;
  hovered: boolean;
}) {
  const posX = settled ? pose.x : pose.approachX;
  const posY = settled ? pose.y : pose.approachY;
  const flipLeft = posX > 460;
  const flipUp = posY > 380;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 z-40 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
      style={{
        transform: `translate3d(${posX}px, ${posY}px, 0)`,
      }}
    >
      {/* Expanding spotlight hover halo */}
      <span
        className="absolute -left-5 -top-5 block size-10 rounded-full opacity-45 blur-[1px] transition-all duration-500"
        style={{
          background: `radial-gradient(circle, ${pose.ringColor}77 0%, transparent 70%)`,
          transform: hovered ? 'scale(1.4)' : 'scale(1)',
        }}
      />
      {settled && pose.clicking && (
        <span
          className="absolute -left-3.5 -top-3.5 block size-7 animate-ping rounded-full border-2 opacity-65"
          style={{ borderColor: pose.ringColor }}
        />
      )}

      {/* Crisp desktop arrow pointer SVG */}
      <svg
        width="22"
        height="26"
        viewBox="0 0 22 26"
        fill="none"
        className="relative drop-shadow-[0_4px_8px_rgba(0,0,0,0.65)]"
      >
        <path
          d="M2.2 1.8L19.4 13.5L11.7 14.8L15.1 22.4L11.9 23.8L8.5 16.2L3.2 21.1L2.2 1.8Z"
          fill="#FFFFFF"
          stroke="#06140E"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>

      {/* Floating hover highlight callout pill — appears as cursor settles on the feature */}
      {pose.callout && (
        <div
          className={`absolute whitespace-nowrap rounded-md border px-2.5 py-1 text-[10px] font-bold tracking-tight text-white shadow-[0_10px_24px_rgba(0,0,0,0.55)] backdrop-blur-md transition-all duration-300 ${
            flipLeft ? 'right-5' : 'left-5'
          } ${flipUp ? '-top-8' : 'top-5'} ${
            settled ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0'
          }`}
          style={{
            borderColor: `${pose.ringColor}77`,
            backgroundColor: 'rgba(6, 18, 14, 0.94)',
          }}
        >
          <span
            className="mr-1.5 inline-block size-1.5 rounded-full align-middle"
            style={{ backgroundColor: pose.ringColor }}
          />
          {pose.callout}
        </div>
      )}
    </div>
  );
}

function FarmerDesktopReel({ beat }: { beat: number }) {
  const activeNav = beat === 0 ? 'Overview' : beat === 1 ? 'Marketplace' : 'Vet & advisory';

  return (
    <div className="flex h-full w-full bg-[#0A1410] text-[#F0F5F2]">
      {/* Desktop Sidebar */}
      <aside className="flex w-[166px] shrink-0 flex-col border-r border-[#1F3429] bg-[#09140F] p-3">
        <div className="border-b border-white/[0.07] pb-2.5">
          <BrandLogo theme="farmer" size={34} compact subtitle="FARMER WORKSPACE" />
        </div>

        <div className="mt-2.5 rounded border border-[#24372D] bg-[#0F2018] px-2.5 py-1.5">
          <p className="text-[7px] font-bold uppercase tracking-[0.14em] text-[#6EE7B7]">
            Active role
          </p>
          <p className="flex items-center gap-1.5 text-[10px] font-bold text-white">
            <Beef className="size-3 text-[#34D399]" /> Farmer
          </p>
        </div>

        <nav className="mt-3 flex-1 space-y-0.5 text-[10px] font-semibold">
          {[
            { label: 'Overview', icon: Activity },
            { label: 'My livestock', icon: Beef, badge: '24' },
            { label: 'Marketplace', icon: ShoppingBag },
            { label: 'Vet & advisory', icon: Stethoscope },
            { label: 'Farm Insights', icon: BarChart3 },
            { label: 'Community', icon: Users },
          ].map((item) => {
            const Icon = item.icon;
            const current = item.label === activeNav;
            return (
              <div
                key={item.label}
                className={`flex items-center gap-2 rounded-r border-l-2 px-2 py-1.5 transition-colors duration-300 ${
                  current
                    ? 'border-[#34D399] bg-[#34D399]/15 text-white'
                    : 'border-transparent text-[#8DA096]'
                }`}
              >
                <Icon className={`size-3 ${current ? 'text-[#34D399]' : 'text-[#6A7D73]'}`} />
                <span className="flex-1 truncate">{item.label}</span>
                {item.badge && (
                  <span className="rounded-full bg-[#34D399]/15 px-1.5 py-0.5 text-[8px] font-bold text-[#6EE7B7]">
                    {item.badge}
                  </span>
                )}
              </div>
            );
          })}
        </nav>

        <div className="rounded border border-[#34D399]/20 bg-[#34D399]/[0.06] px-2 py-1.5 text-[8px] font-bold text-[#6EE7B7]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="size-3" /> Synced to Supabase
          </span>
        </div>
      </aside>

      {/* Main Desktop Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <div className="flex items-center justify-between border-b border-[#1F3429] bg-[#0B1611] px-4 py-2.5">
          <div className="flex w-60 items-center gap-2 rounded border border-[#24372D] bg-[#0A1410] px-2.5 py-1 text-[10px] text-[#6E8077]">
            <Search className="size-3" /> Search herd, listings, vets...
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded border border-[#24372D] bg-[#111D18] px-2 py-1 text-[9px] text-[#C4D0C9]">
              <CloudSun className="size-3 text-[#67E8F9]" /> 24°C Kericho
            </span>
            <span className="flex size-6 items-center justify-center rounded border border-[#24372D] bg-[#111D18] text-[#9AA9A0]">
              <Bell className="size-3" />
            </span>
            <span className="flex size-6 items-center justify-center rounded bg-[#34D399] text-[9px] font-black text-[#061810]">
              RK
            </span>
          </div>
        </div>

        {/* Dynamic Desktop Canvas per Beat */}
        <div className="relative flex-1 overflow-hidden p-4">
          {beat === 0 && (
            <div className="space-y-3 animate-in fade-in duration-300">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-[#34D399]">
                    FARM OVERVIEW / LIVE HERD DATA
                  </p>
                  <h4 className="mt-0.5 text-lg font-bold text-white">Welcome back, Kiprop.</h4>
                </div>
                <span className="rounded-md bg-[#34D399] px-2.5 py-1 text-[10px] font-bold text-[#07150F]">
                  + Add animal
                </span>
              </div>

              {/* Herd Health & Milk Highlight Panel (Cursor Target) */}
              <div className="rounded-lg border border-[#34D399]/60 bg-[#111D18] p-3.5 shadow-[0_0_28px_rgba(52,211,153,0.16)]">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[8px] font-bold uppercase tracking-[0.14em] text-[#829189]">
                      Herd at a glance
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-white">
                      24 <span className="text-xs font-normal text-[#9AA9A0]">animals tracked</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-[#34D399]/40 bg-[#34D399]/15 px-2.5 py-1 font-mono text-[11px] font-bold text-[#6EE7B7]">
                      MILK TODAY · 184 L
                    </span>
                  </div>
                </div>

                {/* Health progress bar */}
                <div className="mt-3">
                  <div className="flex justify-between text-[9px] font-semibold">
                    <span className="text-[#6EE7B7]">Healthy · 22 (92%)</span>
                    <span className="text-[#FCD34D]">Due soon · 2</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#0A1410]">
                    <div className="h-full w-[92%] rounded-full bg-gradient-to-r from-[#10B981] to-[#34D399]" />
                  </div>
                </div>

                {/* Animated 7-day Milk Sparkline */}
                <div className="mt-3 rounded border border-[#24372D] bg-[#0B1511] p-2.5">
                  <div className="flex items-center justify-between text-[9px]">
                    <span className="font-semibold text-[#C4D0C9]">7-day milk production (L)</span>
                    <span className="font-mono font-bold text-[#6EE7B7]">↑ +8.2%</span>
                  </div>
                  <svg viewBox="0 0 420 56" className="mt-1.5 h-12 w-full">
                    <defs>
                      <linearGradient id="milkGradDemo" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#34D399" stopOpacity="0.38" />
                        <stop offset="100%" stopColor="#34D399" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M0 44 L70 36 L140 38 L210 26 L280 28 L350 16 L420 10 L420 56 L0 56 Z"
                      fill="url(#milkGradDemo)"
                    />
                    <path
                      d="M0 44 L70 36 L140 38 L210 26 L280 28 L350 16 L420 10"
                      fill="none"
                      stroke="#34D399"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <circle cx="420" cy="10" r="4" fill="#6EE7B7" />
                  </svg>
                </div>
              </div>

              {/* Quick bottom row */}
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { label: 'Tag KE-402', title: 'Chebet · Friesian', tone: 'text-[#6EE7B7]', val: '22 L/day' },
                  { label: 'Tag KE-319', title: 'Siti · Ayrshire', tone: 'text-[#67E8F9]', val: '18 L/day' },
                  { label: 'Treatment', title: 'Deworming logged', tone: 'text-[#FCD34D]', val: 'Cleared' },
                ].map((card) => (
                  <div key={card.label} className="rounded-md border border-[#24372D] bg-[#111D18] p-2.5">
                    <p className="font-mono text-[8px] text-[#7A8A82]">{card.label}</p>
                    <p className="mt-0.5 truncate text-[10px] font-bold text-white">{card.title}</p>
                    <p className={`mt-1 font-mono text-[10px] font-bold ${card.tone}`}>{card.val}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {beat === 1 && (
            <div className="space-y-3 animate-in fade-in duration-300">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-[#34D399]">
                    FARM / MARKETPLACE &amp; LIVE AGRO-VET STORE
                  </p>
                  <h4 className="mt-0.5 text-base font-bold text-white">
                    Marketplace &amp; Online Agro-Vet Store
                  </h4>
                </div>
              </div>

              {/* Photo Auto-Detect Highlight Bar (Cursor Target) */}
              <div className="flex items-center justify-between gap-3 rounded-lg border border-[#22D3EE]/70 bg-gradient-to-r from-[#0B2630] to-[#111D18] p-3 shadow-[0_0_28px_rgba(34,211,238,0.22)]">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-9 items-center justify-center rounded-full bg-[#22D3EE]/20 text-[#67E8F9] ring-1 ring-[#22D3EE]/50">
                    <Camera className="size-4" />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold text-[#67E8F9]">
                      Upload Photo to Auto-Detect Listing
                    </p>
                    <p className="text-[9px] text-[#A8C4CE]">
                      Detected: Dairy Heifer · Kericho County · Est. KSh 145,000
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#22D3EE]/20 px-2.5 py-1 text-[9px] font-bold text-[#67E8F9]">
                  <Sparkles className="size-3" /> Auto-filled
                </span>
              </div>

              {/* Live Agro-Chemist Storefront Products Grid */}
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  {
                    tag: 'AGRO-VET LIVE',
                    name: 'High-Yield Dairy Meal 70kg',
                    shop: 'Kipkelion Agro-Vet · 18 in stock',
                    price: 'KSh 3,250',
                    highlight: true,
                  },
                  {
                    tag: 'MINERALS',
                    name: 'Maclik Super Salt 20kg',
                    shop: 'Bomet Ranch Supplies · 32 in stock',
                    price: 'KSh 2,600',
                    highlight: false,
                  },
                  {
                    tag: 'LIVESTOCK',
                    name: 'In-Calf Friesian Heifer',
                    shop: 'Kericho Farmer · Negotiable',
                    price: 'KSh 145,000',
                    highlight: false,
                  },
                ].map((item) => (
                  <div
                    key={item.name}
                    className={`flex flex-col justify-between rounded-lg border p-3 ${
                      item.highlight
                        ? 'border-[#34D399]/50 bg-[#12251D]'
                        : 'border-[#24372D] bg-[#111D18]'
                    }`}
                  >
                    <div>
                      <span className="rounded bg-[#34D399]/15 px-1.5 py-0.5 text-[7px] font-bold uppercase tracking-wider text-[#6EE7B7]">
                        {item.tag}
                      </span>
                      <p className="mt-2 text-[11px] font-bold leading-snug text-white">
                        {item.name}
                      </p>
                      <p className="mt-1 text-[9px] text-[#829189]">{item.shop}</p>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-[#24372D] pt-2">
                      <span className="font-mono text-[11px] font-bold text-[#6EE7B7]">
                        {item.price}
                      </span>
                      <span className="rounded bg-[#34D399] px-2 py-0.5 text-[8px] font-bold text-[#07150F]">
                        Order
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {beat === 2 && (
            <div className="space-y-3 animate-in fade-in duration-300">
              <div>
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-[#34D399]">
                  SERVICES / VET &amp; ADVISORY DIRECTORY
                </p>
                <h4 className="mt-0.5 text-base font-bold text-white">
                  Live Open Veterinary Booking Slots
                </h4>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    vet: 'Dr. Grace Chebet',
                    spec: 'Large Animal & Dairy · Kericho County · KVB Reg. listed',
                    slot: 'Today · 14:30 – 16:00 · On-Farm Visit',
                    fee: 'KSh 1,500',
                    focused: true,
                  },
                  {
                    vet: 'Dr. Samuel Kipchoge',
                    spec: 'AI & Fertility Specialist · Bomet County',
                    slot: 'Tomorrow · 09:00 – 11:00 · Clinic / Farm',
                    fee: 'KSh 1,200',
                    focused: false,
                  },
                ].map((row) => (
                  <div
                    key={row.vet}
                    className={`flex items-center justify-between gap-3 rounded-lg border p-3.5 transition-all ${
                      row.focused
                        ? 'border-[#34D399]/70 bg-[#12261E] shadow-[0_0_28px_rgba(52,211,153,0.18)]'
                        : 'border-[#24372D] bg-[#111D18]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{row.vet}</span>
                        <span className="rounded-full border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-2 py-0.5 text-[8px] font-bold text-[#67E8F9]">
                          Open slot
                        </span>
                      </div>
                      <p className="mt-0.5 text-[9px] text-[#9AA9A0]">{row.spec}</p>
                      <p className="mt-1.5 inline-flex items-center gap-1 font-mono text-[9px] font-semibold text-[#6EE7B7]">
                        <CalendarDays className="size-3" /> {row.slot}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono text-xs font-bold text-white">{row.fee}</p>
                      <span
                        className={`mt-1.5 inline-flex items-center gap-1 rounded-md px-3 py-1 text-[10px] font-bold ${
                          row.focused
                            ? 'bg-[#34D399] text-[#07150F] ring-2 ring-[#6EE7B7]/60'
                            : 'border border-[#2A4033] text-[#C4D0C9]'
                        }`}
                      >
                        <Check className="size-3" /> Book visit
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { label: 'County coverage', val: '47 counties', tone: 'text-[#6EE7B7]' },
                  { label: 'Direct contact', val: '1-tap phone', tone: 'text-[#67E8F9]' },
                  { label: 'Visit settlement', val: 'Direct to vet', tone: 'text-[#FCD34D]' },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-md border border-[#24372D] bg-[#111D18] p-2.5">
                    <p className="text-[8px] font-bold uppercase tracking-wider text-[#7A8A82]">
                      {stat.label}
                    </p>
                    <p className={`mt-1 font-mono text-[10px] font-bold ${stat.tone}`}>{stat.val}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function VetDesktopReel({ beat }: { beat: number }) {
  const activeNav = beat === 0 ? 'My patients' : beat === 1 ? 'Clinical intel' : 'Bookings';

  return (
    <div className="flex h-full w-full bg-[#041822] text-[#F0F7FA]">
      {/* Vet Sidebar */}
      <aside className="flex w-[166px] shrink-0 flex-col border-r border-[#1C3A4A] bg-[#041E2B] p-3">
        <div className="border-b border-white/[0.08] pb-2.5">
          <BrandLogo theme="veterinarian" size={34} compact subtitle="VET WORKSPACE" />
        </div>

        <div className="mt-2.5 rounded border border-[#1C3A4A] bg-[#062E40] px-2.5 py-1.5">
          <p className="text-[7px] font-bold uppercase tracking-[0.14em] text-[#67E8F9]">
            Active role
          </p>
          <p className="flex items-center gap-1.5 text-[10px] font-bold text-white">
            <Stethoscope className="size-3 text-[#22D3EE]" /> Veterinarian
          </p>
        </div>

        <nav className="mt-3 flex-1 space-y-0.5 text-[10px] font-semibold">
          {[
            { label: 'Overview', icon: Activity },
            { label: 'My patients', icon: Users, badge: '18' },
            { label: 'Schedule', icon: CalendarDays },
            { label: 'Bookings', icon: Stethoscope, badge: '3' },
            { label: 'Clinical intel', icon: Beaker },
            { label: 'Reports', icon: Receipt },
          ].map((item) => {
            const Icon = item.icon;
            const current = item.label === activeNav;
            return (
              <div
                key={item.label}
                className={`flex items-center gap-2 rounded-r border-l-2 px-2 py-1.5 transition-colors duration-300 ${
                  current
                    ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-white'
                    : 'border-transparent text-[#93B3C3]'
                }`}
              >
                <Icon className={`size-3 ${current ? 'text-[#22D3EE]' : 'text-[#6A8A9A]'}`} />
                <span className="flex-1 truncate">{item.label}</span>
                {item.badge && (
                  <span className="rounded-full bg-[#22D3EE]/15 px-1.5 py-0.5 text-[8px] font-bold text-[#67E8F9]">
                    {item.badge}
                  </span>
                )}
              </div>
            );
          })}
        </nav>

        <div className="rounded border border-[#22D3EE]/25 bg-[#22D3EE]/[0.07] px-2 py-1.5 text-[8px] font-bold text-[#67E8F9]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="size-3" /> KVB Reg. Listed
          </span>
        </div>
      </aside>

      {/* Main Vet Canvas */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-[#1C3A4A] bg-[#04202E] px-4 py-2.5">
          <div className="flex w-60 items-center gap-2 rounded border border-[#1C3A4A] bg-[#041822] px-2.5 py-1 text-[10px] text-[#7A95A3]">
            <Search className="size-3" /> Search patients, tags, owners...
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-2 py-0.5 text-[9px] font-bold text-[#67E8F9]">
              Directory Live
            </span>
            <span className="flex size-6 items-center justify-center rounded bg-[#22D3EE] text-[9px] font-black text-[#031A26]">
              DR
            </span>
          </div>
        </div>

        <div className="relative flex-1 overflow-hidden p-4">
          {beat === 0 && (
            <div className="space-y-3 animate-in fade-in duration-300">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-[#22D3EE]">
                    PRACTICE / PATIENT REGISTRY
                  </p>
                  <h4 className="mt-0.5 text-base font-bold text-white">My patients</h4>
                </div>
                <span className="rounded-md bg-[#22D3EE] px-2.5 py-1 text-[10px] font-bold text-[#031A26]">
                  + Add patient
                </span>
              </div>

              {/* Desktop Patients Table */}
              <div className="overflow-hidden rounded-lg border border-[#1C3A4A] bg-[#062E40]">
                <div className="grid grid-cols-[1.5fr_1fr_1fr_0.9fr] border-b border-[#1C3A4A] bg-[#042230] px-3 py-2 text-[8px] font-bold uppercase tracking-[0.14em] text-[#7A95A3]">
                  <span>Patient</span>
                  <span>Owner</span>
                  <span>Status</span>
                  <span className="text-right">Next due</span>
                </div>
                <div className="divide-y divide-[#1C3A4A]/70 text-[10px]">
                  {[
                    {
                      name: 'Chebet · KE-402',
                      breed: 'Friesian Cow · Kericho',
                      owner: 'J. Kiprop',
                      status: 'Under care',
                      badge: 'border-[#22D3EE]/40 bg-[#22D3EE]/15 text-[#67E8F9]',
                      due: 'Tomorrow',
                      hoveredRow: true,
                    },
                    {
                      name: 'Simba · KE-118',
                      breed: 'Ayrshire · Bomet',
                      owner: 'M. Rotich',
                      status: 'Needs attention',
                      badge: 'border-[#FBBF24]/40 bg-[#FBBF24]/15 text-[#FCD34D]',
                      due: 'Today 16:00',
                      hoveredRow: false,
                    },
                    {
                      name: 'Tuiya · KE-095',
                      breed: 'Sahiwal Bull · Narok',
                      owner: 'P. Koech',
                      status: 'Healthy',
                      badge: 'border-[#34D399]/40 bg-[#34D399]/15 text-[#6EE7B7]',
                      due: '14 Dec',
                      hoveredRow: false,
                    },
                  ].map((row) => (
                    <div
                      key={row.name}
                      className={`grid grid-cols-[1.5fr_1fr_1fr_0.9fr] items-center px-3 py-2.5 transition-all ${
                        row.hoveredRow
                          ? 'bg-[#22D3EE]/15 ring-1 ring-inset ring-[#22D3EE]/60'
                          : ''
                      }`}
                    >
                      <div>
                        <p className="font-bold text-white">{row.name}</p>
                        <p className="text-[8px] text-[#93B3C3]">{row.breed}</p>
                      </div>
                      <span className="text-[#C8DDE7]">{row.owner}</span>
                      <span>
                        <span className={`inline-block rounded border px-1.5 py-0.5 text-[8px] font-bold ${row.badge}`}>
                          {row.status}
                        </span>
                      </span>
                      <span className="text-right font-mono text-[9px] text-[#B8CDD8]">
                        {row.due}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-md border border-[#22D3EE]/30 bg-[#042230] px-3 py-2 text-[9px] text-[#B8CDD8]">
                <strong className="text-[#67E8F9]">Active chart preview:</strong> Mastitis intramammary therapy · Temp 39.8°C · 48h follow-up scheduled
              </div>
            </div>
          )}

          {beat === 1 && (
            <div className="space-y-3 animate-in fade-in duration-300">
              <div>
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-[#22D3EE]">
                  PRACTICE / CLINICAL INTELLIGENCE
                </p>
                <h4 className="mt-0.5 text-base font-bold text-white">
                  Drug Withdrawal Watch &amp; Biosecurity
                </h4>
              </div>

              {/* Active Withdrawal Countdown Card (Cursor Target) */}
              <div className="rounded-lg border border-[#FBBF24]/70 bg-[#062E40] p-3.5 shadow-[0_0_28px_rgba(251,191,36,0.18)]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex size-8 items-center justify-center rounded-md bg-[#FBBF24]/15 text-[#FCD34D]">
                      <Pill className="size-4" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-white">
                        Oxytetracycline 20% LA · Chebet (KE-402)
                      </p>
                      <p className="text-[9px] text-[#93B3C3]">
                        Owner: J. Kiprop · Administered yesterday 08:00
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full border border-[#FBBF24]/45 bg-[#FBBF24]/15 px-2.5 py-0.5 font-mono text-[9px] font-bold text-[#FCD34D]">
                    ACTIVE GUARD
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <div className="rounded border border-[#FBBF24]/40 bg-[#042230] p-2.5">
                    <p className="text-[8px] font-bold uppercase tracking-wider text-[#FCD34D]">
                      Milk withdrawal remaining
                    </p>
                    <p className="mt-1 font-mono text-base font-bold text-white">48 hrs</p>
                    <div className="mt-1.5 h-1.5 rounded-full bg-[#062E40]">
                      <div className="h-full w-2/3 rounded-full bg-[#FBBF24]" />
                    </div>
                  </div>
                  <div className="rounded border border-[#1C3A4A] bg-[#042230] p-2.5">
                    <p className="text-[8px] font-bold uppercase tracking-wider text-[#67E8F9]">
                      Meat withdrawal remaining
                    </p>
                    <p className="mt-1 font-mono text-base font-bold text-white">14 days</p>
                    <div className="mt-1.5 h-1.5 rounded-full bg-[#062E40]">
                      <div className="h-full w-1/4 rounded-full bg-[#22D3EE]" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-md border border-[#1C3A4A] bg-[#062E40] px-3 py-2 text-[9px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#C8DDE7]">
                  <Beaker className="size-3.5 text-[#22D3EE]" /> County Biosecurity Watch · FMD preventive log active
                </span>
                <span className="font-mono text-[#6EE7B7]">Kericho · Clear</span>
              </div>
            </div>
          )}

          {beat === 2 && (
            <div className="space-y-3 animate-in fade-in duration-300">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-[#22D3EE]">
                    PRACTICE / FARMER BOOKINGS
                  </p>
                  <h4 className="mt-0.5 text-base font-bold text-white">
                    Published Slots &amp; Visit Requests
                  </h4>
                </div>
                <span className="rounded-md bg-[#22D3EE] px-2.5 py-1 text-[10px] font-bold text-[#031A26]">
                  + Publish slot
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3 rounded-lg border border-[#22D3EE]/70 bg-[#08384D] p-3.5 shadow-[0_0_28px_rgba(34,211,238,0.2)]">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">
                        On-Farm Dairy Consult · J. Kiprop
                      </span>
                      <span className="rounded-full bg-[#34D399]/20 px-2 py-0.5 text-[8px] font-bold text-[#6EE7B7]">
                        Confirmed
                      </span>
                    </div>
                    <p className="mt-1 text-[9px] text-[#B8CDD8]">
                      Kericho · 24 Dairy Cows · Today 14:30 – 16:00
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#22D3EE] px-3 py-1.5 text-[10px] font-bold text-[#031A26] ring-2 ring-[#67E8F9]/60">
                    <CheckCircle2 className="size-3" /> Confirm visit
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-lg border border-[#1C3A4A] bg-[#062E40] p-3">
                  <div>
                    <p className="text-xs font-bold text-white">
                      AI &amp; Pregnancy Check · M. Rotich
                    </p>
                    <p className="mt-0.5 text-[9px] text-[#93B3C3]">
                      Bomet · Tomorrow 09:00 · Open clinic slot
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-[9px] text-[#FCD34D]">
                    <Clock className="size-3" /> Pending
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { label: 'Open slots', val: '5 live', tone: 'text-[#67E8F9]' },
                  { label: 'Confirmed', val: '3 visits', tone: 'text-[#6EE7B7]' },
                  { label: 'Directory', val: 'Visible now', tone: 'text-[#FCD34D]' },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-md border border-[#1C3A4A] bg-[#062E40] p-2.5">
                    <p className="text-[8px] font-bold uppercase tracking-wider text-[#7A95A3]">
                      {stat.label}
                    </p>
                    <p className={`mt-1 font-mono text-[10px] font-bold ${stat.tone}`}>{stat.val}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AgroDesktopReel({ beat }: { beat: number }) {
  const activeNav = beat === 0 ? 'Online Orders' : beat === 1 ? 'Walk-in POS' : 'Inventory';

  return (
    <div className="flex h-full w-full bg-[#100A03] text-[#FDF8EE]">
      {/* Agro-Vet Sidebar */}
      <aside className="flex w-[166px] shrink-0 flex-col border-r border-[#3A2C17] bg-gradient-to-b from-[#261707] to-[#130B03] p-3">
        <div className="border-b border-white/[0.08] pb-2.5">
          <BrandLogo theme="agro-chemist" size={34} compact subtitle="AGRO-VET WORKSPACE" />
        </div>

        <div className="mt-2.5 rounded border border-[#52401F] bg-[#241A0D] px-2.5 py-1.5">
          <p className="text-[7px] font-bold uppercase tracking-[0.14em] text-[#FCD34D]">
            Active role
          </p>
          <p className="flex items-center gap-1.5 text-[10px] font-bold text-white">
            <ShoppingCart className="size-3 text-[#FBBF24]" /> Agro-Vet
          </p>
        </div>

        <nav className="mt-3 flex-1 space-y-0.5 text-[10px] font-semibold">
          {[
            { label: 'Overview', icon: Activity },
            { label: 'Storefront', icon: ShoppingBag },
            { label: 'Online Orders', icon: ShoppingCart, badge: '4' },
            { label: 'Walk-in POS', icon: CreditCard },
            { label: 'Inventory', icon: Package },
            { label: 'Analytics', icon: BarChart3 },
          ].map((item) => {
            const Icon = item.icon;
            const current = item.label === activeNav;
            return (
              <div
                key={item.label}
                className={`flex items-center gap-2 rounded-r border-l-2 px-2 py-1.5 transition-colors duration-300 ${
                  current
                    ? 'border-[#FBBF24] bg-[#FBBF24]/15 text-white'
                    : 'border-transparent text-[#C8B89C]'
                }`}
              >
                <Icon className={`size-3 ${current ? 'text-[#FBBF24]' : 'text-[#95856A]'}`} />
                <span className="flex-1 truncate">{item.label}</span>
                {item.badge && (
                  <span className="rounded-full bg-[#FBBF24]/20 px-1.5 py-0.5 text-[8px] font-bold text-[#FCD34D]">
                    {item.badge}
                  </span>
                )}
              </div>
            );
          })}
        </nav>

        <div className="rounded border border-[#34D399]/30 bg-[#34D399]/10 px-2 py-1.5 text-[8px] font-bold text-[#6EE7B7]">
          ● Storefront Online
        </div>
      </aside>

      {/* Main Agro Canvas */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-[#3A2C17] bg-[#170F05] px-4 py-2.5">
          <div className="flex w-60 items-center gap-2 rounded border border-[#3A2C17] bg-[#100A03] px-2.5 py-1 text-[10px] text-[#95856A]">
            <Search className="size-3" /> Search stock, batches, orders...
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded border border-[#FBBF24]/35 bg-[#FBBF24]/10 px-2 py-0.5 font-mono text-[9px] font-bold text-[#FCD34D]">
              eTIMS Ready
            </span>
            <span className="flex size-6 items-center justify-center rounded bg-[#FBBF24] text-[9px] font-black text-[#1A1208]">
              AC
            </span>
          </div>
        </div>

        <div className="relative flex-1 overflow-hidden p-4">
          {beat === 0 && (
            <div className="space-y-3 animate-in fade-in duration-300">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-[#FBBF24]">
                    LIVE STOREFRONT / FARMER ORDERS
                  </p>
                  <h4 className="mt-0.5 text-base font-bold text-white">
                    Incoming Online Orders from Farmers
                  </h4>
                </div>
                <span className="rounded-full border border-[#FBBF24]/40 bg-[#FBBF24]/15 px-2 py-0.5 font-mono text-[9px] font-bold text-[#FCD34D]">
                  4 live orders
                </span>
              </div>

              {/* Order Queue Highlight Row (Cursor Target) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3 rounded-lg border border-[#FBBF24]/75 bg-[#23170A] p-3.5 shadow-[0_0_28px_rgba(251,191,36,0.2)]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#FBBF24]/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#FCD34D]">
                        #ORD-842
                      </span>
                      <span className="text-xs font-bold text-white">J. Kiprop · Kericho</span>
                      <span className="rounded-full bg-[#34D399]/15 px-2 py-0.5 text-[8px] font-bold text-[#6EE7B7]">
                        Stock synced
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] text-[#D4C4A8]">
                      2× Dairy Meal 70kg + 1× Albendazole 1L · Farm Delivery
                    </p>
                    <p className="mt-1 font-mono text-[10px] font-bold text-[#FCD34D]">
                      Total: KSh 7,450 · Pay on delivery
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md bg-[#FBBF24] px-3 py-1.5 text-[10px] font-bold text-[#1A1208] ring-2 ring-[#FDE68A]/60">
                    Confirm &amp; Pack
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-[#3A2C17] bg-[#1A1208] p-3 text-[10px]">
                  <div>
                    <span className="font-mono text-[#FCD34D]">#ORD-841</span>{' '}
                    <strong className="text-white">M. Rotich</strong> · 1× Maclik Super 20kg · Shop Pickup
                  </div>
                  <span className="font-mono font-bold text-[#6EE7B7]">Dispatched</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { label: 'Online revenue', val: 'KSh 28,400', tone: 'text-[#FCD34D]' },
                  { label: 'Auto stock sync', val: 'Instant', tone: 'text-[#6EE7B7]' },
                  { label: 'Settlement', val: 'Direct M-Pesa', tone: 'text-[#67E8F9]' },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-md border border-[#3A2C17] bg-[#1A1208] p-2.5">
                    <p className="text-[8px] font-bold uppercase tracking-wider text-[#95856A]">
                      {stat.label}
                    </p>
                    <p className={`mt-1 font-mono text-[10px] font-bold ${stat.tone}`}>{stat.val}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {beat === 1 && (
            <div className="space-y-3 animate-in fade-in duration-300">
              <div>
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-[#FBBF24]">
                  SHOP ERP / WALK-IN COUNTER POS
                </p>
                <h4 className="mt-0.5 text-base font-bold text-white">Fast Counter Checkout</h4>
              </div>

              <div className="grid grid-cols-[1.2fr_0.9fr] gap-3">
                <div className="space-y-2 rounded-lg border border-[#3A2C17] bg-[#1A1208] p-3 text-[10px]">
                  <p className="text-[8px] font-bold uppercase tracking-wider text-[#95856A]">
                    Current basket
                  </p>
                  <div className="flex justify-between border-b border-[#3A2C17] pb-2">
                    <span>2× Maclik Salt 20kg</span>
                    <span className="font-mono font-bold text-white">KSh 5,200</span>
                  </div>
                  <div className="flex justify-between border-b border-[#3A2C17] pb-2">
                    <span>1× Acaricide 500ml</span>
                    <span className="font-mono font-bold text-white">KSh 1,450</span>
                  </div>
                  <div className="flex justify-between pt-1 text-xs font-bold">
                    <span className="text-[#FCD34D]">Total due</span>
                    <span className="font-mono text-[#6EE7B7]">KSh 6,650</span>
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-lg border border-[#34D399]/65 bg-[#1B140A] p-3 shadow-[0_0_24px_rgba(52,211,153,0.16)]">
                  <div>
                    <p className="text-[8px] font-bold uppercase tracking-wider text-[#95856A]">
                      Payment method
                    </p>
                    <div className="mt-2 grid grid-cols-3 gap-1 text-center text-[9px] font-bold">
                      <span className="rounded border border-[#34D399]/60 bg-[#34D399]/20 py-1 text-[#6EE7B7]">
                        M-Pesa
                      </span>
                      <span className="rounded border border-[#3A2C17] py-1 text-[#95856A]">
                        Cash
                      </span>
                      <span className="rounded border border-[#3A2C17] py-1 text-[#95856A]">
                        Credit
                      </span>
                    </div>
                  </div>
                  <span className="mt-4 block rounded-md bg-[#34D399] py-2 text-center text-[10px] font-extrabold text-[#061810] ring-2 ring-[#6EE7B7]/60">
                    Complete Sale · M-Pesa
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { label: 'Today counter POS', val: '14 sales', tone: 'text-[#FCD34D]' },
                  { label: 'Receipt #POS-319', val: 'Print ready', tone: 'text-[#6EE7B7]' },
                  { label: 'Credit ledger', val: 'Synced live', tone: 'text-[#67E8F9]' },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-md border border-[#3A2C17] bg-[#1A1208] p-2.5">
                    <p className="text-[8px] font-bold uppercase tracking-wider text-[#95856A]">
                      {stat.label}
                    </p>
                    <p className={`mt-1 font-mono text-[10px] font-bold ${stat.tone}`}>{stat.val}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {beat === 2 && (
            <div className="space-y-3 animate-in fade-in duration-300">
              <div>
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-[#FBBF24]">
                  SHOP ERP / INVENTORY &amp; BATCH RADAR
                </p>
                <h4 className="mt-0.5 text-base font-bold text-white">
                  Low-Stock &amp; Expiry Alerts
                </h4>
              </div>

              <div className="space-y-2">
                {[
                  {
                    name: 'High-Yield Dairy Meal 70kg',
                    meta: 'Batch #DM-204 · Threshold: 10 bags',
                    badge: '4 left · Low stock',
                    tone: 'border-[#FB7185]/70 bg-[#2A1311] shadow-[0_0_24px_rgba(251,113,133,0.18)]',
                    pill: 'bg-[#FB7185]/20 text-[#FDA4AF]',
                  },
                  {
                    name: 'Albendazole Oral Drench 1L',
                    meta: 'Batch #AB-119 · Expiry watch',
                    badge: 'Expires in 18d',
                    tone: 'border-[#FBBF24]/45 bg-[#1F160A]',
                    pill: 'bg-[#FBBF24]/20 text-[#FCD34D]',
                  },
                  {
                    name: 'Maclik Super Mineral 20kg',
                    meta: 'Batch #MS-88 · Healthy stock',
                    badge: '32 bags · OK',
                    tone: 'border-[#3A2C17] bg-[#1A1208]',
                    pill: 'bg-[#34D399]/15 text-[#6EE7B7]',
                  },
                ].map((item) => (
                  <div
                    key={item.name}
                    className={`flex items-center justify-between rounded-lg border p-3 ${item.tone}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <AlertTriangle className="size-3.5 shrink-0 text-[#FBBF24]" />
                      <div>
                        <p className="text-[11px] font-bold text-white">{item.name}</p>
                        <p className="text-[9px] text-[#B8A482]">{item.meta}</p>
                      </div>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 font-mono text-[9px] font-bold ${item.pill}`}>
                      {item.badge}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const ROLE_CHROME: Record<
  WorkspaceRoleKey,
  { border: string; bg: string; url: string; glow: string; dot: string }
> = {
  farmer: {
    border: 'border-[#24372D]',
    bg: 'bg-[#08120E]',
    url: 'olerairanchly.com/dashboard/farmer',
    glow: 'hover:shadow-[0_24px_64px_rgba(52,211,153,0.22)] hover:border-[#34D399]/60',
    dot: 'bg-[#34D399]',
  },
  veterinarian: {
    border: 'border-[#1C3A4A]',
    bg: 'bg-[#03141D]',
    url: 'olerairanchly.com/dashboard/veterinarian',
    glow: 'hover:shadow-[0_24px_64px_rgba(34,211,238,0.22)] hover:border-[#22D3EE]/60',
    dot: 'bg-[#22D3EE]',
  },
  'agro-chemist': {
    border: 'border-[#3A2C17]',
    bg: 'bg-[#0E0802]',
    url: 'olerairanchly.com/dashboard/agro-vet',
    glow: 'hover:shadow-[0_24px_64px_rgba(251,191,36,0.22)] hover:border-[#FBBF24]/60',
    dot: 'bg-[#FBBF24]',
  },
};

export default function WorkspaceVideoPreview({
  activeRole,
  onCycleComplete,
}: WorkspaceVideoPreviewProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.76);
  const [beat, setBeat] = useState(0);
  const [cursorSettled, setCursorSettled] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [pointerGlow, setPointerGlow] = useState({ x: 50, y: 50 });

  // Measure available width so the 760x490 desktop dashboard scales crisply at every viewport width
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateScale = () => {
      const width = el.clientWidth;
      if (width > 0) setScale(width / VIRTUAL_WIDTH);
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Unstoppable automated cinema loop: plays 3 beats (~7.8s) then smoothly progresses to the next dashboard
  useEffect(() => {
    let step = 0;
    let settleTimer: number | undefined;

    const triggerGlide = (nextStep: number) => {
      setBeat(nextStep);
      setCursorSettled(false);
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => setCursorSettled(true), 420);
    };

    const startId = window.setTimeout(() => triggerGlide(0), 0);
    const intervalId = window.setInterval(() => {
      step += 1;
      if (step >= BEATS_PER_DASH) {
        step = 0;
        onCycleComplete();
      } else {
        triggerGlide(step);
      }
    }, BEAT_DURATION_MS);

    return () => {
      window.clearTimeout(startId);
      window.clearTimeout(settleTimer);
      window.clearInterval(intervalId);
    };
  }, [activeRole, onCycleComplete]);

  const chrome = ROLE_CHROME[activeRole];
  const cursorPose = CURSOR_SCRIPT[activeRole][beat] ?? CURSOR_SCRIPT[activeRole][0];

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setPointerGlow({
            x: ((e.clientX - rect.left) / rect.width) * 100,
            y: ((e.clientY - rect.top) / rect.height) * 100,
          });
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={`Animated desktop preview of the ${activeRole} dashboard`}
      className={`relative select-none overflow-hidden rounded-xl border ${chrome.border} ${chrome.bg} shadow-[0_22px_55px_rgba(10,20,16,0.18)] transition-all duration-500 ${chrome.glow}`}
    >
      {/* Minimal Desktop Window Frame — zero playback controls, zero duration/length display */}
      <div
        className={`flex items-center justify-between gap-2 border-b ${chrome.border} px-3.5 py-2.5`}
      >
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
        </div>

        <div className="flex min-w-0 items-center gap-1.5 rounded bg-white/[0.05] px-2.5 py-0.5 font-mono text-[10px] text-zinc-300">
          <span className={`size-1.5 shrink-0 animate-pulse rounded-full ${chrome.dot}`} aria-hidden="true" />
          <span className="truncate">{chrome.url}</span>
        </div>

        <span className="shrink-0 font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-zinc-400">
          Desktop
        </span>
      </div>

      {/* Scaled 760x490 Desktop Cinema Stage — pointer-events-none so playback can never be stopped */}
      <div
        ref={stageRef}
        className="pointer-events-none relative w-full overflow-hidden"
        style={{ aspectRatio: `${VIRTUAL_WIDTH} / ${VIRTUAL_HEIGHT}` }}
      >
        <div
          className="origin-top-left transition-transform duration-500 will-change-transform"
          style={{
            width: VIRTUAL_WIDTH,
            height: VIRTUAL_HEIGHT,
            transform: `scale(${scale * (isHovered ? 1.014 : 1)})`,
          }}
        >
          {activeRole === 'farmer' && <FarmerDesktopReel beat={beat} />}
          {activeRole === 'veterinarian' && <VetDesktopReel beat={beat} />}
          {activeRole === 'agro-chemist' && <AgroDesktopReel beat={beat} />}

          {/* Animated inside cursor gliding & hovering over the coolest feature */}
          <VirtualCursor pose={cursorPose} settled={cursorSettled} hovered={isHovered} />
        </div>

        {/* Subtle interactive studio glass sheen when user hovers over the preview */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            opacity: isHovered ? 1 : 0,
            background: `radial-gradient(280px circle at ${pointerGlow.x}% ${pointerGlow.y}%, ${cursorPose.ringColor}18, transparent 70%)`,
          }}
        />
      </div>
    </div>
  );
}
