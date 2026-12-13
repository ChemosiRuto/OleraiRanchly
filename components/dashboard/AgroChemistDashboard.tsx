'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import BrandLogo from '@/components/brand/BrandLogo';
import LiveWeatherWidget from '@/components/dashboard/LiveWeatherWidget';
import { useGpsWeather } from '@/hooks/useGpsWeather';
import { signOutAndRedirect } from '@/lib/authNavigation';
import {
  AgroChemistDataError,
  DEFAULT_AGRO_SETTINGS,
  deleteAgroProductFromMarketplace,
  loadMyAgroChemistAccount,
  loadMyAgroChemistDashboardState,
  saveMyAgroChemistDashboardState,
  saveMyAgroChemistProfile,
  saveMyAgroChemistSettings,
  type AgroChemistSettingsRecord,
  type AgroChemistVerificationStatus,
} from '@/lib/agroChemistData';
import {
  analyzeProductImageFile,
  hydrateSmartProductMemoryFromSupabase,
  loadMyAgroChemistOrders,
  loadOnlineFarmersFromSupabase,
  mapAgroCategoryToListingCategory,
  rememberSmartProductPrice,
  saveAgroStorefrontProducts,
  subscribeAgroCommerce,
  subscribeToAgroPresence,
  subscribeToMyAgroOrders,
  upsertAgroShopPresenceToSupabase,
  updateOnlineAgroOrderStatus,
  type FarmerPresence,
  type OnlineAgroOrder,
  type OnlineOrderStatus,
} from '@/lib/agroCommerce';
import './AgroChemistDashboard.css';
import {
  AddStockModal, InvoiceModal, RecordDebtModal,
  type DebtEntry, type InvoiceEntry, type StockEntry,
  normalisePhone, todayLocal,
} from './QuickActionModals';
import {
  addDaysIso,
  buildDefaultSupplierErpState,
  computeInvoiceAging,
  computeInvoiceBalance,
  computeSupplierLedgerSummary,
  loadSupplierErpState,
  type GoodsReceivedNote,
  type PaymentClassification,
  type SupplierAuditLog,
  type SupplierErpState,
  type SupplierInvoice,
  type SupplierMaster,
  type SupplierPayment,
  type UnitOfMeasure,
} from '@/lib/supplierErp';
import { SupplierErpWorkspace } from './SupplierErpModule';
import { extractFirstName } from '@/lib/userDisplayName';

/* ============================================================
   TYPES
   ============================================================ */
type Page =
  | 'overview' | 'pos' | 'sales' | 'products' | 'stock' | 'suppliers' | 'debts' | 'etims'
  | 'expenses' | 'intelligence' | 'customers' | 'reports'
  | 'profile' | 'verification' | 'settings' | 'signout';

export type Product = {
  id: string; name: string; category: 'Feed' | 'Drugs' | 'Supplements' | 'Equipment';
  supplier: string; buyPrice: number; sellPrice: number; stock: number; minStock: number;
  unitsSold30d: number; emoji: string;
  // Wholesale Supplier Purchase & Credit tracking
  lastPurchaseTerm?: 'Cash' | 'Credit' | 'Split';
  lastPurchaseDate?: string;
  lastSupplierInvoiceNo?: string;
  batchNo?: string;
  expiryDate?: string;
  // Shop Record & Online Farmer Marketplace Storefront metadata
  publishedOnline?: boolean;
  negotiable?: boolean;
  minNegotiablePrice?: number;
  imageUrl?: string;
  packSize?: string;
  description?: string;
  dosageOrUsage?: string;
  withdrawalPeriod?: string;
  targetSpecies?: string;
  deliveryAvailable?: boolean;
  deliveryFeeKsh?: number;
  bulkMinQty?: number;
  bulkDiscountPct?: number;
  shopName?: string;
  shopPermit?: string;
  shopCounty?: string;
  shopLocation?: string;
  shopPhone?: string;
  shopEmail?: string;
  updatedAt?: string;
};
type Sale = {
  id: string; date: string; customer: string; items: string; total: number;
  units?: number; cost?: number; payment: string; etims: 'ok' | 'pending'; notes?: string;
};
type Customer = {
  id: string; name: string; phone: string; location: string;
  totalSpent: number; orders: number; debt: number; joined: string;
};
export type Debt = {
  customerId: string; name: string; phone: string; amount: number;
  since: string; days: number; item: string;
};
type CollectedPayment = {
  id: string; customerId: string; name: string; amount: number; date: string;
};
type Expense = { id?: number; date: string; category: string; desc: string; amount: number; method: string };

export type ExpenseEntry = {
  date: string; category: string; desc: string; amount: number; method: string;
};
type CartItem = { product: Product; qty: number };
type ReceiptData = {
  id: string; customer: string; payment: string; total: number; items: CartItem[]; stamp: string;
  shopProfile: ShopProfile; notes?: string;
};

type AgroChemistDashboardProps = {
  email: string;
  initialFirstName?: string;
  initialFullName?: string;
};

/* ============================================================
   SHOP CONFIG & NAVIGATION
   ============================================================ */
type ShopProfile = {
  ownerFullName: string;
  name: string;
  town: string;
  address: string;
  phone: string;
  kraPin: string;
  permit: string;
  hours: string;
  verificationStatus: AgroChemistVerificationStatus;
  verifiedOn: string;
};

const SHOP: ShopProfile = {
  ownerFullName: '',
  name: 'Your Agro-Vet Shop',
  town: '',
  address: '',
  phone: '',
  kraPin: '',
  permit: '',
  hours: '',
  verificationStatus: 'Unverified',
  verifiedOn: 'Not verified',
};

const NAV: { group: string; items: { id: Page; label: string; icon: string }[] }[] = [
  {
    group: 'Shop Operations',
    items: [
      { id: 'overview', label: 'Dashboard', icon: '🏠' },
      { id: 'pos', label: 'New Sale', icon: '💰' },
      { id: 'sales', label: 'Sales Records', icon: '🧾' },
      { id: 'products', label: 'Products', icon: '📦' },
      { id: 'stock', label: 'Stock Levels', icon: '📊' },
    ],
  },
  {
    group: 'Money & Credit',
    items: [
      { id: 'suppliers', label: 'Suppliers, GRN & AP', icon: '🚚' },
      { id: 'debts', label: 'Debts & Credit', icon: '💸' },
      { id: 'etims', label: 'KRA eTIMS', icon: '🧾' },
      { id: 'expenses', label: 'Expenses', icon: '📉' },
    ],
  },
  {
    group: 'Insights',
    items: [
      { id: 'intelligence', label: 'Stock Intelligence', icon: '🧠' },
      { id: 'customers', label: 'Farmer Network', icon: '👥' },
      { id: 'reports', label: 'Reports', icon: '📈' },
    ],
  },
  {
    group: 'Account',
    items: [
      { id: 'profile', label: 'Shop Profile', icon: '👤' },
      { id: 'verification', label: 'Verification', icon: '✅' },
      { id: 'settings', label: 'Settings', icon: '⚙️' },
      { id: 'signout', label: 'Sign out', icon: '🚪' },
    ],
  },
];

const MOBILE_NAV_LABELS: Record<Page, string> = {
  overview: 'Overview',
  pos: 'New sale',
  sales: 'Sales',
  products: 'Products',
  stock: 'Stock',
  suppliers: 'Suppliers',
  debts: 'Debts',
  etims: 'eTIMS',
  expenses: 'Expenses',
  intelligence: 'Insights',
  customers: 'Farmers',
  reports: 'Reports',
  profile: 'Profile',
  verification: 'Verify',
  settings: 'Settings',
  signout: 'Sign out',
};

const ROLES = [
  { key: 'farmer', label: 'Farmer', icon: '🐄', href: '/dashboard/farmer', bg: 'rgba(52,211,153,0.15)' },
  { key: 'vet', label: 'Veterinarian', icon: '🩺', href: '/dashboard/veterinarian', bg: 'rgba(34,211,238,0.15)' },
  { key: 'agro', label: 'Agro-Vet', icon: '🏪', href: '/dashboard/agro-chemist', bg: 'rgba(251,191,36,0.15)' },
];

/* ============================================================
   HELPERS
   ============================================================ */
function formatKsh(n: number) {
  return 'Ksh ' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function describeSupplierInvoiceItems(inv: SupplierInvoice, grns: GoodsReceivedNote[]): string {
  const grn = grns.find(g => g.id === inv.grnId);
  if (grn && grn.lines.length > 0) {
    return grn.lines.map(l => `${l.receivedGoodQty}× ${l.productName} (Batch ${l.batchNo})`).join(' + ');
  }
  return inv.notes || inv.supplierInvoiceNo;
}

function getProductWholesaleSummary(p: Product, erpState: SupplierErpState): {
  classification: PaymentClassification;
  invoiceId: string | null;
  invoiceNo: string;
  grnId: string | null;
  totalPurchaseCost: number;
  paidAmount: number;
  balanceOwed: number;
  dueDate: string;
  batchNo?: string;
  expiryDate?: string;
} {
  const matchedGrn = erpState.grns.find(g =>
    g.lines.some(
      l =>
        l.productId === p.id ||
        l.productName.trim().toLowerCase() === p.name.trim().toLowerCase(),
    ),
  );
  const matchedInv = matchedGrn
    ? erpState.invoices.find(inv => inv.grnId === matchedGrn.id)
    : erpState.invoices.find(
        inv =>
          inv.supplierInvoiceNo === p.lastSupplierInvoiceNo ||
          (inv.notes ?? '').toLowerCase().includes(p.name.trim().toLowerCase()),
      );

  if (matchedInv) {
    const balanceOwed = computeInvoiceBalance(matchedInv);
    const paidAmount = Math.max(0, matchedInv.totalAmount - balanceOwed);
    const line = matchedGrn?.lines.find(
      l => l.productId === p.id || l.productName.trim().toLowerCase() === p.name.trim().toLowerCase(),
    );
    return {
      classification: matchedInv.paymentClassification,
      invoiceId: matchedInv.id,
      invoiceNo: matchedInv.supplierInvoiceNo,
      grnId: matchedGrn?.id ?? matchedInv.grnId,
      totalPurchaseCost: matchedInv.totalAmount,
      paidAmount,
      balanceOwed,
      dueDate: matchedInv.dueDate,
      batchNo: line?.batchNo ?? p.batchNo,
      expiryDate: line?.expiryDate ?? p.expiryDate,
    };
  }

  const fallbackClass: PaymentClassification = p.lastPurchaseTerm ?? 'Cash';
  const totalCost = Math.round(p.buyPrice * Math.max(1, p.stock));
  return {
    classification: fallbackClass,
    invoiceId: null,
    invoiceNo: p.lastSupplierInvoiceNo || '—',
    grnId: null,
    totalPurchaseCost: totalCost,
    paidAmount: fallbackClass === 'Cash' ? totalCost : 0,
    balanceOwed: fallbackClass === 'Credit' ? totalCost : 0,
    dueDate: p.lastPurchaseDate ? addDaysIso(p.lastPurchaseDate, 30) : '—',
    batchNo: p.batchNo,
    expiryDate: p.expiryDate,
  };
}

function saleUnits(s: Sale): number {
  if (typeof s.units === 'number' && s.units >= 0) return s.units;
  const matches = s.items.matchAll(/(\d+)\s*x\b/gi);
  let sum = 0;
  for (const m of matches) sum += Number(m[1]) || 0;
  return sum > 0 ? sum : 1;
}

function daysSince(isoDate: string): number {
  const start = new Date(`${isoDate}T00:00:00`);
  const now = new Date(`${todayLocal()}T00:00:00`);
  if (Number.isNaN(start.getTime())) return 0;
  return Math.max(0, Math.round((now.getTime() - start.getTime()) / 86_400_000));
}

function buildLast7Days(sales: Sale[]): { label: string; revenue: number; units: number }[] {
  const base = new Date(`${todayLocal()}T00:00:00`);
  const out: { label: string; revenue: number; units: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const daySales = sales.filter(s => s.date === iso);
    const revenue = daySales.reduce((a, s) => a + s.total, 0);
    const units = daySales.reduce((a, s) => a + saleUnits(s), 0);
    out.push({ label: d.toLocaleDateString('en-GB', { weekday: 'short' }), revenue, units });
  }
  return out;
}

function stockStatus(p: Product): 'out' | 'critical' | 'low' | 'ok' {
  if (p.stock === 0) return 'out';
  if (p.stock <= p.minStock / 2) return 'critical';
  if (p.stock <= p.minStock) return 'low';
  return 'ok';
}

function initialsOf(name: string) {
  return name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
}

function nameFromEmail(email: string) {
  const local = email.split('@')[0] ?? '';
  const words = local.split(/[._-]+/).filter(Boolean);
  if (words.length === 0) return 'Agro-Vet';
  return words.map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
}

function nextPrefixedId(ids: string[], prefix: string, pad = 3): string {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matcher = new RegExp(`^${escaped}(\\d+)$`);
  let maxNum = 0;
  for (const id of ids) {
    const match = id.match(matcher);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(pad, '0')}`;
}

function normalizeProductsWithShop(
  products: Product[],
  shopProfile: ShopProfile,
  email: string,
): Product[] {
  return products.map(product => ({
    ...product,
    shopName: shopProfile.name.trim() || product.shopName || '',
    shopPermit: shopProfile.permit.trim() || product.shopPermit || '',
    shopCounty: shopProfile.town.trim() || product.shopCounty || '',
    shopLocation: shopProfile.address.trim() || product.shopLocation || '',
    shopPhone: shopProfile.phone.trim() || product.shopPhone || '',
    shopEmail: email || product.shopEmail || '',
  }));
}

/* ============================================================
   SMALL PRESENTATIONAL COMPONENTS
   ============================================================ */
function PageHeader({ name, greeting, subtitle }: { name: string; greeting: string; subtitle: string }) {
  return (
    <div className="welcome-header">
      <div className="welcome-badge"><span className="sparkle">✨</span> {greeting},</div>
      <h1>{name}</h1>
      <div className="welcome-location">{subtitle}</div>
    </div>
  );
}

function StatCard({ label, icon, iconClass, value, sub, tone }: {
  label: string; icon: string; iconClass?: string; value: string | number; sub: React.ReactNode; tone?: 'warn' | 'danger' | 'success';
}) {
  const str = String(value);
  return (
    <div className={`stat-card ${tone ?? ''}`}>
      <div className="sc-head">
        <span className="sc-label">{label}</span>
        <div className={`sc-icon ${iconClass ?? ''}`}>{icon}</div>
      </div>
      <div className={`sc-value${str.length > 12 ? ' small' : ''}`}>{str}</div>
      <div className="sc-sub">{sub}</div>
    </div>
  );
}

type DailySales = { label: string; revenue: number; units: number };

function niceCeil(value: number, intervals: number) {
  if (value <= 0) return intervals;
  const raw = value / intervals;
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
  const normalised = raw / magnitude;
  const nice = normalised <= 1 ? 1 : normalised <= 2 ? 2 : normalised <= 5 ? 5 : 10;
  return nice * magnitude * intervals;
}

function compactKsh(n: number) {
  if (n >= 1000) return `${Math.round((n / 1000) * 10) / 10}K`;
  return String(Math.round(n));
}

/**
 * Smooth curve through the points using monotone cubic interpolation (Fritsch–Carlson).
 * Unlike a plain spline it never overshoots between points, so a revenue line can't dip below zero.
 */
function smoothPath(pts: { x: number; y: number }[]) {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return `M${pts[0].x},${pts[0].y}`;

  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1].x - pts[i].x);
    slope.push((pts[i + 1].y - pts[i].y) / dx[i]);
  }

  const tangent: number[] = new Array(n);
  tangent[0] = slope[0];
  tangent[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    tangent[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  }
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
      continue;
    }
    const a = tangent[i] / slope[i];
    const b = tangent[i + 1] / slope[i];
    const s = a * a + b * b;
    if (s > 9) {
      const tau = 3 / Math.sqrt(s);
      tangent[i] = tau * a * slope[i];
      tangent[i + 1] = tau * b * slope[i];
    }
  }

  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${pts[i].x + h},${pts[i].y + tangent[i] * h} ${pts[i + 1].x - h},${pts[i + 1].y - tangent[i + 1] * h} ${pts[i + 1].x},${pts[i + 1].y}`;
  }
  return d;
}

/**
 * Multi-axis line chart: revenue (Ksh) on the left axis and units sold on the right axis,
 * plotted against the same days so the two different scales can be compared at a glance.
 * `compact` is a smaller variant for the dashboard overview.
 */
function MultiAxisLineChart({ data, compact = false }: { data: DailySales[]; compact?: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const fillId = useId();

  const W = compact ? 560 : 760;
  const H = compact ? 250 : 320;
  const pad = compact
    ? { top: 22, right: 46, bottom: 36, left: 52 }
    : { top: 28, right: 68, bottom: 44, left: 76 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const intervals = 5;

  const revenueMax = niceCeil(Math.max(...data.map(d => d.revenue)), intervals);
  const unitsMax = niceCeil(Math.max(...data.map(d => d.units)), intervals);

  const x = (i: number) => pad.left + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
  const yRevenue = (v: number) => pad.top + plotH - (v / revenueMax) * plotH;
  const yUnits = (v: number) => pad.top + plotH - (v / unitsMax) * plotH;
  const baseline = pad.top + plotH;

  const revenuePath = smoothPath(data.map((d, i) => ({ x: x(i), y: yRevenue(d.revenue) })));
  const unitsPath = smoothPath(data.map((d, i) => ({ x: x(i), y: yUnits(d.units) })));
  const areaPath = `${revenuePath} L${x(data.length - 1)},${baseline} L${x(0)},${baseline} Z`;
  const ticks = Array.from({ length: intervals + 1 }, (_, i) => i);
  const bandW = data.length > 1 ? plotW / (data.length - 1) : plotW;
  const tickSize = compact ? 11 : 12;

  const hovered = active !== null ? data[active] : null;
  const tooltipLeft = active !== null ? Math.min(Math.max((x(active) / W) * 100, 16), 84) : 0;

  return (
    <div className="chart-multi">
      <div className="chart-multi-scroll">
        <div className="chart-multi-inner" style={{ minWidth: compact ? 420 : 560 }}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="chart-multi-svg"
            role="img"
            aria-label="Multi-axis line chart of daily revenue in Kenyan shillings and units sold over the last 7 days"
            onMouseLeave={() => setActive(null)}
          >
            <defs>
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Shared gridlines + both axes' tick labels */}
            {ticks.map(i => {
              const y = pad.top + plotH - (i / intervals) * plotH;
              return (
                <g key={i}>
                  <line x1={pad.left} y1={y} x2={pad.left + plotW} y2={y} stroke="var(--border)" strokeWidth={1} strokeDasharray={i === 0 ? undefined : '3 5'} />
                  <text x={pad.left - 10} y={y + 4} textAnchor="end" fontSize={tickSize} fontWeight={700} fill="#fbbf24">{compactKsh((revenueMax / intervals) * i)}</text>
                  <text x={pad.left + plotW + 10} y={y + 4} textAnchor="start" fontSize={tickSize} fontWeight={700} fill="#22d3ee">{(unitsMax / intervals) * i}</text>
                </g>
              );
            })}

            {/* Axis titles (full-size chart only) */}
            {!compact && (
              <>
                <text transform={`translate(14 ${pad.top + plotH / 2}) rotate(-90)`} textAnchor="middle" fontSize={11} fontWeight={800} fill="#fbbf24" letterSpacing="0.6">REVENUE (KSH)</text>
                <text transform={`translate(${W - 10} ${pad.top + plotH / 2}) rotate(90)`} textAnchor="middle" fontSize={11} fontWeight={800} fill="#22d3ee" letterSpacing="0.6">UNITS SOLD</text>
              </>
            )}

            {/* Axis lines */}
            <line x1={pad.left} y1={pad.top} x2={pad.left} y2={baseline} stroke="#fbbf24" strokeOpacity={0.5} strokeWidth={1.5} />
            <line x1={pad.left + plotW} y1={pad.top} x2={pad.left + plotW} y2={baseline} stroke="#22d3ee" strokeOpacity={0.5} strokeWidth={1.5} />

            {/* Hover guide */}
            {active !== null && <line x1={x(active)} y1={pad.top} x2={x(active)} y2={baseline} stroke="var(--border-soft)" strokeWidth={1} />}

            {/* Series */}
            <path d={areaPath} fill={`url(#${fillId})`} />
            <path d={revenuePath} fill="none" stroke="#fbbf24" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            <path d={unitsPath} fill="none" stroke="#22d3ee" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="7 5" />

            {data.map((d, i) => (
              <g key={d.label}>
                <circle cx={x(i)} cy={yRevenue(d.revenue)} r={active === i ? 6 : 4} fill="#fbbf24" stroke="var(--bg)" strokeWidth={2} />
                <circle cx={x(i)} cy={yUnits(d.units)} r={active === i ? 6 : 4} fill="#22d3ee" stroke="var(--bg)" strokeWidth={2} />
                <text x={x(i)} y={baseline + 24} textAnchor="middle" fontSize={12} fontWeight={700} fill={active === i ? 'var(--text)' : 'var(--text-muted)'}>{d.label}</text>
                <rect
                  x={x(i) - bandW / 2}
                  y={pad.top}
                  width={bandW}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  tabIndex={0}
                  aria-label={`${d.label}: ${formatKsh(d.revenue)} revenue, ${d.units} units sold`}
                />
              </g>
            ))}
          </svg>

          {hovered && (
            <div className="chart-tooltip" style={{ left: `${tooltipLeft}%` }} role="status">
              <div className="chart-tooltip-title">{hovered.label}</div>
              <div className="chart-tooltip-row"><span className="legend-dot" style={{ background: '#fbbf24' }} />Revenue <strong>{formatKsh(hovered.revenue)}</strong></div>
              <div className="chart-tooltip-row"><span className="legend-dot" style={{ background: '#22d3ee' }} />Units sold <strong>{hovered.units}</strong></div>
            </div>
          )}
        </div>
        <div className="sr-only">
          <table>
            <caption>Daily revenue and units sold, last 7 days</caption>
            <thead><tr><th>Day</th><th>Revenue (Ksh)</th><th>Units sold</th></tr></thead>
            <tbody>
              {data.map(d => <tr key={d.label}><td>{d.label}</td><td>{d.revenue}</td><td>{d.units}</td></tr>)}
            </tbody>
          </table>
        </div>
      </div>

      <div className="chart-lines-legend">
        <span className="legend-item"><span className="legend-line" style={{ background: '#fbbf24' }} />Revenue (Ksh) · left axis</span>
        <span className="legend-item"><span className="legend-line dashed" style={{ color: '#22d3ee' }} />Units sold · right axis</span>
      </div>

    </div>
  );
}


function SaleRow({ s, onClick }: { s: Sale; onClick: () => void }) {
  return (
    <div className="product-row clickable" onClick={onClick}>
      <div className="pr-icon" style={{ fontSize: '1.2rem' }}>🧾</div>
      <div className="pr-body">
        <div className="pr-name">{s.customer}</div>
        <div className="pr-meta"><span>{s.id}</span><span>· {s.items}</span><span>· {s.date}</span></div>
      </div>
      <div className="pr-right">
        <div className="pr-price">{formatKsh(s.total)}</div>
        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{s.payment}</div>
      </div>
    </div>
  );
}

function DebtRow({ d, onCollect, overdueDays = 14 }: { d: Debt; onCollect: (d: Debt) => void; overdueDays?: number }) {
  const ageDays = daysSince(d.since);
  const urgent = ageDays > overdueDays;
  return (
    <div className="debt-row">
      <div className="debt-avatar">{initialsOf(d.name)}</div>
      <div className="debt-body">
        <div className="debt-name">{d.name}</div>
        <div className="debt-meta">📞 {d.phone} · {d.item}</div>
      </div>
      <div className="debt-right">
        <div className="debt-amount" style={{ color: urgent ? '#ef4444' : 'var(--brand-light)' }}>{formatKsh(d.amount)}</div>
        <div className="debt-days">{ageDays === 0 ? 'Today' : `${ageDays} day${ageDays === 1 ? '' : 's'} ago`}{urgent ? ' · URGENT' : ''}</div>
      </div>
      <button className="btn btn-sm btn-green" type="button" onClick={() => onCollect(d)}>Collect</button>
    </div>
  );
}

function EmptyState({ icon, title, subtitle }: { icon: string; title: string; subtitle: string }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: 32, color: 'var(--text-muted)', textAlign: 'center',
    }}>
      <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>{icon}</div>
      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text)', marginBottom: 6 }}>{title}</div>
      <div style={{ fontSize: '0.78rem', lineHeight: 1.5 }}>{subtitle}</div>
    </div>
  );
}

function EtimsBadge({ status }: { status: Sale['etims'] }) {
  return status === 'ok'
    ? <span className="etims-badge etims-ok">✓ Synced</span>
    : <span className="etims-badge etims-pending">⏳ Pending</span>;
}

function Field({
  label,
  value,
  readOnly,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  readOnly?: boolean;
  onChange?: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="form-group">
      <label className="form-label">{label}</label>
      <input
        className="form-input"
        type="text"
        value={value}
        readOnly={readOnly || !onChange}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        placeholder={placeholder}
      />
    </div>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
  disabled = false,
  note,
}: {
  label: string;
  checked: boolean;
  onChange?: (next: boolean) => void;
  disabled?: boolean;
  note?: string;
}) {
  return (
    <div className="setting-toggle">
      <div style={{ minWidth: 0, paddingRight: 12 }}>
        <div style={{ fontWeight: 700, color: 'var(--text)' }}>{label}</div>
        {note && <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 2 }}>{note}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`switch${checked ? ' on' : ''}`}
        onClick={() => onChange?.(!checked)}
        disabled={disabled}
      />
    </div>
  );
}

function RoleToggle({ name, desc, active }: { name: string; desc: string; active: boolean }) {
  return (
    <div className="role-toggle">
      <div style={{ minWidth: 0 }}>
        <div className="role-toggle-name">{name}</div>
        <div className="role-toggle-desc">{desc}</div>
      </div>
      <span className={`role-badge${active ? ' on' : ''}`}>{active ? 'Active' : 'Add'}</span>
    </div>
  );
}

/* ============================================================
   PAGES
   ============================================================ */
type QuickModal = 'add-stock' | 'add-product' | 'record-debt' | 'new-invoice';
type PageBase = {
  name: string;
  greeting: string;
  go: (p: Page) => void;
  toast: (msg: string, icon?: string) => void;
  openModal: (m: QuickModal) => void;
  shopProfile: ShopProfile;
  saveShopProfile: (profile: ShopProfile, options?: { requireCompleteShop?: boolean }) => Promise<boolean>;
  agroSettings: AgroChemistSettingsRecord;
  saveAgroSettings: (settings: AgroChemistSettingsRecord, overrideProfile?: ShopProfile) => Promise<void>;
  savingData: boolean;
  debtOverdueDays: number;
};

function OverviewPage({ products, sales, debts, openPOS, onViewSale, onCollect, ...base }: PageBase & {
  products: Product[]; sales: Sale[]; debts: Debt[];
  openPOS: () => void; onViewSale: (s: Sale) => void; onCollect: (d: Debt) => void;
}) {
  const gpsWeather = useGpsWeather();
  const todayIso = todayLocal();
  const todaySales = sales.filter(s => s.date === todayIso);
  const todayTotal = todaySales.reduce((a, s) => a + s.total, 0);
  const totalDebt = debts.reduce((a, d) => a + d.amount, 0);
  const stockValue = products.reduce((a, p) => a + p.buyPrice * p.stock, 0);
  const lowStock = products.filter(p => p.stock <= p.minStock);
  const etimsPending = sales.filter(s => s.etims === 'pending').length;
  const etimsSynced = sales.length - etimsPending;
  const etimsSyncedPercent = sales.length > 0 ? (etimsSynced / sales.length) * 100 : 0;
  const etimsPendingPercent = sales.length > 0 ? (etimsPending / sales.length) * 100 : 0;
  const topSelling = [...products].sort((a, b) => b.unitsSold30d - a.unitsSold30d).slice(0, 4);
  const topDebtors = [...debts].sort((a, b) => b.amount - a.amount).slice(0, 3);

  // Compute last 7 days revenue and actual units sold strictly from real sales entries
  const chartData = buildLast7Days(sales);
  const weekRevenue = chartData.reduce((a, d) => a + d.revenue, 0);
  const weekUnits = chartData.reduce((a, d) => a + d.units, 0);

  return (
    <div className="overview-page">
      <div className="overview-heading">
        <PageHeader name={base.name} greeting={base.greeting} subtitle="Live business overview" />
        <div className="w-full max-w-full sm:w-auto sm:min-w-[230px] sm:max-w-[300px]">
          <LiveWeatherWidget weather={gpsWeather} theme="agro" variant="pill" />
        </div>
      </div>

      {(lowStock.length > 0 || totalDebt > 0) && (
        <div className="alerts-banner overview-alerts">
          <div className="ab-icon">⚠️</div>
          <div className="ab-body">
            <div className="ab-title">{lowStock.length} product{lowStock.length === 1 ? '' : 's'} need restocking · {formatKsh(totalDebt)} in outstanding debt</div>
            <div className="ab-desc">
              {lowStock.length > 0
                ? `Critical items: ${lowStock.slice(0, 3).map(p => `${p.name} (${p.stock} left)`).join(', ')}`
                : `${debts.length} open credit account${debts.length === 1 ? '' : 's'} to collect`}
            </div>
          </div>
          <button className="ab-action" type="button" onClick={() => base.go(lowStock.length > 0 ? 'stock' : 'debts')}>
            {lowStock.length > 0 ? 'Manage Stock →' : 'View Debts →'}
          </button>
        </div>
      )}

      <div className="panel-grid overview-main-grid">
        <div className="panel overview-quick-panel">
          <div className="panel-head">
            <div className="panel-title">⚡ Quick Actions</div>
            <div className="panel-sub">Run daily shop operations in one tap</div>
          </div>
          <div className="qa-grid">
            <button className="qa-card primary" type="button" onClick={openPOS} aria-label="Start a new point-of-sale transaction">
              <div className="qa-card-top">
                <span className="qa-card-icon gold">💰</span>
                <span className="qa-card-badge">POS</span>
              </div>
              <div>
                <div className="qa-card-title">New Sale</div>
                <div className="qa-card-desc">Ring up walk-in or registered farmers, add items to cart, choose payment method, and print a receipt instantly.</div>
              </div>
              <span className="qa-card-cta">Start selling →</span>
            </button>
            <button className="qa-card stock" type="button" onClick={() => base.openModal('add-stock')} aria-label="Add new stock delivery">
              <div className="qa-card-top">
                <span className="qa-card-icon green">📦</span>
                <span className={`qa-card-badge${lowStock.length > 0 ? ' warn' : ''}`}>{lowStock.length > 0 ? `${lowStock.length} low stock` : `${products.length} in catalog`}</span>
              </div>
              <div>
                <div className="qa-card-title">Add Stock</div>
                <div className="qa-card-desc">Record a supplier delivery or add a new product, update cost price and current stock levels.</div>
              </div>
              <span className="qa-card-cta">Receive delivery →</span>
            </button>
            <button className="qa-card debt" type="button" onClick={() => base.openModal('record-debt')} aria-label="Record a new customer debt">
              <div className="qa-card-top">
                <span className="qa-card-icon red">💸</span>
                <span className={`qa-card-badge${debts.length > 0 ? ' bad' : ''}`}>{debts.length} open credit</span>
              </div>
              <div>
                <div className="qa-card-title">Record Debt</div>
                <div className="qa-card-desc">Log goods sold on credit with customer name, phone, amount, due date, and repayment notes. Track outstanding farmer credit.</div>
              </div>
              <span className="qa-card-cta">Log credit sale →</span>
            </button>
            <button className="qa-card invoice" type="button" onClick={() => base.openModal('new-invoice')} aria-label="Create a new eTIMS tax invoice">
              <div className="qa-card-top">
                <span className="qa-card-icon purple">🧾</span>
                <span className={`qa-card-badge${etimsPending > 0 ? ' warn' : ''}`}>{etimsPending} pending eTIMS</span>
              </div>
              <div>
                <div className="qa-card-title">New eTIMS Invoice</div>
                <div className="qa-card-desc">Issue a KRA-compliant tax invoice with VAT line items. Transmit to eTIMS instantly or save as pending for later submission.</div>
              </div>
              <span className="qa-card-cta">Create invoice →</span>
            </button>
          </div>
        </div>
        <div className="overview-support">
          <div className="panel" style={{ marginBottom: 16 }}>
            <div className="panel-head">
              <div className="panel-title">📈 Revenue vs Units — Last 7 Days</div>
              <button className="panel-action" type="button" onClick={() => base.go('reports')}>Details →</button>
            </div>
            <MultiAxisLineChart data={chartData} compact />
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)', fontSize: '0.82rem' }}>
              <span style={{ color: 'var(--text-muted)' }}>7-day total</span>
              <strong style={{ color: 'var(--brand-light)' }}>{formatKsh(weekRevenue)} · {weekUnits} unit{weekUnits === 1 ? '' : 's'}</strong>
            </div>
          </div>
          <div className="panel">
            <div className="panel-head">
              <div className="panel-title">✅ KRA eTIMS Status</div>
              <button className="panel-action" type="button" onClick={() => base.go('etims')}>Manage →</button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: 14, background: etimsPending > 0 ? 'rgba(251,191,36,0.08)' : 'rgba(52,211,153,0.08)', border: `1px solid ${etimsPending > 0 ? 'rgba(251,191,36,0.3)' : 'rgba(52,211,153,0.3)'}`, borderRadius: 12, marginBottom: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>{etimsPending > 0 ? `${etimsPending} Invoice${etimsPending === 1 ? '' : 's'} Pending` : 'KRA eTIMS not connected'}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>{etimsSynced} of {sales.length} transmitted</div>
              </div>
              <span className={`etims-badge ${etimsPending > 0 ? 'etims-pending' : 'etims-ok'}`}>{etimsPending > 0 ? '⏳ Action needed' : '✓ Synced'}</span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-mid)', lineHeight: 1.7 }}>
              <div><strong style={{ color: 'var(--text)' }}>PIN:</strong> {base.shopProfile.kraPin || 'Not set'}</div>
              <div><strong style={{ color: 'var(--text)' }}>Total invoices:</strong> {sales.length} recorded</div>
              <div><strong style={{ color: 'var(--text)' }}>Pending:</strong> {etimsPending} to submit</div>
            </div>
          </div>
        </div>
      </div>

      <section className="business-snapshot" aria-labelledby="business-snapshot-title">
        <div className="business-snapshot-header">
          <h2 id="business-snapshot-title">Business at a glance</h2>
          <span className="business-snapshot-period">Today</span>
        </div>
        <div className="business-snapshot-sales">
          <div className="business-snapshot-sales-copy">
            <span className="business-snapshot-label">Today&apos;s sales</span>
            <strong className="business-snapshot-total">{formatKsh(todayTotal)}</strong>
            <span className="business-snapshot-caption">{todaySales.length} transaction{todaySales.length === 1 ? '' : 's'}</span>
          </div>
          <span className="business-snapshot-icon" aria-hidden="true">💰</span>
        </div>
        <div className="business-snapshot-balances">
          <div className="business-snapshot-balance">
            <span className="business-snapshot-label">Outstanding debt</span>
            <strong className="business-snapshot-balance-value">{formatKsh(totalDebt)}</strong>
            <span className="business-snapshot-caption">{debts.length} farmer{debts.length === 1 ? ' owes' : 's owe'} you</span>
          </div>
          <div className="business-snapshot-balance">
            <span className="business-snapshot-label">Stock value</span>
            <strong className="business-snapshot-balance-value">{formatKsh(stockValue)}</strong>
            <span className="business-snapshot-caption">{products.length} product{products.length === 1 ? '' : 's'}</span>
          </div>
        </div>
        <div className="business-snapshot-etims">
          <div className="business-snapshot-etims-header">
            <span className="business-snapshot-label">KRA eTIMS receipts</span>
            <span className={`business-snapshot-status${sales.length === 0 ? '' : etimsPending > 0 ? ' pending' : ' synced'}`}>
              {sales.length === 0 ? 'No receipts' : etimsPending > 0 ? `${etimsPending} pending` : 'All synced'}
            </span>
          </div>
          <div
            className="business-snapshot-progress"
            role="img"
            aria-label={`eTIMS receipts: ${etimsSynced} synced, ${etimsPending} pending, ${sales.length} total`}
          >
            <span className="business-snapshot-progress-synced" style={{ width: `${etimsSyncedPercent}%` }} aria-hidden="true" />
            <span className="business-snapshot-progress-pending" style={{ width: `${etimsPendingPercent}%` }} aria-hidden="true" />
          </div>
          <div className="business-snapshot-legend">
            <span><i className="business-snapshot-legend-synced" aria-hidden="true" />{etimsSynced} synced</span>
            <span><i className="business-snapshot-legend-pending" aria-hidden="true" />{etimsPending} pending</span>
          </div>
        </div>
      </section>

      <div className="panel-grid eq overview-secondary">
        <div className="panel">
          <div className="panel-head">
            <div className="panel-title">🔥 Top Selling (Last 30 Days)</div>
            <button className="panel-action" type="button" onClick={() => base.go('intelligence')}>Full Analysis →</button>
          </div>
          {topSelling.length > 0 ? topSelling.map((p, i) => (
            <div className="product-row" key={p.id}>
              <div className="pr-icon">{p.emoji}</div>
              <div className="pr-body">
                <div className="pr-name">{i + 1}. {p.name}</div>
                <div className="pr-meta"><span>📦 {p.stock} in stock</span><span>· {p.category}</span></div>
              </div>
              <div className="pr-right">
                <div className="pr-price">{p.unitsSold30d} sold</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>30 days</div>
              </div>
            </div>
          )) : <EmptyState icon="📦" title="No products yet" subtitle="Add your first product from Quick Actions → Add Stock to see top sellers." />}
        </div>
        <div className="panel">
          <div className="panel-head">
            <div className="panel-title">⚠️ Low Stock Alerts</div>
            <button className="panel-action" type="button" onClick={() => base.go('stock')}>Manage →</button>
          </div>
          {lowStock.length > 0 ? lowStock.slice(0, 4).map(p => {
            const status = stockStatus(p);
            return (
              <div className="product-row" key={p.id}>
                <div className="pr-icon">{p.emoji}</div>
                <div className="pr-body">
                  <div className="pr-name">{p.name}</div>
                  <div className="pr-meta"><span>Min: {p.minStock}</span><span>· Reorder needed</span></div>
                </div>
                <div className="pr-right">
                  <span className={`pr-stock stock-${status}`}>{p.stock === 0 ? 'OUT OF STOCK' : `${p.stock} left`}</span>
                </div>
              </div>
            );
          }) : <EmptyState icon="✅" title="All stocked up" subtitle="No products are below minimum stock thresholds." />}
        </div>
      </div>

      <div className="panel-grid overview-secondary">
        <div className="panel">
          <div className="panel-head">
            <div className="panel-title">💸 Top Debtors</div>
            <button className="panel-action" type="button" onClick={() => base.go('debts')}>Manage All →</button>
          </div>
          {topDebtors.length > 0 ? topDebtors.map((d, idx) => <DebtRow key={`${d.customerId}-${d.since}-${idx}`} d={d} onCollect={onCollect} overdueDays={base.debtOverdueDays} />) : <EmptyState icon="💸" title="No outstanding debts" subtitle="All farmers have settled their accounts." />}
        </div>
        <div className="panel">
          <div className="panel-head">
            <div className="panel-title">🧾 Recent Sales</div>
            <button className="panel-action" type="button" onClick={() => base.go('sales')}>All Sales →</button>
          </div>
          {sales.length > 0 ? sales.slice(0, 4).map(s => <SaleRow key={s.id} s={s} onClick={() => onViewSale(s)} />) : <EmptyState icon="🧾" title="No recorded activity" subtitle="No sales recorded yet. Record your first sale from Quick Actions → New Sale." />}
        </div>
      </div>
    </div>
  );
}

function PosPage({ openPOS, ...base }: PageBase & { openPOS: () => void }) {
  return (
    <>
      <PageHeader name={base.name} greeting={base.greeting} subtitle="Point of Sale · Record a new sale" />
      <div className="panel empty-hero">
        <div className="big">💰</div>
        <h2>Ready to Record a Sale?</h2>
        <p>Quick POS for walk-in farmers and registered customers. Add items to cart, choose payment method, and auto-submit to KRA eTIMS.</p>
        <button className="btn btn-primary" style={{ padding: '16px 40px', fontSize: '1rem' }} type="button" onClick={openPOS}>🚀 Start New Sale</button>
      </div>
    </>
  );
}

function SalesPage({ sales, initialQuery = '', ...base }: PageBase & { sales: Sale[]; initialQuery?: string }) {
  const [payment, setPayment] = useState('');
  const [etims, setEtims] = useState('');
  const [q, setQ] = useState(initialQuery);
  const rows = sales.filter(s => {
    const text = `${s.id} ${s.customer} ${s.items} ${s.notes ?? ''}`.toLowerCase();
    const matchesPay =
      !payment ||
      s.payment === payment ||
      (payment === 'Bank Transfer' && (s.payment === 'Bank' || s.payment === 'Bank/Card'));
    return matchesPay && (!etims || s.etims === etims) && (!q || text.includes(q.toLowerCase()));
  });
  return (
    <>
      <PageHeader name={base.name} greeting={base.greeting} subtitle="All sales records with eTIMS status" />
      <div className="filter-bar">
        <select value={payment} onChange={e => setPayment(e.target.value)} aria-label="Filter by payment">
          <option value="">All payments</option><option value="Cash">Cash</option><option value="M-Pesa">M-Pesa</option><option value="Credit">Credit</option><option value="Bank Transfer">Bank Transfer</option>
        </select>
        <select value={etims} onChange={e => setEtims(e.target.value)} aria-label="Filter by eTIMS status">
          <option value="">All eTIMS</option><option value="ok">Submitted</option><option value="pending">Pending</option>
        </select>
        <input type="text" value={q} onChange={e => setQ(e.target.value)} placeholder="Search by customer or receipt #…" />
        <span className="filter-count">{rows.length} sale{rows.length === 1 ? '' : 's'}</span>
      </div>
      <div className="panel">
        {rows.length > 0 ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Receipt #</th><th>Date</th><th>Customer</th><th>Items</th><th>Units</th><th>Payment</th><th>eTIMS</th><th>Total</th></tr></thead>
              <tbody>
                {rows.map(s => (
                  <tr key={s.id}>
                    <td data-label="Receipt #"><span className="tag-pill">{s.id}</span></td>
                    <td data-label="Date">{s.date}</td>
                    <td data-label="Customer"><strong>{s.customer}</strong></td>
                    <td data-label="Items">{s.items}</td>
                    <td data-label="Units" className="mono">{saleUnits(s)}</td>
                    <td data-label="Payment">{s.payment}</td>
                    <td data-label="eTIMS"><EtimsBadge status={s.etims} /></td>
                    <td data-label="Total"><strong style={{ color: 'var(--brand-light)' }}>{formatKsh(s.total)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="🧾" title="No sales recorded" subtitle="Sales completed via POS or eTIMS Invoices will appear here with real figures." />
        )}
      </div>
    </>
  );
}

function ProductsPage({
  products,
  supplierErpState,
  onlineOrders,
  onlineFarmers,
  shopOpen,
  initialQuery = '',
  onTogglePublish,
  onToggleNegotiable,
  onToggleProductPurchaseTerm,
  onUpdateStorefront,
  onRestockProduct,
  onRemoveProduct,
  onAdvanceOrder,
  onSmartPhotoUpload,
  ...base
}: PageBase & {
  products: Product[];
  supplierErpState: SupplierErpState;
  onlineOrders: OnlineAgroOrder[];
  onlineFarmers: FarmerPresence[];
  shopOpen: boolean;
  initialQuery?: string;
  onTogglePublish: (id: string) => void;
  onToggleNegotiable: (id: string) => void;
  onToggleProductPurchaseTerm: (product: Product) => void;
  onUpdateStorefront: (id: string, patch: Partial<Product>) => void;
  onRestockProduct: (id: string) => void;
  onRemoveProduct: (id: string) => void;
  onAdvanceOrder: (orderId: string, status: OnlineOrderStatus) => void;
  onSmartPhotoUpload: (file: File) => void;
}) {
  const [category, setCategory] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'shop-only' | 'marketplace'>('all');
  const [pricingFilter, setPricingFilter] = useState<'all' | 'negotiable' | 'fixed'>('all');
  const [q, setQ] = useState(initialQuery);
  const [editId, setEditId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const editProduct = useMemo(() => products.find(p => p.id === editId) ?? null, [products, editId]);
  const productToRemove = useMemo(() => products.find(p => p.id === confirmRemoveId) ?? null, [products, confirmRemoveId]);

  const [editBuyPrice, setEditBuyPrice] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editMinStock, setEditMinStock] = useState('');
  const [editNegotiable, setEditNegotiable] = useState(false);
  const [editMinNegPrice, setEditMinNegPrice] = useState('');
  const [editPublishedOnline, setEditPublishedOnline] = useState(false);
  const [editPackSize, setEditPackSize] = useState('');
  const [editSpecies, setEditSpecies] = useState('All livestock');
  const [editDosage, setEditDosage] = useState('');
  const [editWithdraw, setEditWithdraw] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editDelivery, setEditDelivery] = useState(true);
  const [editDeliveryFee, setEditDeliveryFee] = useState('150');
  const [editBulkMin, setEditBulkMin] = useState('5');
  const [editBulkPct, setEditBulkPct] = useState('5');
  const [editImage, setEditImage] = useState('');
  const [editDetectBanner, setEditDetectBanner] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const quickSmartScanRef = useRef<HTMLInputElement>(null);

  const openEditor = (p: Product) => {
    setEditId(p.id);
    setEditDetectBanner(null);
    setEditBuyPrice(String(p.buyPrice));
    setEditPrice(String(p.sellPrice));
    setEditMinStock(String(p.minStock));
    setEditNegotiable(Boolean(p.negotiable));
    setEditMinNegPrice(p.minNegotiablePrice ? String(p.minNegotiablePrice) : '');
    setEditPublishedOnline(Boolean(p.publishedOnline));
    setEditPackSize(p.packSize ?? '');
    setEditSpecies(p.targetSpecies ?? 'All livestock');
    setEditDosage(p.dosageOrUsage ?? '');
    setEditWithdraw(p.withdrawalPeriod ?? '');
    setEditDesc(p.description ?? '');
    setEditDelivery(p.deliveryAvailable !== false);
    setEditDeliveryFee(String(p.deliveryFeeKsh ?? 150));
    setEditBulkMin(String(p.bulkMinQty ?? 5));
    setEditBulkPct(String(p.bulkDiscountPct ?? 5));
    setEditImage(p.imageUrl ?? '');
  };

  const handleEditPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const detected = await analyzeProductImageFile(file, {
        existingProducts: products,
        preferredRole: 'agro-chemist',
      });
      setEditImage(detected.imageUrl);
      if (!editPackSize.trim()) setEditPackSize(detected.packSize);
      setEditSpecies(detected.targetSpecies);
      if (!editDosage.trim()) setEditDosage(detected.dosageOrUsage);
      if (!editWithdraw.trim()) setEditWithdraw(detected.withdrawalPeriod);
      if (!editDesc.trim()) setEditDesc(detected.description);
      if (detected.rememberedPrice && detected.rememberedSellPrice) {
        setEditBuyPrice(String(detected.rememberedBuyPrice ?? editBuyPrice));
        setEditPrice(String(detected.rememberedSellPrice));
        setEditDetectBanner(
          `🧠 Photo analyzed! Auto-detected details & remembered price (${formatKsh(detected.rememberedSellPrice)}).`,
        );
      } else {
        setEditDetectBanner(
          `✨ Photo analyzed! Auto-filled pack size, dosage & details. Verify or edit the price if needed.`,
        );
      }
    } catch {
      // ignore
    }
  };

  const saveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProduct) return;
    const nextBuy = Math.max(1, Number(editBuyPrice) || editProduct.buyPrice);
    const nextSell = Math.max(1, Number(editPrice) || editProduct.sellPrice);
    const rawMinNeg = editNegotiable && editMinNegPrice.trim() !== '' ? Number(editMinNegPrice) : undefined;
    if (rawMinNeg !== undefined && (!(rawMinNeg > 0) || rawMinNeg >= nextSell)) {
      base.toast('Minimum negotiable price must be lower than the selling price.', '⚠️');
      return;
    }
    const nextMinNeg = rawMinNeg;

    rememberSmartProductPrice({
      name: editProduct.name,
      agroCategory: editProduct.category,
      farmerCategory: mapAgroCategoryToListingCategory(editProduct.category),
      emoji: editProduct.emoji,
      packSize: editPackSize.trim() || undefined,
      supplier: editProduct.supplier,
      targetSpecies: editSpecies.trim() || undefined,
      dosageOrUsage: editDosage.trim() || undefined,
      withdrawalPeriod: editWithdraw.trim() || undefined,
      description: editDesc.trim() || undefined,
      buyPrice: nextBuy,
      sellPrice: nextSell,
      negotiable: editNegotiable,
      minNegotiablePrice: nextMinNeg,
    });

    onUpdateStorefront(editProduct.id, {
      buyPrice: nextBuy,
      sellPrice: nextSell,
      minStock: Math.max(0, Number(editMinStock) || 0),
      negotiable: editNegotiable,
      minNegotiablePrice: nextMinNeg,
      publishedOnline: editPublishedOnline,
      packSize: editPackSize.trim() || undefined,
      targetSpecies: editSpecies.trim() || undefined,
      dosageOrUsage: editDosage.trim() || undefined,
      withdrawalPeriod: editWithdraw.trim() || undefined,
      description: editDesc.trim() || undefined,
      deliveryAvailable: editDelivery,
      deliveryFeeKsh: editDelivery ? Math.max(0, Number(editDeliveryFee) || 0) : 0,
      bulkMinQty: Number(editBulkMin) > 1 ? Number(editBulkMin) : undefined,
      bulkDiscountPct: Number(editBulkPct) > 0 ? Number(editBulkPct) : undefined,
      imageUrl: editImage || undefined,
    });
    setEditId(null);
  };

  const rows = products.filter(p => {
    const text = `${p.name} ${p.id} ${p.supplier} ${p.category} ${p.packSize ?? ''}`.toLowerCase();
    const isOnline = Boolean(p.publishedOnline);
    const isNeg = Boolean(p.negotiable);
    const matchesVis =
      visibilityFilter === 'all' ||
      (visibilityFilter === 'marketplace' && isOnline) ||
      (visibilityFilter === 'shop-only' && !isOnline);
    const matchesPrice =
      pricingFilter === 'all' ||
      (pricingFilter === 'negotiable' && isNeg) ||
      (pricingFilter === 'fixed' && !isNeg);
    return (!category || p.category === category) && matchesVis && matchesPrice && (!q || text.includes(q.toLowerCase()));
  });

  const publishedCount = products.filter(p => Boolean(p.publishedOnline)).length;
  const shopOnlyCount = products.length - publishedCount;
  const negotiableCount = products.filter(p => Boolean(p.negotiable)).length;
  const onlineRevenue = onlineOrders.reduce((a, o) => a + o.total, 0);
  const activeOnlineFarmers = onlineFarmers.filter(f => f.isOnline);
  const marketplaceHref = category
    ? `/dashboard/farmer?section=marketplace&category=${encodeURIComponent(mapAgroCategoryToListingCategory(category as Product['category']))}`
    : '/dashboard/farmer?section=marketplace';

  const clusterSummaries = (['Feed', 'Drugs', 'Supplements', 'Equipment'] as const).map(cat => {
    const clusterName = mapAgroCategoryToListingCategory(cat);
    const catProducts = products.filter(p => p.category === cat);
    const pubProducts = catProducts.filter(p => Boolean(p.publishedOnline));
    const availableUnits = pubProducts.reduce((sum, p) => sum + p.stock, 0);
    const emoji = cat === 'Feed' ? '🌾' : cat === 'Drugs' ? '💊' : cat === 'Supplements' ? '🧂' : '🛠️';
    return {
      agroCat: cat,
      clusterName,
      emoji,
      totalInShop: catProducts.length,
      publishedCount: pubProducts.length,
      availableUnits,
    };
  });

  return (
    <>
      <PageHeader
        name={base.name}
        greeting={base.greeting}
        subtitle="Shop Inventory Records & Marketplace Authority · Control shop items, negotiability & online visibility"
      />

      <div className="stat-grid">
        <StatCard label="Total Shop Records" icon="🏪" value={products.length} sub={`${products.reduce((a, p) => a + p.stock, 0)} total units in shop`} />
        <StatCard label="Shop-Only Records" icon="🔒" iconClass="blue" value={shopOnlyCount} sub="Private internal shop & POS records" />
        <StatCard label="Authorized on Marketplace" icon="🌐" iconClass="green" value={publishedCount} sub={`${negotiableCount} marked negotiable`} tone="success" />
        <StatCard label="Online Store Revenue" icon="💰" iconClass="purple" value={formatKsh(onlineRevenue)} sub={`${onlineOrders.length} online farmer orders`} tone="success" />
      </div>

      {/* Live Farmer Online Availability & Systematic Marketplace Cluster Tallies */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div className="panel-title">📡 Live Farmer Online Availability &amp; Systematic Marketplace Clusters</div>
            <div className="panel-sub">
              Verified items authorized for Marketplace are systematically tallied into their specific Farmer Marketplace cluster (`Feed`, `Medicines`, `Supplements`, `Equipment`).
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '0.72rem',
                padding: '5px 11px',
                borderRadius: 999,
                fontWeight: 800,
                background: activeOnlineFarmers.length > 0 ? 'rgba(52, 211, 153, 0.16)' : 'var(--surface-2)',
                color: activeOnlineFarmers.length > 0 ? '#34d399' : 'var(--text-muted)',
                border: `1px solid ${activeOnlineFarmers.length > 0 ? 'rgba(52, 211, 153, 0.4)' : 'var(--border)'}`,
              }}
            >
              {activeOnlineFarmers.length > 0
                ? `🟢 ${activeOnlineFarmers.length} Farmer${activeOnlineFarmers.length === 1 ? '' : 's'} Online (${activeOnlineFarmers.map(f => `${f.name} · ${f.activeSection === 'marketplace' ? 'In Marketplace' : f.activeSection}`).join(', ')})`
                : '⚪ 0 Farmers Currently Online · Storefront Ready 24/7'}
            </span>
            <Link
              href={marketplaceHref}
              className="btn btn-primary btn-sm"
              style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              🛒 View Farmer Marketplace {category ? `(${mapAgroCategoryToListingCategory(category as Product['category'])} Cluster)` : ''} →
            </Link>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
          {clusterSummaries.map(cl => (
            <div
              key={cl.agroCat}
              style={{
                padding: '12px 14px',
                borderRadius: 10,
                border: category === cl.agroCat ? '1.5px solid #34d399' : '1px solid var(--border)',
                background: 'var(--surface-2)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 900, fontSize: '0.84rem', color: 'var(--text)' }}>
                  {cl.emoji} {cl.clusterName} Cluster
                </span>
                <span style={{ fontSize: '0.68rem', padding: '2px 7px', borderRadius: 999, background: cl.publishedCount > 0 ? 'rgba(52, 211, 153, 0.16)' : 'var(--surface-3)', color: cl.publishedCount > 0 ? '#34d399' : 'var(--text-muted)', fontWeight: 800 }}>
                  {cl.publishedCount} Live / {cl.totalInShop} Shop
                </span>
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                {cl.publishedCount > 0
                  ? `${cl.availableUnits} verified units available online`
                  : 'No shop items authorized in this cluster yet'}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ fontSize: '0.68rem', padding: '3px 8px' }}
                  onClick={() => setCategory(category === cl.agroCat ? '' : cl.agroCat)}
                >
                  {category === cl.agroCat ? 'Showing Cluster ✓' : `Filter ${cl.agroCat}`}
                </button>
                <Link
                  href={`/dashboard/farmer?section=marketplace&category=${encodeURIComponent(cl.clusterName)}`}
                  style={{ fontSize: '0.7rem', fontWeight: 800, color: '#34d399', textDecoration: 'none' }}
                >
                  Open Cluster ↗
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="filter-bar">
        <select value={category} onChange={e => setCategory(e.target.value)} aria-label="Filter by category">
          <option value="">All categories</option>
          <option value="Feed">🌾 Feed (Feed Cluster)</option>
          <option value="Drugs">💊 Drugs (Medicines Cluster)</option>
          <option value="Supplements">🧂 Supplements (Supplements Cluster)</option>
          <option value="Equipment">🛠️ Equipment (Equipment Cluster)</option>
        </select>
        <select
          value={visibilityFilter}
          onChange={e => setVisibilityFilter(e.target.value as 'all' | 'shop-only' | 'marketplace')}
          aria-label="Filter by visibility authority"
        >
          <option value="all">All Shop Items ({products.length})</option>
          <option value="shop-only">🏪 Shop Records Only ({shopOnlyCount})</option>
          <option value="marketplace">🌐 Authorized on Marketplace ({publishedCount})</option>
        </select>
        <select
          value={pricingFilter}
          onChange={e => setPricingFilter(e.target.value as 'all' | 'negotiable' | 'fixed')}
          aria-label="Filter by negotiability"
        >
          <option value="all">All Pricing Terms</option>
          <option value="negotiable">🤝 Negotiable ({negotiableCount})</option>
          <option value="fixed">🔒 Fixed Price ({products.length - negotiableCount})</option>
        </select>
        <input type="text" value={q} onChange={e => setQ(e.target.value)} placeholder="Search shop records, pack size, supplier…" />
        <input
          ref={quickSmartScanRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={e => {
            const file = e.target.files?.[0];
            if (file) onSmartPhotoUpload(file);
            e.target.value = '';
          }}
        />
        <button
          className="btn btn-green btn-sm"
          type="button"
          onClick={() => quickSmartScanRef.current?.click()}
          title="Upload a photo of any product — AI automatically detects details and remembers previous prices"
        >
          📸 Upload Photo to Auto-Detect
        </button>
        <button className="btn btn-primary btn-sm" type="button" onClick={() => base.openModal('add-product')}>
          + Record / Upload Product
        </button>
        <Link
          href={marketplaceHref}
          className="btn btn-outline btn-sm"
          style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          🐄 View Farmer Marketplace →
        </Link>
        <span className="filter-count">{rows.length} record{rows.length === 1 ? '' : 's'}</span>
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head">
          <div>
            <div className="panel-title">🏪 Shop Item Records &amp; Marketplace Visibility Authority</div>
            <div className="panel-sub">
              All items are recorded in your shop ledger first. Use your authority controls on each item to set <strong>Negotiable vs Fixed Price</strong> and decide whether to <strong>Keep in Shop Only</strong> or <strong>Allow on Farmer Marketplace</strong>.
            </div>
          </div>
          <button className="panel-action" type="button" onClick={() => base.openModal('add-product')}>
            + Add Shop Item
          </button>
        </div>

        {rows.length > 0 ? (
          <div className="product-record-grid">
            {rows.map(p => {
              const status = stockStatus(p);
              const label = status === 'ok' ? `${p.stock} in stock` : status === 'out' ? 'OUT OF STOCK' : `${p.stock} left`;
              const isOnline = Boolean(p.publishedOnline);
              const isNeg = Boolean(p.negotiable);
              const wholesale = getProductWholesaleSummary(p, supplierErpState);
              return (
                <div className="product-row product-record-card" key={p.id} style={{ width: '100%', minWidth: 0, marginBottom: 0 }}>
                  <div className="pr-icon">
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.imageUrl} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    ) : (
                      p.emoji
                    )}
                  </div>
                  <div className="pr-body">
                    <div className="pr-name" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span>{p.name}</span>
                      {p.packSize && (
                        <span style={{ fontSize: '0.7rem', padding: '1px 7px', borderRadius: 6, background: 'var(--surface-2)', color: 'var(--text-mid)', fontWeight: 700 }}>
                          {p.packSize}
                        </span>
                      )}
                      <span
                        style={{
                          fontSize: '0.65rem',
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontWeight: 800,
                          background: isOnline ? 'rgba(52, 211, 153, 0.15)' : 'rgba(96, 165, 250, 0.14)',
                          color: isOnline ? '#34d399' : '#93c5fd',
                          border: `1px solid ${isOnline ? 'rgba(52, 211, 153, 0.35)' : 'rgba(96, 165, 250, 0.32)'}`,
                        }}
                      >
                        {isOnline ? '🌐 Authorized on Marketplace' : '🏪 Shop Record Only'}
                      </span>
                      <span
                        style={{
                          fontSize: '0.65rem',
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontWeight: 800,
                          background: isNeg ? 'rgba(251, 191, 36, 0.15)' : 'var(--surface-3)',
                          color: isNeg ? '#fbbf24' : 'var(--text-muted)',
                          border: `1px solid ${isNeg ? 'rgba(251, 191, 36, 0.35)' : 'var(--border)'}`,
                        }}
                      >
                        {isNeg
                          ? `🤝 Negotiable${p.minNegotiablePrice ? ` (Min ${formatKsh(p.minNegotiablePrice)})` : ''}`
                          : '🔒 Fixed Price'}
                      </span>
                      <span
                        style={{
                          fontSize: '0.65rem',
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontWeight: 800,
                          background:
                            wholesale.classification === 'Credit'
                              ? 'rgba(239, 68, 68, 0.15)'
                              : wholesale.classification === 'Split'
                                ? 'rgba(251, 191, 36, 0.15)'
                                : 'rgba(52, 211, 153, 0.15)',
                          color:
                            wholesale.classification === 'Credit'
                              ? '#f87171'
                              : wholesale.classification === 'Split'
                                ? '#fbbf24'
                                : '#34d399',
                          border: `1px solid ${
                            wholesale.classification === 'Credit'
                              ? 'rgba(239, 68, 68, 0.38)'
                              : wholesale.classification === 'Split'
                                ? 'rgba(251, 191, 36, 0.38)'
                                : 'rgba(52, 211, 153, 0.35)'
                          }`,
                        }}
                      >
                        {wholesale.classification === 'Credit'
                          ? `📝 Supplied on Credit (${wholesale.balanceOwed > 0 ? `Owes ${formatKsh(wholesale.balanceOwed)}` : 'Settled'})`
                          : wholesale.classification === 'Split'
                            ? `⚖️ Split Purchase (${wholesale.balanceOwed > 0 ? `Owes ${formatKsh(wholesale.balanceOwed)}` : 'Settled'})`
                            : '💵 Bought on Cash (Paid)'}
                      </span>
                      {p.bulkMinQty && p.bulkDiscountPct && (
                        <span style={{ fontSize: '0.65rem', padding: '2px 8px', borderRadius: 999, background: 'rgba(168, 85, 247, 0.14)', color: '#c084fc', fontWeight: 800 }}>
                          🏷️ Buy {p.bulkMinQty}+ save {p.bulkDiscountPct}%
                        </span>
                      )}
                    </div>
                    <div className="pr-meta" style={{ marginTop: 3 }}>
                      <span>🏷️ {p.id}</span>
                      <span>· Cluster: <strong>{mapAgroCategoryToListingCategory(p.category)}</strong></span>
                      <span>· Supplier: <strong>{p.supplier}</strong></span>
                      <span>· Cost: {formatKsh(p.buyPrice)}</span>
                      {wholesale.invoiceNo !== '—' && <span>· Invoice: {wholesale.invoiceNo}</span>}
                      <span>
                        · {isOnline
                          ? p.stock > 0 && shopOpen
                            ? `🟢 Available to Online Farmers (${p.stock} units)`
                            : p.stock === 0
                              ? '🔴 Out of Stock Online'
                              : '🟡 Shop Closed'
                          : '🔒 Internal Shop Record'}
                      </span>
                      {p.targetSpecies && <span>· 🐄 {p.targetSpecies}</span>}
                      {p.dosageOrUsage && <span>· 📋 {p.dosageOrUsage}</span>}
                    </div>
                  </div>
                  <div className="pr-right" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ textAlign: 'right', marginRight: 6 }}>
                      <div className="pr-price">{formatKsh(p.sellPrice)}</div>
                      <span className={`pr-stock stock-${status}`}>{label}</span>
                    </div>
                    {isOnline && (
                      <Link
                        href={`/dashboard/farmer?section=marketplace&category=${encodeURIComponent(mapAgroCategoryToListingCategory(p.category))}`}
                        className="btn btn-outline btn-sm"
                        style={{ textDecoration: 'none', color: '#34d399', borderColor: 'rgba(52, 211, 153, 0.4)' }}
                        title="Open this item's cluster directly in the Farmer Marketplace"
                      >
                        ↗ View in {mapAgroCategoryToListingCategory(p.category)}
                      </Link>
                    )}
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => onToggleProductPurchaseTerm(p)}
                      title="Switch how this stock was bought from the supplier (Cash Paid vs Supplied on Credit)"
                      style={{
                        borderColor: wholesale.classification === 'Credit' ? 'rgba(239, 68, 68, 0.5)' : 'rgba(52, 211, 153, 0.45)',
                        color: wholesale.classification === 'Credit' ? '#f87171' : '#34d399',
                      }}
                    >
                      {wholesale.classification === 'Credit' ? '📝 On Credit (Switch to Cash)' : '💵 Cash Bought (Mark Credit)'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => onToggleNegotiable(p.id)}
                      title="Toggle whether farmers can negotiate this product's price"
                      style={{
                        borderColor: isNeg ? 'rgba(251, 191, 36, 0.5)' : undefined,
                        color: isNeg ? '#fbbf24' : undefined,
                      }}
                    >
                      {isNeg ? '🤝 Negotiable ✓' : '🔒 Make Negotiable'}
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${isOnline ? 'btn-outline' : 'btn-green'}`}
                      onClick={() => onTogglePublish(p.id)}
                      title={isOnline ? 'Revoke Marketplace visibility (keep in shop records only)' : 'Authorize this shop item to appear on the Farmer Marketplace'}
                    >
                      {isOnline ? '🏪 Keep Shop-Only' : '🌐 Allow on Marketplace'}
                    </button>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => openEditor(p)}
                      >
                        ✏️ Edit Record
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setConfirmRemoveId(p.id)}
                        title={
                          isOnline
                            ? 'Remove this product permanently from your shop and Farmer Marketplace'
                            : 'Remove this product permanently from your shop records'
                        }
                        style={{
                          borderColor: 'rgba(239, 68, 68, 0.5)',
                          color: '#f87171',
                          background: 'rgba(239, 68, 68, 0.08)',
                        }}
                      >
                        🗑️ Remove
                      </button>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onRestockProduct(p.id)}
                    >
                      + Stock
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon="🏪"
            title="No shop items recorded yet"
            subtitle="Click '+ Record / Upload Product' above to add an item to your shop inventory records. You can keep it private for shop records only or authorize it to appear on the Farmer Marketplace."
          />
        )}
      </div>

      {/* Live Online Farmer Orders & Fulfilment Queue */}
      <div className="panel">
        <div className="panel-head">
          <div>
            <div className="panel-title">🛒 Incoming Online Orders from Farmer Marketplace</div>
            <div className="panel-sub">Real-time orders placed online by farmers — stock, sales, and eTIMS invoices sync automatically</div>
          </div>
          <span className="tag-pill">{onlineOrders.length} total</span>
        </div>

        {onlineOrders.length > 0 ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order / eTIMS</th>
                  <th>Farmer &amp; Contact</th>
                  <th>Items Ordered</th>
                  <th>Fulfilment &amp; Destination</th>
                  <th>Payment</th>
                  <th>Total</th>
                  <th>Status &amp; Action</th>
                </tr>
              </thead>
              <tbody>
                {onlineOrders.map(order => {
                  const nextStatus: OnlineOrderStatus | null =
                    order.status === 'Pending'
                      ? 'Packed'
                      : order.status === 'Packed'
                        ? 'Dispatched'
                        : order.status === 'Dispatched'
                          ? 'Delivered'
                          : null;
                  const nextLabel =
                    order.status === 'Pending'
                      ? '📦 Confirm & Pack'
                      : order.status === 'Packed'
                        ? '🚚 Dispatch Rider'
                        : order.status === 'Dispatched'
                          ? '✅ Mark Delivered'
                          : null;

                  return (
                    <tr key={order.id}>
                      <td data-label="Order / eTIMS">
                        <div><span className="tag-pill">{order.id}</span></div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 3 }}>
                          {order.dateIso} · {order.etimsRef || 'eTIMS pending'}
                        </div>
                      </td>
                      <td data-label="Farmer">
                        <strong>{order.farmerName}</strong>
                        <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>📞 {order.farmerPhone}</div>
                      </td>
                      <td data-label="Items">
                        <div style={{ fontWeight: 700 }}>
                          {order.items.map(it => `${it.qty}× ${it.productName}`).join(' + ')}
                        </div>
                        {order.consultationNote && (
                          <div style={{ fontSize: '0.72rem', color: '#fbbf24', marginTop: 3 }}>
                            💬 Note: &ldquo;{order.consultationNote}&rdquo;
                          </div>
                        )}
                      </td>
                      <td data-label="Fulfilment">
                        <span style={{ fontWeight: 700, color: order.fulfilment === 'delivery' ? '#22d3ee' : '#34d399' }}>
                          {order.fulfilment === 'delivery' ? '🚚 Farm Delivery' : '🏪 Shop Pickup'}
                        </span>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          📍 {order.farmerCounty} · {order.deliveryAddress}
                        </div>
                      </td>
                      <td data-label="Payment">
                        <div><strong>{order.paymentMethod}</strong></div>
                        {order.mpesaCode && <div className="mono" style={{ fontSize: '0.68rem', color: 'var(--green)' }}>Ref: {order.mpesaCode}</div>}
                      </td>
                      <td data-label="Total">
                        <strong style={{ color: 'var(--brand-light)' }}>{formatKsh(order.total)}</strong>
                      </td>
                      <td data-label="Status">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <span
                            className="etims-badge"
                            style={{
                              background: order.status === 'Delivered' ? 'rgba(52, 211, 153, 0.16)' : 'rgba(251, 191, 36, 0.16)',
                              color: order.status === 'Delivered' ? '#34d399' : '#fbbf24',
                            }}
                          >
                            {order.status}
                          </span>
                          {nextStatus && nextLabel && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => onAdvanceOrder(order.id, nextStatus)}
                            >
                              {nextLabel}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon="🛒"
            title="No online farmer orders yet"
            subtitle="When farmers order your published products on the Farmer Dashboard Marketplace, their orders appear here in real time."
          />
        )}
      </div>

      {editProduct && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setEditId(null); }}>
          <div className="modal wide" role="dialog" aria-modal="true" aria-label={`Edit shop record for ${editProduct.name}`}>
            <button className="modal-close" type="button" onClick={() => setEditId(null)} aria-label="Close">✕</button>
            <h2>🏪 Edit Shop Item &amp; Marketplace Authority · {editProduct.name}</h2>
            <p>Update shop inventory records, pricing negotiability, and control whether this item is authorized on the Farmer Marketplace.</p>
            {editDetectBanner && (
              <div
                style={{
                  marginBottom: 12,
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: 'rgba(52, 211, 153, 0.15)',
                  border: '1px solid rgba(52, 211, 153, 0.4)',
                  color: '#6ee7b7',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                }}
              >
                {editDetectBanner}
              </div>
            )}
            <form onSubmit={saveEditor} noValidate>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Product Photo</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {editImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={editImage} alt={editProduct.name} style={{ width: 52, height: 52, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--border)' }} />
                    ) : (
                      <div style={{ width: 52, height: 52, borderRadius: 10, background: 'var(--surface-2)', display: 'grid', placeItems: 'center', fontSize: '1.6rem', border: '1px solid var(--border)' }}>
                        {editProduct.emoji}
                      </div>
                    )}
                    <input ref={photoInputRef} type="file" accept="image/*" onChange={handleEditPhoto} style={{ display: 'none' }} />
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => photoInputRef.current?.click()}>
                      📷 {editImage ? 'Change Photo' : 'Upload Photo'}
                    </button>
                    {editImage && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditImage('')}>
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="edit-pack">Pack Size / Packaging</label>
                  <input id="edit-pack" className="form-input" type="text" value={editPackSize} onChange={e => setEditPackSize(e.target.value)} placeholder="e.g. 50kg Bag, 100ml Vial" />
                </div>
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label" htmlFor="edit-buy-price">Unit Cost Price (Ksh)</label>
                  <input id="edit-buy-price" className="form-input" type="number" min={1} value={editBuyPrice} onChange={e => setEditBuyPrice(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="edit-price">Retail / Selling Price (Ksh)</label>
                  <input id="edit-price" className="form-input" type="number" min={1} value={editPrice} onChange={e => setEditPrice(e.target.value)} />
                </div>
              </div>

              {/* Price Negotiability & Marketplace Authority */}
              <div style={{ marginBottom: 14, padding: 12, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-2)' }}>
                <div className="form-grid" style={{ marginBottom: 10 }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Price Negotiability</label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => setEditNegotiable(false)}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 8,
                          border: !editNegotiable ? '1.5px solid #34d399' : '1px solid var(--border)',
                          background: !editNegotiable ? 'rgba(52, 211, 153, 0.14)' : 'var(--surface)',
                          color: !editNegotiable ? '#34d399' : 'var(--text-muted)',
                          fontSize: '0.75rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        🔒 Fixed Price
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditNegotiable(true)}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 8,
                          border: editNegotiable ? '1.5px solid #fbbf24' : '1px solid var(--border)',
                          background: editNegotiable ? 'rgba(251, 191, 36, 0.15)' : 'var(--surface)',
                          color: editNegotiable ? '#fbbf24' : 'var(--text-muted)',
                          fontSize: '0.75rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        🤝 Negotiable
                      </button>
                    </div>
                  </div>
                  {editNegotiable ? (
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" htmlFor="edit-min-neg">Minimum Acceptable Price (Ksh)</label>
                      <input
                        id="edit-min-neg"
                        className="form-input"
                        type="number"
                        min={1}
                        value={editMinNegPrice}
                        onChange={e => setEditMinNegPrice(e.target.value)}
                        placeholder={`e.g. ${Math.max(Number(editBuyPrice) || 1, Math.round((Number(editPrice) || 100) * 0.9))}`}
                      />
                    </div>
                  ) : (
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" htmlFor="edit-min-stock">Min Stock Alert Threshold</label>
                      <input id="edit-min-stock" className="form-input" type="number" min={0} value={editMinStock} onChange={e => setEditMinStock(e.target.value)} />
                    </div>
                  )}
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Marketplace Visibility Authority</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => setEditPublishedOnline(false)}
                      style={{
                        padding: '9px 12px',
                        borderRadius: 8,
                        textAlign: 'left',
                        border: !editPublishedOnline ? '2px solid #60a5fa' : '1px solid var(--border)',
                        background: !editPublishedOnline ? 'rgba(96, 165, 250, 0.14)' : 'var(--surface)',
                        color: !editPublishedOnline ? '#93c5fd' : 'var(--text-muted)',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      🏪 Keep in Shop Records Only {!editPublishedOnline && '✓'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditPublishedOnline(true)}
                      style={{
                        padding: '9px 12px',
                        borderRadius: 8,
                        textAlign: 'left',
                        border: editPublishedOnline ? '2px solid #34d399' : '1px solid var(--border)',
                        background: editPublishedOnline ? 'rgba(52, 211, 153, 0.14)' : 'var(--surface)',
                        color: editPublishedOnline ? '#34d399' : 'var(--text-muted)',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      🌐 Authorize on Farmer Marketplace {editPublishedOnline && '✓'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label" htmlFor="edit-species">Target Livestock</label>
                  <select id="edit-species" className="form-select" value={editSpecies} onChange={e => setEditSpecies(e.target.value)}>
                    <option value="All livestock">All livestock</option>
                    <option value="Cattle">Cattle (Dairy &amp; Beef)</option>
                    <option value="Goats & Sheep">Goats &amp; Sheep</option>
                    <option value="Poultry">Poultry</option>
                    <option value="Pigs">Pigs</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="edit-dosage">Dosage / Usage Instructions</label>
                  <input id="edit-dosage" className="form-input" type="text" value={editDosage} onChange={e => setEditDosage(e.target.value)} placeholder="e.g. 1ml per 10kg body weight" />
                </div>
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label" htmlFor="edit-withdraw">Withdrawal Period</label>
                  <input id="edit-withdraw" className="form-input" type="text" value={editWithdraw} onChange={e => setEditWithdraw(e.target.value)} placeholder="e.g. Milk: 72 hrs · Meat: 14 days" />
                </div>
                <div className="form-group">
                  <label className="form-label">Bulk Discount (Min Qty / % Off)</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <input className="form-input" type="number" min={2} value={editBulkMin} onChange={e => setEditBulkMin(e.target.value)} placeholder="Min qty" />
                    <input className="form-input" type="number" min={0} max={40} value={editBulkPct} onChange={e => setEditBulkPct(e.target.value)} placeholder="% Off" />
                  </div>
                </div>
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Farm Delivery Fee (Ksh)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input type="checkbox" checked={editDelivery} onChange={e => setEditDelivery(e.target.checked)} style={{ width: 16, height: 16, accentColor: '#34d399' }} />
                    <input className="form-input" type="number" min={0} step={10} value={editDeliveryFee} onChange={e => setEditDeliveryFee(e.target.value)} disabled={!editDelivery} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="edit-desc">Shop &amp; Marketplace Notes</label>
                  <input id="edit-desc" className="form-input" type="text" value={editDesc} onChange={e => setEditDesc(e.target.value)} placeholder="Active ingredients, storage, or benefits…" />
                </div>
              </div>

              <div className="dialog-actions">
                <button className="btn btn-outline" type="button" onClick={() => setEditId(null)}>Cancel</button>
                <button className="btn btn-primary" type="submit">
                  {editPublishedOnline ? 'Save & Authorize on Marketplace' : 'Save to Shop Records Only'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {productToRemove && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setConfirmRemoveId(null); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-label={`Remove ${productToRemove.name}`}>
            <button className="modal-close" type="button" onClick={() => setConfirmRemoveId(null)} aria-label="Close">✕</button>
            <h2>🗑️ Remove Product?</h2>
            <p style={{ marginTop: 8 }}>
              Are you sure you want to permanently remove <strong>{productToRemove.name}</strong> ({productToRemove.stock} in stock)?
            </p>
            <div
              style={{
                marginTop: 12,
                padding: '10px 12px',
                borderRadius: 8,
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#fca5a5',
                fontSize: '0.78rem',
                lineHeight: 1.45,
              }}
            >
              {productToRemove.publishedOnline
                ? 'This product will be deleted from your Agro-Vet shop inventory AND immediately removed from the live Farmer Marketplace.'
                : 'This product will be permanently deleted from your Agro-Vet shop inventory records.'}
            </div>
            <div className="dialog-actions" style={{ marginTop: 18 }}>
              <button className="btn btn-outline" type="button" onClick={() => setConfirmRemoveId(null)}>
                Cancel
              </button>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  const targetId = productToRemove.id;
                  if (editId === targetId) setEditId(null);
                  setConfirmRemoveId(null);
                  onRemoveProduct(targetId);
                }}
                style={{
                  background: '#dc2626',
                  borderColor: '#ef4444',
                  color: '#ffffff',
                  fontWeight: 700,
                }}
              >
                🗑️ Yes, Remove Product
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function StockPage({
  products,
  supplierErpState,
  onTogglePublish,
  onToggleNegotiable,
  onToggleProductPurchaseTerm,
  onSwitchInvoiceTerm,
  onPaySupplierInvoice,
  onOpenCreditStock,
  onRemoveProduct,
  ...base
}: PageBase & {
  products: Product[];
  supplierErpState: SupplierErpState;
  onTogglePublish: (id: string) => void;
  onToggleNegotiable: (id: string) => void;
  onToggleProductPurchaseTerm: (product: Product) => void;
  onSwitchInvoiceTerm: (invoiceId: string) => void;
  onPaySupplierInvoice: (invoiceId: string) => void;
  onOpenCreditStock: () => void;
  onRemoveProduct: (id: string) => void;
}) {
  const [purchaseTermFilter, setPurchaseTermFilter] = useState<'ALL' | PaymentClassification>('ALL');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const productToRemove = useMemo(() => products.find(p => p.id === confirmRemoveId) ?? null, [products, confirmRemoveId]);
  const totalValue = products.reduce((a, p) => a + p.buyPrice * p.stock, 0);
  const totalRetail = products.reduce((a, p) => a + p.sellPrice * p.stock, 0);
  const lowStock = products.filter(p => p.stock <= p.minStock);

  const wholesalePurchaseStats = useMemo(() => {
    const totalPurchased = supplierErpState.invoices.reduce((a, i) => a + i.totalAmount, 0);
    const creditOwed = supplierErpState.invoices.reduce((a, i) => a + computeInvoiceBalance(i), 0);
    const cashAndDepositsPaid = Math.max(0, totalPurchased - creditOwed);
    const creditInvoicesCount = supplierErpState.invoices.filter(i => computeInvoiceBalance(i) > 0).length;
    return { totalPurchased, creditOwed, cashAndDepositsPaid, creditInvoicesCount };
  }, [supplierErpState]);

  const filteredSupplierInvoices = useMemo(() => {
    return supplierErpState.invoices.filter(
      inv => purchaseTermFilter === 'ALL' || inv.paymentClassification === purchaseTermFilter,
    );
  }, [supplierErpState.invoices, purchaseTermFilter]);

  return (
    <>
      <PageHeader
        name={base.name}
        greeting={base.greeting}
        subtitle="Shop Stock Records & Supplier Purchases · Track whether stock was bought on Cash, Supplied on Credit, or Split Payment"
      />
      <div className="stat-grid">
        <StatCard label="Stock Value (Cost)" icon="📦" value={formatKsh(totalValue)} sub={`${products.length} product${products.length === 1 ? '' : 's'} in shop`} />
        <StatCard label="Retail Value" icon="💰" iconClass="green" value={formatKsh(totalRetail)} sub={`Potential profit: ${formatKsh(totalRetail - totalValue)}`} tone="success" />
        <StatCard
          label="Supplier Credit Owed"
          icon="🚚"
          iconClass="red"
          value={formatKsh(wholesalePurchaseStats.creditOwed)}
          sub={`${wholesalePurchaseStats.creditInvoicesCount} open supplier credit invoice${wholesalePurchaseStats.creditInvoicesCount === 1 ? '' : 's'}`}
          tone={wholesalePurchaseStats.creditOwed > 0 ? 'danger' : 'success'}
        />
        <StatCard label="Need Restock" icon="⚠️" iconClass="red" value={lowStock.length} sub="Below minimum" tone="danger" />
      </div>

      <div className="panel">
        <div className="panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div className="panel-title">⚠️ Restock Priority List</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-outline btn-sm" type="button" onClick={onOpenCreditStock}>
              📝 + Record Stock Supplied on Credit
            </button>
            <button className="btn btn-primary btn-sm" type="button" onClick={() => base.openModal('add-stock')}>
              + Buy / Add Stock (Cash or Credit)
            </button>
          </div>
        </div>
        {lowStock.length > 0 ? lowStock.map(p => {
          const status = stockStatus(p);
          return (
            <div className="product-row" key={p.id}>
              <div className="pr-icon">{p.emoji}</div>
              <div className="pr-body">
                <div className="pr-name">{p.name}</div>
                <div className="pr-meta">
                  <span>Supplier: <strong>{p.supplier}</strong></span>
                  <span>· Min: {p.minStock}</span><span>· Current: {p.stock}</span>
                  <span>· Suggested order: <strong style={{ color: 'var(--brand-light)' }}>{Math.max(1, p.minStock * 2 - p.stock)} units</strong></span>
                </div>
              </div>
              <div className="pr-right"><span className={`pr-stock stock-${status}`}>{p.stock === 0 ? 'OUT OF STOCK' : 'LOW'}</span></div>
            </div>
          );
        }) : <EmptyState icon="✅" title="No restock alerts" subtitle="All products in your catalog are above their minimum stock threshold." />}
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div className="panel-title">📦 All Shop Inventory Records · Supplier &amp; How Stock Was Bought</div>
            <div className="panel-sub">
              Every shop item shows its <strong>Supplier</strong> and <strong>How Stock Was Bought</strong> (Cash Paid vs. Supplied on Credit / Debt). Click the Purchase Terms button on any item to switch between Cash and Supplier Credit.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-outline btn-sm" type="button" onClick={onOpenCreditStock}>
              📝 + Stock Supplied on Credit
            </button>
            <button className="btn btn-primary btn-sm" type="button" onClick={() => base.go('suppliers')}>
              🚚 Open Full Supplier ERP &amp; GRN →
            </button>
          </div>
        </div>
        {products.length > 0 ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Supplier</th>
                  <th>How Stock Was Bought (Cash / Credit)</th>
                  <th>Stock</th>
                  <th>Cost</th>
                  <th>Sell</th>
                  <th>Pricing Terms</th>
                  <th>Visibility Authority</th>
                  <th>Value</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {products.map(p => {
                  const s = p.stock === 0 ? 'out' : p.stock <= p.minStock ? 'low' : 'ok';
                  const isOnline = Boolean(p.publishedOnline);
                  const isNeg = Boolean(p.negotiable);
                  const wholesale = getProductWholesaleSummary(p, supplierErpState);
                  return (
                    <tr key={p.id}>
                      <td data-label="Product">
                        <strong>{p.emoji} {p.name}</strong>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{p.category}</div>
                      </td>
                      <td data-label="Supplier">
                        <strong>{p.supplier}</strong>
                        {wholesale.invoiceNo !== '—' && (
                          <div className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            Inv: {wholesale.invoiceNo}
                          </div>
                        )}
                      </td>
                      <td data-label="Bought Terms">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
                          <span
                            style={{
                              fontSize: '0.68rem',
                              padding: '2px 8px',
                              borderRadius: 999,
                              fontWeight: 800,
                              background:
                                wholesale.classification === 'Credit'
                                  ? 'rgba(239, 68, 68, 0.16)'
                                  : wholesale.classification === 'Split'
                                    ? 'rgba(251, 191, 36, 0.16)'
                                    : 'rgba(52, 211, 153, 0.16)',
                              color:
                                wholesale.classification === 'Credit'
                                  ? '#f87171'
                                  : wholesale.classification === 'Split'
                                    ? '#fbbf24'
                                    : '#34d399',
                            }}
                          >
                            {wholesale.classification === 'Credit'
                              ? `📝 Supplied on Credit (${wholesale.balanceOwed > 0 ? `Owes ${formatKsh(wholesale.balanceOwed)}` : 'Settled'})`
                              : wholesale.classification === 'Split'
                                ? `⚖️ Split Purchase (${wholesale.balanceOwed > 0 ? `Owes ${formatKsh(wholesale.balanceOwed)}` : 'Settled'})`
                                : '💵 Bought on Cash (Paid)'}
                          </span>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ fontSize: '0.64rem', padding: '2px 7px' }}
                            onClick={() => onToggleProductPurchaseTerm(p)}
                          >
                            {wholesale.classification === 'Credit' ? '🔄 Mark Paid in Cash' : '🔄 Mark Supplied on Credit'}
                          </button>
                        </div>
                      </td>
                      <td data-label="Stock"><strong style={{ color: s === 'ok' ? 'var(--green)' : s === 'low' ? 'var(--gold)' : '#ef4444' }}>{p.stock}</strong> <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>(min {p.minStock})</span></td>
                      <td data-label="Cost" className="mono">{formatKsh(p.buyPrice)}</td>
                      <td data-label="Sell" className="mono">{formatKsh(p.sellPrice)}</td>
                      <td data-label="Pricing Terms">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => onToggleNegotiable(p.id)}
                          style={{
                            fontSize: '0.68rem',
                            padding: '3px 8px',
                            borderColor: isNeg ? 'rgba(251, 191, 36, 0.45)' : undefined,
                            color: isNeg ? '#fbbf24' : undefined,
                          }}
                        >
                          {isNeg ? '🤝 Negotiable' : '🔒 Fixed Price'}
                        </button>
                      </td>
                      <td data-label="Visibility">
                        <button
                          type="button"
                          className={`btn btn-sm ${isOnline ? 'btn-green' : 'btn-outline'}`}
                          onClick={() => onTogglePublish(p.id)}
                          style={{ fontSize: '0.68rem', padding: '3px 8px' }}
                        >
                          {isOnline ? '🌐 Marketplace Live' : '🏪 Shop Record Only'}
                        </button>
                      </td>
                      <td data-label="Value" className="mono">{formatKsh(p.buyPrice * p.stock)}</td>
                      <td data-label="Action">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => setConfirmRemoveId(p.id)}
                          title={
                            isOnline
                              ? 'Remove product from shop and Farmer Marketplace'
                              : 'Remove product from shop records'
                          }
                          style={{
                            fontSize: '0.68rem',
                            padding: '3px 8px',
                            borderColor: 'rgba(239, 68, 68, 0.5)',
                            color: '#f87171',
                          }}
                        >
                          🗑️ Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="📦" title="No stock records yet" subtitle="Use '+ Buy / Add Stock (Cash or Credit)' to log your first supplier delivery." />
        )}
      </div>

      {productToRemove && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setConfirmRemoveId(null); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-label={`Remove ${productToRemove.name}`}>
            <button className="modal-close" type="button" onClick={() => setConfirmRemoveId(null)} aria-label="Close">✕</button>
            <h2>🗑️ Remove Product?</h2>
            <p style={{ marginTop: 8 }}>
              Permanently remove <strong>{productToRemove.name}</strong> ({productToRemove.stock} in stock)?
            </p>
            <div
              style={{
                marginTop: 12,
                padding: '10px 12px',
                borderRadius: 8,
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#fca5a5',
                fontSize: '0.78rem',
                lineHeight: 1.45,
              }}
            >
              {productToRemove.publishedOnline
                ? 'This deletes the item from your shop stock AND removes it from the live Farmer Marketplace.'
                : 'This permanently deletes the item from your shop stock records.'}
            </div>
            <div className="dialog-actions" style={{ marginTop: 18 }}>
              <button className="btn btn-outline" type="button" onClick={() => setConfirmRemoveId(null)}>Cancel</button>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  const targetId = productToRemove.id;
                  setConfirmRemoveId(null);
                  onRemoveProduct(targetId);
                }}
                style={{
                  background: '#dc2626',
                  borderColor: '#ef4444',
                  color: '#ffffff',
                  fontWeight: 700,
                }}
              >
                🗑️ Yes, Remove Product
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Supplier Deliveries & Stock Purchase Ledger */}
      <div className="panel" style={{ marginTop: 16 }}>
        <div className="panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div className="panel-title">🚚 Supplier Deliveries &amp; Stock Purchase Ledger (How Stock Was Bought)</div>
            <div className="panel-sub">
              Verified records from suppliers showing every delivery (GRN), whether items were <strong>Supplied on Credit (Debt)</strong>, <strong>Bought on Cash</strong>, or <strong>Split Payment</strong>, amount paid, and remaining credit owed.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {(['ALL', 'Credit', 'Split', 'Cash'] as const).map(f => (
              <button
                key={f}
                type="button"
                className={`btn btn-sm ${purchaseTermFilter === f ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setPurchaseTermFilter(f)}
              >
                {f === 'ALL'
                  ? `All Deliveries (${supplierErpState.invoices.length})`
                  : f === 'Credit'
                    ? '📝 Supplied on Credit'
                    : f === 'Split'
                      ? '⚖️ Split Payment'
                      : '💵 Bought on Cash'}
              </button>
            ))}
          </div>
        </div>

        {filteredSupplierInvoices.length > 0 ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>GRN &amp; Invoice #</th>
                  <th>Date &amp; Due</th>
                  <th>Supplier</th>
                  <th>Items Supplied</th>
                  <th>How Stock Was Bought</th>
                  <th>Purchase Cost</th>
                  <th>Paid / Adjusted</th>
                  <th>Credit Balance Owed</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredSupplierInvoices.map(inv => {
                  const aging = computeInvoiceAging(inv, todayLocal());
                  const paidOrAdj = inv.depositPaidOnEntry + inv.installmentsPaid + inv.debitCreditAdjustments;
                  const itemsSummary = describeSupplierInvoiceItems(inv, supplierErpState.grns);
                  return (
                    <tr key={inv.id}>
                      <td data-label="GRN / Invoice">
                        <div><span className="tag-pill">{inv.grnId}</span></div>
                        <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 3 }}>
                          {inv.supplierInvoiceNo}
                        </div>
                      </td>
                      <td data-label="Date & Due">
                        <div>{inv.invoiceDate}</div>
                        <div style={{ fontSize: '0.68rem', color: aging.daysOverdue > 0 ? '#ef4444' : 'var(--text-muted)', fontWeight: aging.daysOverdue > 0 ? 800 : 500 }}>
                          Due: {inv.dueDate} ({aging.status})
                        </div>
                      </td>
                      <td data-label="Supplier"><strong>{inv.supplierName}</strong></td>
                      <td data-label="Items" style={{ maxWidth: 260 }}>{itemsSummary}</td>
                      <td data-label="Bought Terms">
                        <span
                          style={{
                            fontSize: '0.68rem',
                            padding: '3px 8px',
                            borderRadius: 999,
                            fontWeight: 800,
                            background:
                              inv.paymentClassification === 'Credit'
                                ? 'rgba(239, 68, 68, 0.16)'
                                : inv.paymentClassification === 'Split'
                                  ? 'rgba(251, 191, 36, 0.16)'
                                  : 'rgba(52, 211, 153, 0.16)',
                            color:
                              inv.paymentClassification === 'Credit'
                                ? '#f87171'
                                : inv.paymentClassification === 'Split'
                                  ? '#fbbf24'
                                  : '#34d399',
                          }}
                        >
                          {inv.paymentClassification === 'Credit'
                            ? '📝 Supplied on Credit (Debt)'
                            : inv.paymentClassification === 'Split'
                              ? '⚖️ Split (Deposit + Credit)'
                              : '💵 Paid Cash on Delivery'}
                        </span>
                      </td>
                      <td data-label="Cost" className="mono"><strong>{formatKsh(inv.totalAmount)}</strong></td>
                      <td data-label="Paid / Adj" className="mono" style={{ color: 'var(--green)' }}>{formatKsh(paidOrAdj)}</td>
                      <td data-label="Balance Owed" className="mono">
                        {aging.balance > 0 ? (
                          <strong style={{ color: '#ef4444' }}>{formatKsh(aging.balance)}</strong>
                        ) : (
                          <span style={{ color: 'var(--green)', fontWeight: 800 }}>✓ Clear (Ksh 0)</span>
                        )}
                      </td>
                      <td data-label="Action">
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          {aging.balance > 0 && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => onPaySupplierInvoice(inv.id)}
                            >
                              💳 Pay Supplier
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => onSwitchInvoiceTerm(inv.id)}
                            title="Switch between Cash Paid and Supplied on Credit"
                          >
                            {inv.paymentClassification === 'Credit' ? '💵 Mark Cash' : '📝 Mark Credit'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon="🚚"
            title="No supplier deliveries in this filter"
            subtitle="Click '+ Buy / Add Stock (Cash or Credit)' to record a delivery from a supplier."
          />
        )}
      </div>
    </>
  );
}

function DebtsPage({
  debts,
  collectedPayments,
  supplierErpState,
  onCollect,
  onOpenCreditStock,
  onSwitchInvoiceTerm,
  onPaySupplierInvoice,
  ...base
}: PageBase & {
  debts: Debt[];
  collectedPayments: CollectedPayment[];
  supplierErpState: SupplierErpState;
  onCollect: (d: Debt) => void;
  onOpenCreditStock: () => void;
  onSwitchInvoiceTerm: (invoiceId: string) => void;
  onPaySupplierInvoice: (invoiceId: string) => void;
}) {
  const [age, setAge] = useState('');
  const [q, setQ] = useState('');
  const [supplierTermFilter, setSupplierTermFilter] = useState<'ALL' | PaymentClassification>('ALL');
  const [supplierQ, setSupplierQ] = useState('');

  const total = debts.reduce((a, d) => a + d.amount, 0);
  const overdue = debts.filter(d => daysSince(d.since) > base.debtOverdueDays);
  const avgAge = debts.length ? Math.round(debts.reduce((a, d) => a + daysSince(d.since), 0) / debts.length) : 0;

  const currentMonth = todayLocal().slice(0, 7);
  const monthCollected = collectedPayments.filter(p => p.date.startsWith(currentMonth));
  const collectedTotal = monthCollected.reduce((a, p) => a + p.amount, 0);

  const supplierPayableSummary = useMemo(() => {
    const todayIso = todayLocal();
    return supplierErpState.suppliers.reduce(
      (acc, s) => {
        const l = computeSupplierLedgerSummary(
          s,
          supplierErpState.invoices,
          supplierErpState.notes,
          supplierErpState.payments,
          todayIso,
        );
        acc.netPayable += l.runningBalance;
        acc.overduePayable += l.overdueBalance;
        acc.totalPurchases += l.totalPurchases;
        acc.cashPurchases += l.cashOnDeliveryTotal + l.splitDepositsTotal;
        return acc;
      },
      { netPayable: 0, overduePayable: 0, totalPurchases: 0, cashPurchases: 0 },
    );
  }, [supplierErpState]);

  const supplierRows = useMemo(() => {
    return supplierErpState.invoices.filter(inv => {
      const matchTerm = supplierTermFilter === 'ALL' || inv.paymentClassification === supplierTermFilter;
      const itemsText = describeSupplierInvoiceItems(inv, supplierErpState.grns);
      const text = `${inv.supplierName} ${inv.supplierInvoiceNo} ${inv.grnId} ${itemsText}`.toLowerCase();
      return matchTerm && (!supplierQ || text.includes(supplierQ.toLowerCase()));
    });
  }, [supplierErpState.grns, supplierErpState.invoices, supplierTermFilter, supplierQ]);

  const rows = debts.filter(d => {
    const dAge = daysSince(d.since);
    const text = `${d.name} ${d.phone} ${d.item}`.toLowerCase();
    const mAge = !age || (age === 'recent' && dAge <= 7) || (age === 'overdue' && dAge > base.debtOverdueDays);
    return mAge && (!q || text.includes(q.toLowerCase()));
  });
  return (
    <>
      <PageHeader
        name={base.name}
        greeting={base.greeting}
        subtitle="Supplier Credit & Stock Purchases (AP) · Farmer Customer Debts (AR)"
      />

      <div className="stat-grid">
        <StatCard
          label="Supplier Credit Owed (AP)"
          icon="🚚"
          iconClass="red"
          value={formatKsh(supplierPayableSummary.netPayable)}
          sub={`Owed to ${supplierErpState.suppliers.length} supplier${supplierErpState.suppliers.length === 1 ? '' : 's'}`}
          tone={supplierPayableSummary.netPayable > 0 ? 'danger' : 'success'}
        />
        <StatCard
          label="Stock Bought (Cash vs Credit)"
          icon="📦"
          iconClass="blue"
          value={formatKsh(supplierPayableSummary.totalPurchases)}
          sub={`Cash/Deposit: ${formatKsh(supplierPayableSummary.cashPurchases)}`}
        />
        <StatCard
          label="Farmer Debts Owed to Us (AR)"
          icon="💸"
          iconClass="red"
          value={formatKsh(total)}
          sub={`${debts.length} farmer${debts.length === 1 ? '' : 's'} (${overdue.length} overdue)`}
          tone={total > 0 ? 'warn' : 'success'}
        />
        <StatCard
          label="Collected from Farmers"
          icon="✅"
          iconClass="green"
          value={formatKsh(collectedTotal)}
          sub={`${monthCollected.length} payment${monthCollected.length === 1 ? '' : 's'} this month · Avg age ${avgAge}d`}
          tone="success"
        />
      </div>

      {/* SECTION 1: SUPPLIER CREDIT & STOCK PURCHASE LEDGER */}
      <div className="panel" style={{ marginBottom: 18, border: '1px solid rgba(52, 211, 153, 0.35)' }}>
        <div className="panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div className="panel-title">🚚 Supplier Records · Items Supplied on Credit &amp; How Stock Was Bought</div>
            <div className="panel-sub">
              Every supplier delivery shows what items were supplied, whether they were <strong>Supplied on Credit (Supplier Debt)</strong>, <strong>Bought on Cash</strong>, or <strong>Split Payment</strong>, and lets you settle or update purchase terms.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-sm" type="button" onClick={onOpenCreditStock}>
              📝 + Record Stock Supplied on Credit
            </button>
            <button className="btn btn-outline btn-sm" type="button" onClick={() => base.openModal('add-stock')}>
              💵 + Record Cash Stock Purchase
            </button>
            <button className="btn btn-green btn-sm" type="button" onClick={() => base.go('suppliers')}>
              🚚 Full Supplier ERP, GRN &amp; Statements →
            </button>
          </div>
        </div>

        <div className="filter-bar" style={{ marginBottom: 12 }}>
          <select
            value={supplierTermFilter}
            onChange={e => setSupplierTermFilter(e.target.value as 'ALL' | PaymentClassification)}
            aria-label="Filter by how stock was bought"
          >
            <option value="ALL">All Supplier Stock Purchases ({supplierErpState.invoices.length})</option>
            <option value="Credit">📝 Supplied on Credit / Supplier Debt</option>
            <option value="Split">⚖️ Split Payment (Deposit + Credit)</option>
            <option value="Cash">💵 Bought on Cash (Paid on Delivery)</option>
          </select>
          <input
            type="text"
            value={supplierQ}
            onChange={e => setSupplierQ(e.target.value)}
            placeholder="Search supplier, invoice #, or items supplied…"
          />
          <span className="filter-count">{supplierRows.length} supplier record{supplierRows.length === 1 ? '' : 's'}</span>
        </div>

        {supplierRows.length > 0 ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>GRN / Supplier Invoice</th>
                  <th>Date &amp; Due Date</th>
                  <th>Supplier</th>
                  <th>Items Supplied</th>
                  <th>How Stock Was Bought</th>
                  <th>Total Cost</th>
                  <th>Paid / Notes</th>
                  <th>Credit Balance Owed</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {supplierRows.map(inv => {
                  const aging = computeInvoiceAging(inv, todayLocal());
                  const paidOrAdj = inv.depositPaidOnEntry + inv.installmentsPaid + inv.debitCreditAdjustments;
                  const itemsSummary = describeSupplierInvoiceItems(inv, supplierErpState.grns);
                  return (
                    <tr key={inv.id}>
                      <td data-label="GRN / Invoice">
                        <div><span className="tag-pill">{inv.grnId}</span></div>
                        <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 3 }}>
                          {inv.supplierInvoiceNo}
                        </div>
                      </td>
                      <td data-label="Date & Due">
                        <div>{inv.invoiceDate}</div>
                        <div style={{ fontSize: '0.68rem', color: aging.daysOverdue > 0 ? '#ef4444' : 'var(--text-muted)', fontWeight: aging.daysOverdue > 0 ? 800 : 500 }}>
                          Due: {inv.dueDate} ({aging.status})
                        </div>
                      </td>
                      <td data-label="Supplier"><strong>{inv.supplierName}</strong></td>
                      <td data-label="Items" style={{ maxWidth: 260 }}>{itemsSummary}</td>
                      <td data-label="Bought Terms">
                        <span
                          style={{
                            fontSize: '0.68rem',
                            padding: '3px 8px',
                            borderRadius: 999,
                            fontWeight: 800,
                            background:
                              inv.paymentClassification === 'Credit'
                                ? 'rgba(239, 68, 68, 0.16)'
                                : inv.paymentClassification === 'Split'
                                  ? 'rgba(251, 191, 36, 0.16)'
                                  : 'rgba(52, 211, 153, 0.16)',
                            color:
                              inv.paymentClassification === 'Credit'
                                ? '#f87171'
                                : inv.paymentClassification === 'Split'
                                  ? '#fbbf24'
                                  : '#34d399',
                          }}
                        >
                          {inv.paymentClassification === 'Credit'
                            ? '📝 Supplied on Credit (Debt)'
                            : inv.paymentClassification === 'Split'
                              ? '⚖️ Split (Deposit + Credit)'
                              : '💵 Bought on Cash'}
                        </span>
                      </td>
                      <td data-label="Total Cost" className="mono"><strong>{formatKsh(inv.totalAmount)}</strong></td>
                      <td data-label="Paid / Notes" className="mono" style={{ color: 'var(--green)' }}>{formatKsh(paidOrAdj)}</td>
                      <td data-label="Balance Owed" className="mono">
                        {aging.balance > 0 ? (
                          <strong style={{ color: '#ef4444' }}>{formatKsh(aging.balance)}</strong>
                        ) : (
                          <span style={{ color: 'var(--green)', fontWeight: 800 }}>✓ Paid</span>
                        )}
                      </td>
                      <td data-label="Actions">
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          {aging.balance > 0 && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => onPaySupplierInvoice(inv.id)}
                            >
                              💳 Pay Supplier
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => onSwitchInvoiceTerm(inv.id)}
                          >
                            {inv.paymentClassification === 'Credit' ? '💵 Switch to Cash' : '📝 Switch to Credit'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon="🚚"
            title="No supplier records matching filter"
            subtitle="Click '+ Record Stock Supplied on Credit' above to record items supplied by a supplier."
          />
        )}
      </div>

      {/* SECTION 2: FARMER CUSTOMER DEBTS (ACCOUNTS RECEIVABLE) */}
      <div className="panel-head" style={{ marginBottom: 8 }}>
        <div className="panel-title">👨‍🌾 Farmer Customer Debts (Items Sold to Farmers on Credit)</div>
      </div>
      <div className="filter-bar">
        <select value={age} onChange={e => setAge(e.target.value)} aria-label="Filter by age">
          <option value="">All ages</option><option value="recent">Recent (≤7 days)</option><option value="overdue">Overdue (&gt;14 days)</option>
        </select>
        <input type="text" value={q} onChange={e => setQ(e.target.value)} placeholder="Search farmer by name or phone…" />
        <button className="btn btn-primary btn-sm" type="button" onClick={() => base.openModal('record-debt')}>+ Record Farmer Debt</button>
        <span className="filter-count">{rows.length} farmer debt{rows.length === 1 ? '' : 's'}</span>
      </div>
      <div className="panel">
        {rows.length > 0 ? (
          rows.map((d, idx) => <DebtRow key={`${d.customerId}-${d.since}-${idx}`} d={d} onCollect={onCollect} overdueDays={base.debtOverdueDays} />)
        ) : (
          <EmptyState icon="💸" title="No outstanding farmer debts" subtitle="Record a credit sale or farmer debt to track farmer balances here." />
        )}
      </div>
    </>
  );
}

function EtimsPage({ sales, onSubmit, onSyncAll, ...base }: PageBase & {
  sales: Sale[]; onSubmit: (id: string) => void; onSyncAll: () => void;
}) {
  const pending = sales.filter(s => s.etims === 'pending');
  const synced = sales.length - pending.length;
  return (
    <>
      <PageHeader name={base.name} greeting={base.greeting} subtitle="KRA eTIMS compliance · Tax invoice management" />
      <div className="stat-grid">
        <StatCard label="Total Invoices" icon="🧾" value={sales.length} sub="All recorded" />
        <StatCard label="Synced to KRA" icon="✅" iconClass="green" value={synced} sub="Transmitted" tone="success" />
        <StatCard label="Pending Submission" icon="⏳" iconClass="red" value={pending.length} sub="Action needed" tone="danger" />
        <StatCard label="Total Value" icon="💰" iconClass="blue" value={formatKsh(sales.reduce((a, s) => a + s.total, 0))} sub="Gross invoiced" />
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head"><div className="panel-title">🏢 KRA eTIMS Account</div></div>
        <div role="status" className="panel-sub">KRA eTIMS is not connected. Invoices stay pending and no transmission is attempted.</div>
        <div className="info-grid">
          <div className="info-tile"><div className="info-tile-label">KRA PIN</div><div className="info-tile-value mono" style={{ color: 'var(--brand-light)' }}>{base.shopProfile.kraPin || 'Not set'}</div></div>
          <div className="info-tile"><div className="info-tile-label">Business Name</div><div className="info-tile-value">{base.shopProfile.name}</div></div>
          <div className="info-tile"><div className="info-tile-label">Status</div><span className="etims-badge etims-pending">Not connected</span></div>
          <div className="info-tile"><div className="info-tile-label">Synced Ratio</div><div className="info-tile-value">{sales.length > 0 ? `${Math.round((synced / sales.length) * 100)}% (${synced}/${sales.length})` : 'No invoices yet'}</div></div>
        </div>
        <div className="panel-footer">
          <button className="btn btn-primary btn-sm" type="button" onClick={onSyncAll} disabled title="KRA eTIMS integration is not configured">🔄 Sync Pending ({pending.length})</button>
          <button className="btn btn-outline btn-sm" type="button" onClick={() => base.openModal('new-invoice')}>📝 Create Manual Invoice</button>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><div className="panel-title">🧾 Recent Invoices & eTIMS Status</div></div>
        {sales.length > 0 ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Receipt #</th><th>Date</th><th>Customer</th><th>Total</th><th>eTIMS</th><th></th></tr></thead>
              <tbody>
                {sales.map(s => (
                  <tr key={s.id}>
                    <td data-label="Receipt #"><span className="tag-pill">{s.id}</span></td>
                    <td data-label="Date">{s.date}</td>
                    <td data-label="Customer"><strong>{s.customer}</strong></td>
                    <td data-label="Total"><strong>{formatKsh(s.total)}</strong></td>
                    <td data-label="eTIMS"><EtimsBadge status={s.etims} /></td>
                    <td data-label="Action">{s.etims === 'pending' ? (
                      <button className="btn btn-sm btn-primary" type="button" onClick={() => onSubmit(s.id)} disabled title="KRA eTIMS integration is not configured">Submit →</button>
                    ) : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="🧾" title="No eTIMS invoices yet" subtitle="Issue an invoice from Quick Actions or POS to track KRA compliance." />
        )}
      </div>
    </>
  );
}

function ExpensesPage({ expenses, onAddExpense, ...base }: PageBase & {
  expenses: Expense[]; onAddExpense: (exp: Expense) => void;
}) {
  const [openModal, setOpenModal] = useState(false);
  const [newExpense, setNewExpense] = useState<Expense>({ date: todayLocal(), category: 'Rent', desc: '', amount: 0, method: 'Cash' });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (!newExpense.date) errors.date = 'Select the expense date.';
    if (newExpense.category.trim().length < 2) errors.category = 'Enter the category.';
    if (newExpense.desc.trim().length < 2) errors.desc = 'Enter a description.';
    if (newExpense.amount <= 0) errors.amount = 'Enter a valid amount.';
    if (!newExpense.method) errors.method = 'Select a payment method.';
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;
    onAddExpense({ ...newExpense, id: Date.now() });
    setNewExpense({ date: todayLocal(), category: 'Rent', desc: '', amount: 0, method: 'Cash' });
    setFormErrors({});
    setOpenModal(false);
    base.toast('Expense added successfully', '✅');
  };

  const handleCancel = () => {
    setNewExpense({ date: todayLocal(), category: 'Rent', desc: '', amount: 0, method: 'Cash' });
    setFormErrors({});
    setOpenModal(false);
  };

  const totalExpenses = expenses.reduce((a, e) => a + e.amount, 0);
  const sumByCategory = (cat: string) =>
    expenses.filter(e => e.category.trim().toLowerCase() === cat.toLowerCase()).reduce((a, e) => a + e.amount, 0);
  const rentTotal = sumByCategory('Rent');
  const transportTotal = sumByCategory('Transport');
  const utilitiesTotal = sumByCategory('Utilities');

  return (
    <>
      <PageHeader name={base.name} greeting={base.greeting} subtitle="Track shop expenses · Rent, transport, utilities" />
      <div className="stat-grid">
        <StatCard label="Total Logged" icon="📉" iconClass="red" value={formatKsh(totalExpenses)} sub={`${expenses.length} recorded expense${expenses.length === 1 ? '' : 's'}`} tone="danger" />
        <StatCard label="Rent" icon="🏠" value={formatKsh(rentTotal)} sub="Logged rent expenses" />
        <StatCard label="Transport" icon="🚗" iconClass="blue" value={formatKsh(transportTotal)} sub="Stock deliveries" />
        <StatCard label="Utilities" icon="💡" iconClass="purple" value={formatKsh(utilitiesTotal)} sub="Electricity, water & bills" />
      </div>
      <div className="panel">
        <div className="panel-head">
          <div className="panel-title">📋 Expense Records</div>
          <button className="panel-action btn btn-primary" type="button" onClick={() => setOpenModal(true)}>+ Add Expense</button>
        </div>
        {expenses.length > 0 ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Method</th><th>Amount</th></tr></thead>
              <tbody>
                {expenses.map((e, i) => (
                  <tr key={e.id ?? i}>
                    <td data-label="Date">{e.date}</td>
                    <td data-label="Category"><span className="tag-pill">{e.category}</span></td>
                    <td data-label="Description">{e.desc}</td>
                    <td data-label="Method">{e.method}</td>
                    <td data-label="Amount"><strong style={{ color: '#ef4444' }}>-{formatKsh(e.amount)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="📉" title="No expenses logged yet" subtitle="Click '+ Add Expense' to record rent, transport, utilities, or salaries." />
        )}
      </div>

      {openModal && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) handleCancel(); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Add Expense">
            <button className="modal-close" type="button" onClick={handleCancel} aria-label="Close dialog">✕</button>
            <h2>📉 Add Expense</h2>
            <p>Log a business expenditure to track your real operating costs.</p>
            <form onSubmit={handleAddExpense} noValidate>
              <div className="form-group">
                <label className="form-label" htmlFor="expense-cat">Category</label>
                <select
                  id="expense-cat"
                  className="form-select"
                  value={newExpense.category}
                  onChange={ev => setNewExpense({ ...newExpense, category: ev.target.value })}
                  autoFocus
                >
                  <option value="Rent">🏠 Rent</option>
                  <option value="Transport">🚗 Transport</option>
                  <option value="Utilities">💡 Utilities</option>
                  <option value="Salaries">👥 Salaries</option>
                  <option value="Supplies">📦 Shop Supplies</option>
                  <option value="Other">📋 Other</option>
                </select>
                {formErrors.category && <div className="form-error" role="alert">{formErrors.category}</div>}
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="expense-desc">Description</label>
                <input
                  id="expense-desc"
                  className="form-input"
                  type="text"
                  placeholder="e.g. Electricity bill for current month"
                  value={newExpense.desc}
                  onChange={ev => setNewExpense({ ...newExpense, desc: ev.target.value })}
                />
                {formErrors.desc && <div className="form-error" role="alert">{formErrors.desc}</div>}
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label" htmlFor="expense-amount">Amount (Ksh)</label>
                  <input
                    id="expense-amount"
                    className="form-input"
                    type="number"
                    min={1}
                    step="0.01"
                    placeholder="0.00"
                    value={newExpense.amount || ''}
                    onChange={ev => setNewExpense({ ...newExpense, amount: Number(ev.target.value) })}
                  />
                  {formErrors.amount && <div className="form-error" role="alert">{formErrors.amount}</div>}
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="expense-date">Date</label>
                  <input
                    id="expense-date"
                    className="form-input"
                    type="date"
                    value={newExpense.date}
                    onChange={ev => setNewExpense({ ...newExpense, date: ev.target.value })}
                  />
                  {formErrors.date && <div className="form-error" role="alert">{formErrors.date}</div>}
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="expense-method">Payment Method</label>
                <select
                  id="expense-method"
                  className="form-select"
                  value={newExpense.method}
                  onChange={ev => setNewExpense({ ...newExpense, method: ev.target.value })}
                >
                  <option value="Cash">💵 Cash</option>
                  <option value="M-Pesa">📱 M-Pesa</option>
                  <option value="Bank">🏦 Bank</option>
                </select>
                {formErrors.method && <div className="form-error" role="alert">{formErrors.method}</div>}
              </div>
              <div className="dialog-actions">
                <button className="btn btn-outline" type="button" onClick={handleCancel}>Cancel</button>
                <button className="btn btn-primary" type="submit">Save Expense</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

const PBI_CAT_COLORS: Record<Product['category'], string> = {
  Feed: '#34d399',
  Drugs: '#22d3ee',
  Supplements: '#fbbf24',
  Equipment: '#a855f7',
};

function classifyProductStrategy(p: Product, avgVelocity: number, avgMarginPct: number) {
  const marginPct = p.sellPrice > 0 ? ((p.sellPrice - p.buyPrice) / p.sellPrice) * 100 : 0;
  const highVel = p.unitsSold30d >= avgVelocity && p.unitsSold30d > 0;
  const highMar = marginPct >= avgMarginPct;
  if (highVel && highMar) return { key: 'star', label: '⭐ Star Performer', color: '#34d399', action: 'Protect stock & prioritize restock' };
  if (highVel && !highMar) return { key: 'cow', label: '🐄 Volume Driver', color: '#22d3ee', action: 'Optimize supplier bulk cost' };
  if (!highVel && highMar) return { key: 'gem', label: '💎 High-Margin Gem', color: '#fbbf24', action: 'Bundle or promote to boost volume' };
  return { key: 'trap', label: '🐌 Capital Trap', color: '#f87171', action: 'Discount 10% to unlock cash' };
}

function IntelligencePage({
  products, sales, expenses, onDiscountProduct, onUpdatePrice, onRestockProduct, openPOS, ...base
}: PageBase & {
  products: Product[];
  sales: Sale[];
  expenses: Expense[];
  onDiscountProduct: (id: string) => void;
  onUpdatePrice: (id: string, newSellPrice: number) => void;
  onRestockProduct: (id: string) => void;
  openPOS: () => void;
}) {
  const [catSlicer, setCatSlicer] = useState<'ALL' | Product['category']>('ALL');
  const [healthSlicer, setHealthSlicer] = useState<'ALL' | 'LOW' | 'OK'>('ALL');
  const [viewMode, setViewMode] = useState<'combo' | 'quadrant' | 'waterfall'>('combo');
  const [metricLens, setMetricLens] = useState<'sales' | 'inventory'>('sales');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [simPriceDelta, setSimPriceDelta] = useState<number>(0);
  const [simOrderQty, setSimOrderQty] = useState<number>(0);

  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const matchCat = catSlicer === 'ALL' || p.category === catSlicer;
      const isLow = p.stock <= p.minStock;
      const matchHealth = healthSlicer === 'ALL' || (healthSlicer === 'LOW' ? isLow : !isLow);
      return matchCat && matchHealth;
    });
  }, [products, catSlicer, healthSlicer]);

  const topSelling = [...products].sort((a, b) => b.unitsSold30d - a.unitsSold30d).slice(0, 5);
  const slowMoving = [...products].sort((a, b) => a.unitsSold30d - b.unitsSold30d).slice(0, 3);
  const bestMargin = products.length > 0 ? [...products].sort((a, b) => (b.sellPrice - b.buyPrice) - (a.sellPrice - a.buyPrice))[0] : null;
  const lowStock = products.filter(p => p.stock <= p.minStock);

  const avgVelocity = useMemo(
    () => (products.length > 0 ? products.reduce((a, p) => a + p.unitsSold30d, 0) / products.length : 10),
    [products],
  );
  const avgMarginPct = useMemo(() => {
    if (products.length === 0) return 25;
    const sum = products.reduce((a, p) => a + (p.sellPrice > 0 ? ((p.sellPrice - p.buyPrice) / p.sellPrice) * 100 : 0), 0);
    return sum / products.length;
  }, [products]);

  const activeProduct = useMemo(() => {
    if (filteredProducts.length === 0) return null;
    return filteredProducts.find(p => p.id === selectedId) ?? lowStock.find(p => filteredProducts.some(fp => fp.id === p.id)) ?? filteredProducts[0];
  }, [filteredProducts, lowStock, selectedId]);

  const selectProduct = (p: Product) => {
    setSelectedId(p.id);
    setSimPriceDelta(0);
    setSimOrderQty(Math.max(1, p.minStock * 2 - p.stock));
  };

  const total30dProfit = useMemo(
    () => products.reduce((a, p) => a + p.unitsSold30d * (p.sellPrice - p.buyPrice), 0),
    [products],
  );

  // Prepare sorted series for the Power BI Combo Pareto & Margin chart (always starts from zero value)
  const comboSeries = useMemo(() => {
    if (filteredProducts.length === 0) {
      const zeroCats: Product['category'][] = catSlicer === 'ALL'
        ? ['Feed', 'Drugs', 'Supplements', 'Equipment']
        : [catSlicer];
      return zeroCats.map(cat => ({
        id: `ZERO-${cat}`,
        name: cat,
        category: cat,
        stock: 0,
        product: null as Product | null,
        primaryVal: 0,
        secondaryVal: 0,
        marginPct: 0,
        cumulativePct: 0,
      }));
    }

    const list = [...filteredProducts].map(p => {
      const primaryVal = metricLens === 'sales' ? p.unitsSold30d * p.sellPrice : p.stock * p.sellPrice;
      const secondaryVal = metricLens === 'sales' ? p.unitsSold30d * (p.sellPrice - p.buyPrice) : p.stock * p.buyPrice;
      const marginPct = p.sellPrice > 0 ? Math.round(((p.sellPrice - p.buyPrice) / p.sellPrice) * 100) : 0;
      return {
        id: p.id,
        name: p.name,
        category: p.category,
        stock: p.stock,
        product: p as Product | null,
        primaryVal,
        secondaryVal,
        marginPct,
      };
    }).sort((a, b) => b.primaryVal - a.primaryVal);

    const grandTotal = list.reduce((a, x) => a + Math.max(0, x.primaryVal), 0);
    return list.map((item, idx) => {
      const running = list.slice(0, idx + 1).reduce((a, x) => a + Math.max(0, x.primaryVal), 0);
      const cumulativePct = grandTotal > 0 ? Math.round((running / grandTotal) * 100) : item.marginPct;
      return { ...item, cumulativePct };
    });
  }, [filteredProducts, metricLens, catSlicer]);

  // Category breakdown for Donut / Decomposition view
  const categoryBreakdown = useMemo(() => {
    const cats: Product['category'][] = ['Feed', 'Drugs', 'Supplements', 'Equipment'];
    const rows = cats.map(cat => {
      const items = products.filter(p => p.category === cat);
      const stockCost = items.reduce((a, p) => a + p.stock * p.buyPrice, 0);
      const retailVal = items.reduce((a, p) => a + p.stock * p.sellPrice, 0);
      const salesRev = items.reduce((a, p) => a + p.unitsSold30d * p.sellPrice, 0);
      const profit30d = items.reduce((a, p) => a + p.unitsSold30d * (p.sellPrice - p.buyPrice), 0);
      return { cat, count: items.length, stockCost, retailVal, salesRev, profit30d, color: PBI_CAT_COLORS[cat] };
    });
    const totalValue = rows.reduce((a, r) => a + (r.salesRev > 0 ? r.salesRev : r.retailVal), 0);
    return rows.map(r => {
      const basis = r.salesRev > 0 ? r.salesRev : r.retailVal;
      const share = totalValue > 0 ? Math.round((basis / totalValue) * 100) : 0;
      return { ...r, basis, share };
    });
  }, [products]);

  // Financial Waterfall figures from real state
  const waterfallStats = useMemo(() => {
    const revenue = sales.reduce((a, s) => a + s.total, 0);
    const cogs = sales.reduce((a, s) => a + (s.cost ?? 0), 0);
    const grossProfit = revenue - cogs;
    const opex = expenses.reduce((a, e) => a + e.amount, 0);
    const netProfit = grossProfit - opex;
    const stockPotential = products.reduce((a, p) => a + p.stock * (p.sellPrice - p.buyPrice), 0);
    return { revenue, cogs, grossProfit, opex, netProfit, stockPotential };
  }, [sales, expenses, products]);

  // SVG dimensions for Combo & Quadrant charts
  const W = 680;
  const H = 310;
  const pad = { top: 28, right: 56, bottom: 54, left: 66 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const baseline = pad.top + plotH;

  const rawMaxPrimary = comboSeries.reduce((m, c) => Math.max(m, c.primaryVal, c.secondaryVal), 0);
  const maxPrimary = niceCeil(rawMaxPrimary, 4);
  const yVal = (v: number) => pad.top + plotH - (Math.max(0, v) / maxPrimary) * plotH;
  const yPct = (pct: number) => pad.top + plotH - (Math.min(100, Math.max(0, pct)) / 100) * plotH;

  const simSellPrice = activeProduct ? Math.max(1, Math.round(activeProduct.sellPrice * (1 + simPriceDelta / 100))) : 0;
  const simUnitMargin = activeProduct ? simSellPrice - activeProduct.buyPrice : 0;
  const simMarginPct = simSellPrice > 0 ? Math.round((simUnitMargin / simSellPrice) * 100) : 0;
  const effectiveOrderQty = activeProduct ? (simOrderQty > 0 ? simOrderQty : Math.max(1, activeProduct.minStock * 2 - activeProduct.stock)) : simOrderQty;

  return (
    <>
      <PageHeader name={base.name} greeting={base.greeting} subtitle="Stock intelligence · Power BI Business Analytics & Action Workbench" />
      <div className="stat-grid">
        <StatCard label="Top Product" icon="🔥" iconClass="green" value={topSelling.length > 0 ? `${topSelling[0].unitsSold30d} sold` : '0 sold'} sub={topSelling.length > 0 ? topSelling[0].name : 'No products yet'} tone="success" />
        <StatCard label="Slow Moving" icon="🐌" iconClass="red" value={slowMoving.length > 0 ? `${slowMoving[0].unitsSold30d} sold` : '0 sold'} sub={slowMoving.length > 0 ? slowMoving[0].name : 'No products yet'} tone="danger" />
        <StatCard label="Best Margin" icon="💰" value={bestMargin ? formatKsh(bestMargin.sellPrice - bestMargin.buyPrice) : 'Ksh 0'} sub={bestMargin ? bestMargin.name : 'No products yet'} />
        <StatCard
          label="Stock Health"
          icon="🧠"
          iconClass="purple"
          value={lowStock.length > 0 ? `${lowStock.length} Low` : products.length > 0 ? 'Optimal' : '0 SKU'}
          sub={lowStock.length > 0 ? lowStock.slice(0, 2).map(p => p.name).join(' + ') : products.length > 0 ? 'All above min stock' : 'Starting from 0 baseline'}
          tone={lowStock.length > 0 ? 'warn' : 'success'}
        />
      </div>

      {/* ==================== POWER BI INTERACTIVE ANALYTICS WORKBENCH ==================== */}
      <section className="pbi-shell" aria-label="Power BI Stock and Business Intelligence Workbench">
        <div className="pbi-topbar">
          <div>
            <div className="pbi-brand">
              <span className="pbi-badge">⚡ Power BI Studio</span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                {filteredProducts.length} of {products.length} SKU{products.length === 1 ? '' : 's'} active · Zero-origin live graph
              </span>
            </div>
            <div className="pbi-title" style={{ marginTop: 6 }}>Interactive Business &amp; Inventory Intelligence</div>
            <div className="pbi-sub">Click any bar, point, bubble, or category to drill into a product, simulate pricing, and initialize restock or sales actions.</div>
          </div>

          <div className="pbi-views" role="tablist" aria-label="Power BI visualization mode">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'combo'}
              className={`pbi-view-btn${viewMode === 'combo' ? ' active' : ''}`}
              onClick={() => setViewMode('combo')}
            >
              📊 Pareto &amp; Margin Combo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'quadrant'}
              className={`pbi-view-btn${viewMode === 'quadrant' ? ' active' : ''}`}
              onClick={() => setViewMode('quadrant')}
            >
              🫧 Velocity × Margin Matrix
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'waterfall'}
              className={`pbi-view-btn${viewMode === 'waterfall' ? ' active' : ''}`}
              onClick={() => setViewMode('waterfall')}
            >
              🍩 Category &amp; Profit Flow
            </button>
          </div>
        </div>

        {/* Power BI Slicer Bar */}
        <div className="pbi-slicers">
          <div className="pbi-slicer-group" role="group" aria-label="Category slicer">
            <span className="pbi-slicer-label">Category Slicer:</span>
            {(['ALL', 'Feed', 'Drugs', 'Supplements', 'Equipment'] as const).map(cat => {
              const count = cat === 'ALL' ? products.length : products.filter(p => p.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  className={`pbi-slicer-pill${catSlicer === cat ? ' active' : ''}`}
                  onClick={() => setCatSlicer(cat)}
                >
                  {cat === 'ALL' ? 'All SKU' : cat}
                  <span className="pbi-slicer-count">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="pbi-slicer-group" role="group" aria-label="Stock health slicer">
            <span className="pbi-slicer-label">Stock Filter:</span>
            <button type="button" className={`pbi-slicer-pill${healthSlicer === 'ALL' ? ' active' : ''}`} onClick={() => setHealthSlicer('ALL')}>
              All ({products.length})
            </button>
            <button type="button" className={`pbi-slicer-pill${healthSlicer === 'LOW' ? ' active' : ''}`} onClick={() => setHealthSlicer('LOW')}>
              ⚠️ Needs Restock ({lowStock.length})
            </button>
            <button type="button" className={`pbi-slicer-pill${healthSlicer === 'OK' ? ' active' : ''}`} onClick={() => setHealthSlicer('OK')}>
              ✅ Healthy ({products.length - lowStock.length})
            </button>
          </div>

          {viewMode === 'combo' && (
            <div className="pbi-slicer-group" role="group" aria-label="Measure lens">
              <span className="pbi-slicer-label">Measure:</span>
              <button type="button" className={`pbi-slicer-pill${metricLens === 'sales' ? ' active' : ''}`} onClick={() => setMetricLens('sales')}>
                30d Revenue &amp; Profit
              </button>
              <button type="button" className={`pbi-slicer-pill${metricLens === 'inventory' ? ' active' : ''}`} onClick={() => setMetricLens('inventory')}>
                Stock Retail &amp; Cost
              </button>
            </div>
          )}
        </div>

        <div className="pbi-grid">
          {/* LEFT: Interactive Power BI Chart Canvas (Always rendered, starting from 0 value) */}
          <div className="pbi-canvas">
            {viewMode === 'combo' && (
              <>
                <div className="pbi-canvas-head">
                  <div className="pbi-canvas-title">
                    <span>📊</span>
                    <span>
                      {metricLens === 'sales'
                        ? '30-Day Revenue & Profit Columns vs. Unit Margin % Curve (From 0 Baseline)'
                        : 'Inventory Retail Value & Cost Columns vs. Unit Margin % Curve (From 0 Baseline)'}
                    </span>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {products.length === 0 ? 'Starting at 0 — click any slot or + New SKU to populate' : 'Click any column to inspect & act'}
                  </span>
                </div>

                <div className="chart-multi-scroll">
                  <div className="chart-multi-inner" style={{ minWidth: 540 }}>
                    <svg viewBox={`0 0 ${W} ${H}`} className="chart-multi-svg" role="img" aria-label="Power BI clustered column and margin line combo chart starting from zero">
                      {/* Shared Gridlines & Left/Right Zero-Based Axis Ticks */}
                      {[0, 1, 2, 3, 4].map(i => {
                        const y = pad.top + plotH - (i / 4) * plotH;
                        const kshTick = rawMaxPrimary === 0 ? i : (maxPrimary / 4) * i;
                        return (
                          <g key={i}>
                            <line
                              x1={pad.left}
                              y1={y}
                              x2={pad.left + plotW}
                              y2={y}
                              stroke={i === 0 ? 'var(--border-soft)' : 'var(--border)'}
                              strokeWidth={i === 0 ? 1.5 : 1}
                              strokeDasharray={i === 0 ? undefined : '3 5'}
                            />
                            <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize={11} fontWeight={700} fill="#fbbf24">
                              {i === 0 ? '0' : compactKsh(kshTick)}
                            </text>
                            <text x={pad.left + plotW + 8} y={y + 4} textAnchor="start" fontSize={11} fontWeight={700} fill="#22d3ee">
                              {i * 25}%
                            </text>
                          </g>
                        );
                      })}

                      {/* Left & Right Vertical Axis Lines */}
                      <line x1={pad.left} y1={pad.top} x2={pad.left} y2={baseline} stroke="#fbbf24" strokeOpacity={0.5} strokeWidth={1.5} />
                      <line x1={pad.left + plotW} y1={pad.top} x2={pad.left + plotW} y2={baseline} stroke="#22d3ee" strokeOpacity={0.5} strokeWidth={1.5} />

                      {(() => {
                        const n = comboSeries.length;
                        const slotW = plotW / Math.max(1, n);
                        const barW = Math.min(28, Math.max(10, slotW * 0.34));

                        // Smooth curves starting from (0, 0) origin at (pad.left, baseline)
                        const originPt = { x: pad.left, y: baseline };
                        const primaryPts = comboSeries.map((c, idx) => ({
                          x: pad.left + slotW * idx + slotW / 2,
                          y: yVal(c.primaryVal),
                        }));
                        const marginPts = comboSeries.map((c, idx) => ({
                          x: pad.left + slotW * idx + slotW / 2,
                          y: yPct(c.marginPct),
                        }));
                        const primaryCurve = smoothPath([originPt, ...primaryPts]);
                        const marginCurve = smoothPath([originPt, ...marginPts]);

                        return (
                          <>
                            {/* Zero Origin Marker (0, 0) */}
                            <circle cx={pad.left} cy={baseline} r={4} fill="#fbbf24" stroke="var(--bg)" strokeWidth={1.5} />

                            {comboSeries.map((c, idx) => {
                              const cx = pad.left + slotW * idx + slotW / 2;
                              const isSel = activeProduct !== null && c.product !== null && activeProduct.id === c.product.id;
                              const h1 = Math.max(0, baseline - yVal(c.primaryVal));
                              const h2 = Math.max(0, baseline - yVal(c.secondaryVal));
                              const shortName = c.name.length > 13 ? `${c.name.slice(0, 12)}…` : c.name;
                              return (
                                <g
                                  key={c.id}
                                  className="pbi-bar-node"
                                  onClick={() => {
                                    if (c.product) selectProduct(c.product);
                                    else base.openModal('add-product');
                                  }}
                                  tabIndex={0}
                                  role="button"
                                  aria-label={`${c.name}: ${formatKsh(c.primaryVal)}, margin ${c.marginPct}%`}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      if (c.product) selectProduct(c.product);
                                      else base.openModal('add-product');
                                    }
                                  }}
                                >
                                  {isSel && (
                                    <rect
                                      x={pad.left + slotW * idx + 3}
                                      y={pad.top}
                                      width={slotW - 6}
                                      height={plotH}
                                      rx={6}
                                      fill="rgba(251, 191, 36, 0.08)"
                                      stroke="rgba(251, 191, 36, 0.35)"
                                    />
                                  )}
                                  {h1 > 0 && (
                                    <rect
                                      x={cx - barW - 1}
                                      y={baseline - h1}
                                      width={barW}
                                      height={h1}
                                      rx={4}
                                      fill={PBI_CAT_COLORS[c.category]}
                                      opacity={isSel ? 1 : 0.82}
                                    />
                                  )}
                                  {h2 > 0 && (
                                    <rect
                                      x={cx + 1}
                                      y={baseline - h2}
                                      width={barW}
                                      height={h2}
                                      rx={4}
                                      fill="#fbbf24"
                                      opacity={isSel ? 1 : 0.78}
                                    />
                                  )}
                                  <text
                                    x={cx}
                                    y={baseline + 18}
                                    textAnchor="middle"
                                    fontSize={10.5}
                                    fontWeight={isSel ? 900 : 700}
                                    fill={isSel ? 'var(--brand-light)' : 'var(--text-mid)'}
                                  >
                                    {shortName}
                                  </text>
                                  <text
                                    x={cx}
                                    y={baseline + 32}
                                    textAnchor="middle"
                                    fontSize={9.5}
                                    fill="var(--text-muted)"
                                  >
                                    {c.stock} in stock
                                  </text>
                                </g>
                              );
                            })}

                            {/* Smooth Revenue/Retail Value Curve from 0 */}
                            <path d={primaryCurve} fill="none" stroke="#fbbf24" strokeWidth={2.4} strokeLinecap="round" />
                            {/* Smooth Unit Margin % Curve from 0% */}
                            <path d={marginCurve} fill="none" stroke="#22d3ee" strokeWidth={2.8} strokeLinecap="round" strokeDasharray="6 4" />

                            {marginPts.map((pt, idx) => (
                              <g key={comboSeries[idx].id}>
                                <circle cx={primaryPts[idx].x} cy={primaryPts[idx].y} r={4.5} fill="#fbbf24" stroke="var(--bg)" strokeWidth={1.8} />
                                <circle cx={pt.x} cy={pt.y} r={5} fill="#22d3ee" stroke="var(--bg)" strokeWidth={2} />
                                <text x={pt.x} y={pt.y - 8} textAnchor="middle" fontSize={10} fontWeight={800} fill="#22d3ee">
                                  {comboSeries[idx].primaryVal === 0 && comboSeries[idx].marginPct === 0
                                    ? '0 (0%)'
                                    : `${comboSeries[idx].marginPct}%`}
                                </text>
                              </g>
                            ))}
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                </div>

                <div className="chart-lines-legend" style={{ marginTop: 10 }}>
                  <span className="legend-item">
                    <span className="legend-dot" style={{ background: '#34d399' }} />
                    {metricLens === 'sales' ? '30d Revenue (from 0 Ksh)' : 'Retail Stock Value (from 0 Ksh)'}
                  </span>
                  <span className="legend-item">
                    <span className="legend-dot" style={{ background: '#fbbf24' }} />
                    {metricLens === 'sales' ? '30d Gross Profit (from 0 Ksh)' : 'Inventory Cost Value (from 0 Ksh)'}
                  </span>
                  <span className="legend-item">
                    <span className="legend-line dashed" style={{ color: '#22d3ee' }} />
                    Unit Margin % (0% – 100% Right Axis)
                  </span>
                </div>
              </>
            )}

            {viewMode === 'quadrant' && (
              <>
                <div className="pbi-canvas-head">
                  <div className="pbi-canvas-title">
                    <span>🫧</span>
                    <span>Strategic Quadrant Matrix — Velocity (from 0 units) vs. Margin (from 0%)</span>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Origin starts at (0 units, 0%)</span>
                </div>

                <div className="chart-multi-scroll">
                  <div className="chart-multi-inner" style={{ minWidth: 540 }}>
                    <svg viewBox={`0 0 ${W} ${H}`} className="chart-multi-svg" role="img" aria-label="Strategic quadrant bubble matrix starting from zero">
                      {(() => {
                        const rawMaxVel = filteredProducts.reduce((m, p) => Math.max(m, p.unitsSold30d), 0);
                        const maxVel = rawMaxVel > 0 ? niceCeil(Math.max(rawMaxVel, Math.ceil(avgVelocity * 1.6)), 4) : 4;
                        const maxMar = 100;
                        const xVel = (v: number) => pad.left + (Math.min(maxVel, Math.max(0, v)) / maxVel) * plotW;
                        const yMar = (m: number) => pad.top + plotH - (Math.min(maxMar, Math.max(0, m)) / maxMar) * plotH;
                        const midX = xVel(rawMaxVel > 0 ? avgVelocity : maxVel / 2);
                        const midY = yMar(products.length > 0 ? avgMarginPct : 50);

                        return (
                          <>
                            {/* Quadrant background shading */}
                            <rect x={midX} y={pad.top} width={pad.left + plotW - midX} height={midY - pad.top} fill="rgba(52, 211, 153, 0.06)" />
                            <rect x={pad.left} y={pad.top} width={midX - pad.left} height={midY - pad.top} fill="rgba(251, 191, 36, 0.05)" />
                            <rect x={midX} y={midY} width={pad.left + plotW - midX} height={baseline - midY} fill="rgba(34, 211, 238, 0.05)" />
                            <rect x={pad.left} y={midY} width={midX - pad.left} height={baseline - midY} fill="rgba(239, 68, 68, 0.05)" />

                            {/* Zero-based X and Y Ticks & Gridlines */}
                            {[0, 1, 2, 3, 4].map(i => {
                              const y = pad.top + plotH - (i / 4) * plotH;
                              const x = pad.left + (i / 4) * plotW;
                              return (
                                <g key={i}>
                                  <line x1={pad.left} y1={y} x2={pad.left + plotW} y2={y} stroke="var(--border)" strokeDasharray={i === 0 ? undefined : '3 5'} />
                                  <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize={10.5} fontWeight={700} fill="#22d3ee">
                                    {i * 25}%
                                  </text>
                                  <text x={x} y={baseline + 18} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#fbbf24">
                                    {Math.round((maxVel / 4) * i)}
                                  </text>
                                </g>
                              );
                            })}

                            {/* Axes & Quadrant Divider Lines */}
                            <line x1={pad.left} y1={baseline} x2={pad.left + plotW} y2={baseline} stroke="var(--border-soft)" strokeWidth={1.5} />
                            <line x1={pad.left} y1={pad.top} x2={pad.left} y2={baseline} stroke="var(--border-soft)" strokeWidth={1.5} />
                            <line x1={midX} y1={pad.top} x2={midX} y2={baseline} stroke="#fbbf24" strokeDasharray="4 4" strokeOpacity={0.6} />
                            <line x1={pad.left} y1={midY} x2={pad.left + plotW} y2={midY} stroke="#22d3ee" strokeDasharray="4 4" strokeOpacity={0.6} />

                            {/* Quadrant Watermark Labels */}
                            <text x={pad.left + plotW - 10} y={pad.top + 18} textAnchor="end" fontSize={10} fontWeight={900} fill="#34d399">⭐ STARS (HIGH VELOCITY · HIGH MARGIN)</text>
                            <text x={pad.left + 10} y={pad.top + 18} textAnchor="start" fontSize={10} fontWeight={900} fill="#fbbf24">💎 GEMS (LOW VELOCITY · HIGH MARGIN)</text>
                            <text x={pad.left + plotW - 10} y={baseline - 10} textAnchor="end" fontSize={10} fontWeight={900} fill="#22d3ee">🐄 VOLUME DRIVERS</text>
                            <text x={pad.left + 10} y={baseline - 10} textAnchor="start" fontSize={10} fontWeight={900} fill="#f87171">🐌 CAPITAL TRAPS</text>

                            {/* Axis Titles */}
                            <text x={pad.left + plotW / 2} y={H - 8} textAnchor="middle" fontSize={11} fontWeight={800} fill="var(--text-muted)">
                              30-DAY SALES VELOCITY (UNITS SOLD, STARTING FROM 0) →
                            </text>
                            <text transform={`translate(16 ${pad.top + plotH / 2}) rotate(-90)`} textAnchor="middle" fontSize={11} fontWeight={800} fill="var(--text-muted)">
                              PROFIT MARGIN (0% – 100%) →
                            </text>

                            {/* Zero Origin Node when no products yet */}
                            {filteredProducts.length === 0 && (
                              <g
                                className="pbi-bar-node"
                                onClick={() => base.openModal('add-product')}
                                role="button"
                                tabIndex={0}
                                aria-label="Origin (0 units, 0% margin) — click to add first product"
                              >
                                <circle cx={pad.left} cy={baseline} r={10} fill="#fbbf24" fillOpacity={0.85} stroke="#ffffff" strokeWidth={2.5} />
                                <text x={pad.left + 16} y={baseline - 12} textAnchor="start" fontSize={10.5} fontWeight={900} fill="#fbbf24">
                                  Origin (0 units, 0%) · Click to + Add SKU
                                </text>
                              </g>
                            )}

                            {/* Product Bubbles */}
                            {filteredProducts.map(p => {
                              const marginPct = p.sellPrice > 0 ? ((p.sellPrice - p.buyPrice) / p.sellPrice) * 100 : 0;
                              const cx = xVel(p.unitsSold30d);
                              const cy = yMar(marginPct);
                              const capVal = Math.max(p.stock * p.sellPrice, p.unitsSold30d * p.sellPrice, 1000);
                              const r = Math.min(26, Math.max(9, Math.sqrt(capVal / 450)));
                              const isSel = activeProduct?.id === p.id;
                              return (
                                <g
                                  key={p.id}
                                  className="pbi-bar-node"
                                  onClick={() => selectProduct(p)}
                                  role="button"
                                  tabIndex={0}
                                  aria-label={`${p.name}: ${p.unitsSold30d} units sold, ${Math.round(marginPct)}% margin`}
                                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') selectProduct(p); }}
                                >
                                  <circle
                                    cx={cx}
                                    cy={cy}
                                    r={r}
                                    fill={PBI_CAT_COLORS[p.category]}
                                    fillOpacity={isSel ? 0.9 : 0.6}
                                    stroke={isSel ? '#ffffff' : PBI_CAT_COLORS[p.category]}
                                    strokeWidth={isSel ? 3 : 1.5}
                                  />
                                  <text x={cx} y={cy - r - 5} textAnchor="middle" fontSize={10} fontWeight={800} fill="var(--text)">
                                    {p.name.length > 14 ? `${p.name.slice(0, 13)}…` : p.name}
                                  </text>
                                </g>
                              );
                            })}
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                </div>

                <div className="pbi-quadrant-legend">
                  <div className="pbi-quad-chip">
                    <strong style={{ color: '#34d399' }}>⭐ Stars</strong>
                    Fast-moving &amp; high margin. Never allow stockout.
                  </div>
                  <div className="pbi-quad-chip">
                    <strong style={{ color: '#22d3ee' }}>🐄 Volume Drivers</strong>
                    High demand, tighter margin. Negotiate supplier discounts.
                  </div>
                  <div className="pbi-quad-chip">
                    <strong style={{ color: '#fbbf24' }}>💎 Hidden Gems</strong>
                    High margin, lower volume. Recommend at POS.
                  </div>
                  <div className="pbi-quad-chip">
                    <strong style={{ color: '#f87171' }}>🐌 Capital Traps</strong>
                    Low velocity &amp; margin. Run a 10% clearance promo.
                  </div>
                </div>
              </>
            )}

            {viewMode === 'waterfall' && (
              <>
                <div className="pbi-canvas-head">
                  <div className="pbi-canvas-title">
                    <span>🍩</span>
                    <span>Category Value Share &amp; Real Profit Waterfall (Starting from 0)</span>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Click a category to filter</span>
                </div>

                <div className="pbi-waterfall-grid">
                  {/* Category Decomposition Bars */}
                  <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
                    <div style={{ fontSize: '0.76rem', fontWeight: 900, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 12 }}>
                      Category Decomposition (Click to Cross-Filter)
                    </div>
                    {categoryBreakdown.map(row => (
                      <div
                        key={row.cat}
                        onClick={() => setCatSlicer(catSlicer === row.cat ? 'ALL' : row.cat)}
                        style={{
                          padding: '10px',
                          borderRadius: 10,
                          marginBottom: 8,
                          cursor: 'pointer',
                          background: catSlicer === row.cat ? 'rgba(251, 191, 36, 0.12)' : 'var(--surface)',
                          border: `1px solid ${catSlicer === row.cat ? 'var(--brand-light)' : 'var(--border)'}`,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, fontSize: '0.82rem', fontWeight: 800, marginBottom: 5 }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span className="legend-dot" style={{ background: row.color }} />
                            {row.cat} ({row.count} SKU)
                          </span>
                          <span style={{ color: 'var(--brand-light)' }}>{formatKsh(row.basis)} ({row.share}%)</span>
                        </div>
                        <div style={{ height: 7, background: 'var(--surface-3)', borderRadius: 4, overflow: 'hidden' }}>
                          <div style={{ width: `${row.share}%`, height: '100%', background: row.color, borderRadius: 4 }} />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 5 }}>
                          <span>Stock Cost: {formatKsh(row.stockCost)}</span>
                          <span>30d Profit: {formatKsh(row.profit30d)}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Financial Waterfall Summary */}
                  <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 12, padding: 14, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ fontSize: '0.76rem', fontWeight: 900, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 12 }}>
                        Real Business P&amp;L Waterfall
                      </div>
                      {[
                        { label: 'Gross Sales Revenue', val: waterfallStats.revenue, color: '#34d399', prefix: '' },
                        { label: 'Cost of Goods Sold (COGS)', val: waterfallStats.cogs, color: '#f87171', prefix: '-' },
                        { label: 'Realized Gross Profit', val: waterfallStats.grossProfit, color: '#22d3ee', prefix: '=' },
                        { label: 'Logged Operating Expenses', val: waterfallStats.opex, color: '#f87171', prefix: '-' },
                        { label: 'Net Operating Profit', val: waterfallStats.netProfit, color: waterfallStats.netProfit >= 0 ? '#fbbf24' : '#ef4444', prefix: '=' },
                      ].map(step => (
                        <div key={step.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, padding: '9px 0', borderBottom: '1px solid var(--border)', fontSize: '0.82rem' }}>
                          <span style={{ color: 'var(--text-mid)', fontWeight: 700 }}>{step.label}</span>
                          <strong style={{ color: step.color, fontFamily: 'ui-monospace, monospace' }}>
                            {step.prefix} {formatKsh(step.val)}
                          </strong>
                        </div>
                      ))}
                    </div>

                    <div style={{ marginTop: 12, padding: 12, borderRadius: 10, background: 'rgba(52, 211, 153, 0.08)', border: '1px solid rgba(52, 211, 153, 0.28)' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase' }}>
                        Unrealized Profit Locked in Current Stock
                      </div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 900, color: 'var(--green)', marginTop: 2 }}>
                        + {formatKsh(waterfallStats.stockPotential)}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-mid)', marginTop: 2 }}>
                        Earned when current inventory is sold at retail price
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* RIGHT: Product Drill-Down Inspector & Action Initializer (Always active, starts at 0 when no product) */}
          <aside className="pbi-inspector" aria-label="Selected product intelligence and action initializer">
            {(() => {
              const strat = activeProduct
                ? classifyProductStrategy(activeProduct, avgVelocity, avgMarginPct)
                : { key: 'zero', label: '📊 Zero Baseline', color: '#fbbf24', action: 'Add your first product or receive stock to begin tracking live margins and velocity.' };
              const unitMargin = activeProduct ? activeProduct.sellPrice - activeProduct.buyPrice : 0;
              const marginPct = activeProduct && activeProduct.sellPrice > 0 ? Math.round((unitMargin / activeProduct.sellPrice) * 100) : 0;
              const dailyVel = activeProduct ? activeProduct.unitsSold30d / 30 : 0;
              const daysCover = activeProduct && dailyVel > 0 ? Math.round(activeProduct.stock / dailyVel) : 0;
              const profit30d = activeProduct ? activeProduct.unitsSold30d * unitMargin : 0;
              const profitShare = activeProduct && total30dProfit > 0 ? Math.round((profit30d / total30dProfit) * 100) : 0;

              return (
                <>
                  <div className="pbi-inspector-head">
                    <div className="pr-icon" style={{ width: 48, height: 48, fontSize: '1.6rem' }}>
                      {activeProduct ? activeProduct.emoji : '📦'}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.66rem', fontWeight: 900, padding: '2px 8px', borderRadius: 12, background: 'var(--surface-3)', color: strat.color }}>
                          {strat.label}
                        </span>
                        <span className={`pr-stock ${activeProduct ? `stock-${stockStatus(activeProduct)}` : 'stock-low'}`}>
                          {activeProduct ? (activeProduct.stock === 0 ? '0 units (OUT)' : `${activeProduct.stock} units`) : '0 units'}
                        </span>
                      </div>
                      <div style={{ fontWeight: 900, fontSize: '1rem', color: 'var(--text)', marginTop: 4 }}>
                        {activeProduct ? activeProduct.name : 'Catalog Baseline (0 SKU)'}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {activeProduct ? `${activeProduct.category} · Supplier: ${activeProduct.supplier}` : 'All figures initialized at 0'}
                      </div>
                    </div>
                  </div>

                  <div className="pbi-kpi-mini-grid">
                    <div className="pbi-kpi-mini">
                      <div className="pbi-kpi-mini-label">Unit Margin</div>
                      <div className="pbi-kpi-mini-val" style={{ color: unitMargin > 0 ? 'var(--green)' : 'var(--text)' }}>
                        {formatKsh(unitMargin)} ({marginPct}%)
                      </div>
                      <div className="pbi-kpi-mini-sub">
                        Cost {formatKsh(activeProduct ? activeProduct.buyPrice : 0)} · Sell {formatKsh(activeProduct ? activeProduct.sellPrice : 0)}
                      </div>
                    </div>
                    <div className="pbi-kpi-mini">
                      <div className="pbi-kpi-mini-label">Stock Coverage</div>
                      <div className="pbi-kpi-mini-val" style={{ color: activeProduct && activeProduct.stock <= activeProduct.minStock ? 'var(--gold)' : 'var(--text)' }}>
                        {activeProduct ? (activeProduct.stock === 0 ? '0 days' : dailyVel > 0 ? `~${daysCover} days` : '0 sold / Ready') : '0 days'}
                      </div>
                      <div className="pbi-kpi-mini-sub">Min alert: {activeProduct ? activeProduct.minStock : 0} units</div>
                    </div>
                    <div className="pbi-kpi-mini">
                      <div className="pbi-kpi-mini-label">Capital Locked</div>
                      <div className="pbi-kpi-mini-val">{formatKsh(activeProduct ? activeProduct.stock * activeProduct.buyPrice : 0)}</div>
                      <div className="pbi-kpi-mini-sub">Retail: {formatKsh(activeProduct ? activeProduct.stock * activeProduct.sellPrice : 0)}</div>
                    </div>
                    <div className="pbi-kpi-mini">
                      <div className="pbi-kpi-mini-label">30d Profit Impact</div>
                      <div className="pbi-kpi-mini-val" style={{ color: 'var(--brand-light)' }}>{formatKsh(profit30d)}</div>
                      <div className="pbi-kpi-mini-sub">
                        {activeProduct ? activeProduct.unitsSold30d : 0} sold ({profitShare}% of profit)
                      </div>
                    </div>
                  </div>

                  {/* Interactive What-If Price & Reorder Simulator */}
                  <div className="pbi-sim-box">
                    <div className="pbi-sim-title">
                      <span>🎛️ What-If Price &amp; Restock Simulator</span>
                      {activeProduct && simPriceDelta !== 0 && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ padding: '3px 9px', fontSize: '0.7rem' }}
                          onClick={() => {
                            onUpdatePrice(activeProduct.id, simSellPrice);
                            setSimPriceDelta(0);
                          }}
                        >
                          Apply {formatKsh(simSellPrice)}
                        </button>
                      )}
                    </div>

                    <div className="pbi-sim-row">
                      <div className="pbi-sim-head">
                        <span>Simulated Retail Price ({simPriceDelta >= 0 ? `+${simPriceDelta}%` : `${simPriceDelta}%`})</span>
                        <strong style={{ color: 'var(--brand-light)' }}>
                          {formatKsh(simSellPrice)} ({simMarginPct}% margin)
                        </strong>
                      </div>
                      <input
                        type="range"
                        className="pbi-sim-range"
                        min={-20}
                        max={30}
                        step={2}
                        value={simPriceDelta}
                        onChange={e => setSimPriceDelta(Number(e.target.value))}
                        aria-label="Simulate retail price adjustment percentage"
                      />
                    </div>

                    <div className="pbi-sim-row">
                      <div className="pbi-sim-head">
                        <span>Planned Restock Quantity ({effectiveOrderQty} units)</span>
                        <strong style={{ color: 'var(--green)' }}>
                          Order Cost: {formatKsh(effectiveOrderQty * (activeProduct ? activeProduct.buyPrice : 0))}
                        </strong>
                      </div>
                      <input
                        type="range"
                        className="pbi-sim-range"
                        min={0}
                        max={activeProduct ? Math.max(50, activeProduct.minStock * 4) : 50}
                        step={1}
                        value={effectiveOrderQty}
                        onChange={e => setSimOrderQty(Number(e.target.value))}
                        aria-label="Simulate restock order quantity"
                      />
                    </div>
                  </div>

                  <div style={{ fontSize: '0.75rem', color: 'var(--text-mid)', padding: '8px 10px', borderRadius: 8, background: 'var(--surface-2)', borderLeft: `3px solid ${strat.color}` }}>
                    <strong style={{ color: 'var(--text)' }}>Recommended Action:</strong> {strat.action}
                  </div>

                  {/* One-click Action Initializers */}
                  <div className="pbi-actions-grid">
                    <button
                      className="btn btn-primary btn-sm"
                      type="button"
                      onClick={() => (activeProduct ? onRestockProduct(activeProduct.id) : base.openModal('add-stock'))}
                    >
                      📦 Restock Item
                    </button>
                    <button
                      className="btn btn-outline btn-sm"
                      type="button"
                      onClick={openPOS}
                    >
                      💰 Sell in POS
                    </button>
                    <button
                      className="btn btn-outline btn-sm"
                      type="button"
                      onClick={() => (activeProduct ? onDiscountProduct(activeProduct.id) : base.openModal('add-product'))}
                    >
                      {activeProduct ? '🏷️ -10% Promo' : '🚀 + First SKU'}
                    </button>
                    <button
                      className="btn btn-outline btn-sm"
                      type="button"
                      onClick={() => base.openModal('add-product')}
                    >
                      ➕ New SKU
                    </button>
                  </div>
                </>
              );
            })()}
          </aside>
        </div>
      </section>

      {lowStock.length > 0 && (
        <div className="alerts-banner warn">
          <div className="ab-icon">🧠</div>
          <div className="ab-body">
            <div className="ab-title">Intelligence: Restock recommendations</div>
            <div className="ab-desc">
              Based on current inventory levels, restock{' '}
              <strong>{lowStock.slice(0, 3).map(p => `${p.name} (${p.stock}/${p.minStock})`).join(', ')}</strong>{' '}
              to avoid stockouts.
            </div>
          </div>
          <button className="ab-action" type="button" onClick={() => onRestockProduct(lowStock[0].id)}>Restock Now →</button>
        </div>
      )}
      <div className="panel-grid eq">
        <div className="panel">
          <div className="panel-head"><div className="panel-title">🔥 Top Selling Products</div></div>
          {topSelling.length > 0 ? topSelling.map((p, i) => (
            <div className="product-row clickable" key={p.id} onClick={() => selectProduct(p)}>
              <div className="pr-icon">{p.emoji}</div>
              <div className="pr-body">
                <div className="pr-name">{i + 1}. {p.name}</div>
                <div className="pr-meta"><span>{p.unitsSold30d} sold</span><span>· {formatKsh(p.unitsSold30d * p.sellPrice)} revenue</span><span>· {formatKsh(p.sellPrice - p.buyPrice)} unit margin</span></div>
              </div>
              <div className="pr-right">
                <button className="btn btn-sm btn-outline" type="button" onClick={e => { e.stopPropagation(); onRestockProduct(p.id); }}>
                  + Stock
                </button>
              </div>
            </div>
          )) : <EmptyState icon="🔥" title="No product data yet" subtitle="Add products and record sales to see velocity rankings." />}
        </div>
        <div className="panel">
          <div className="panel-head"><div className="panel-title">🐌 Slow Moving (Consider 10% Discount)</div></div>
          {slowMoving.length > 0 ? slowMoving.map(p => (
            <div className="product-row clickable" key={p.id} onClick={() => selectProduct(p)}>
              <div className="pr-icon">{p.emoji}</div>
              <div className="pr-body">
                <div className="pr-name">{p.name}</div>
                <div className="pr-meta"><span>{p.unitsSold30d} sold in 30 days</span><span>· {p.stock} in stock</span><span>· Retail: {formatKsh(p.sellPrice)}</span></div>
              </div>
              <div className="pr-right">
                <button className="btn btn-sm btn-outline" type="button" onClick={e => { e.stopPropagation(); onDiscountProduct(p.id); }}>
                  -10% Price
                </button>
              </div>
            </div>
          )) : <EmptyState icon="🐌" title="No slow-moving items" subtitle="Products with low sales velocity will appear here." />}
        </div>
      </div>
    </>
  );
}

function CustomersPage({ customers, onAddCustomer, initialQuery = '', ...base }: PageBase & {
  customers: Customer[]; onAddCustomer: (c: Omit<Customer, 'id'>) => void; initialQuery?: string;
}) {
  const [q, setQ] = useState(initialQuery);
  const [openAdd, setOpenAdd] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [err, setErr] = useState('');

  const rows = customers.filter(c => `${c.name} ${c.phone} ${c.location}`.toLowerCase().includes(q.toLowerCase()));
  const totalOrders = customers.reduce((a, c) => a + c.orders, 0);
  const totalCustomerSpend = customers.reduce((a, c) => a + c.totalSpent, 0);
  const avgOrderVal = totalOrders > 0 ? totalCustomerSpend / totalOrders : 0;

  const submitCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    const norm = normalisePhone(phone);
    if (name.trim().length < 2) { setErr('Enter the farmer full name.'); return; }
    if (!norm) { setErr('Enter a valid Kenyan phone number, e.g. 0712 345 678.'); return; }
    if (customers.some(c => c.phone === norm)) { setErr('A farmer with this phone number is already registered.'); return; }
    onAddCustomer({
      name: name.trim(),
      phone: norm,
      location: location.trim() || 'Local Farmer',
      totalSpent: 0,
      orders: 0,
      debt: 0,
      joined: todayLocal(),
    });
    setName(''); setPhone(''); setLocation(''); setErr('');
    setOpenAdd(false);
  };

  return (
    <>
      <PageHeader name={base.name} greeting={base.greeting} subtitle="Your farmer network · Trusted buyers" />
      <div className="stat-grid">
        <StatCard label="Total Farmers" icon="👥" value={customers.length} sub="Registered buyers" />
        <StatCard label="Repeat Buyers" icon="🔄" iconClass="green" value={customers.filter(c => c.orders > 1).length} sub="2+ orders placed" tone="success" />
        <StatCard label="New This Month" icon="✨" iconClass="blue" value={customers.filter(c => c.joined.startsWith(todayLocal().slice(0, 7))).length} sub="Joined this month" />
        <StatCard label="Avg Order Value" icon="💰" iconClass="purple" value={formatKsh(avgOrderVal)} sub={`${totalOrders} total order${totalOrders === 1 ? '' : 's'}`} />
      </div>
      <div className="filter-bar">
        <input type="text" value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, phone, or location…" />
        <button className="btn btn-primary btn-sm" type="button" onClick={() => setOpenAdd(true)}>+ Add Farmer</button>
        <span className="filter-count">{rows.length} farmer{rows.length === 1 ? '' : 's'}</span>
      </div>
      <div className="panel">
        {rows.length > 0 ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Farmer</th><th>Phone</th><th>Location</th><th>Orders</th><th>Total Spent</th><th>Debt</th></tr></thead>
              <tbody>
                {rows.map(c => (
                  <tr key={c.id}>
                    <td data-label="Farmer"><strong>{c.name}</strong></td>
                    <td data-label="Phone" className="mono">{c.phone}</td>
                    <td data-label="Location">{c.location}</td>
                    <td data-label="Orders">{c.orders}</td>
                    <td data-label="Total Spent" className="mono">{formatKsh(c.totalSpent)}</td>
                    <td data-label="Debt">{c.debt > 0 ? <span style={{ color: '#ef4444', fontWeight: 900 }}>{formatKsh(c.debt)}</span> : <span style={{ color: 'var(--green)' }}>✓ Clear</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="👥" title="No farmers registered yet" subtitle="Click '+ Add Farmer' above or record a credit sale to build your farmer network." />
        )}
      </div>

      {openAdd && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setOpenAdd(false); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Add Farmer">
            <button className="modal-close" type="button" onClick={() => setOpenAdd(false)} aria-label="Close">✕</button>
            <h2>👥 Register Farmer</h2>
            <p>Add a buyer to your farmer network to track their orders and credit balance.</p>
            <form onSubmit={submitCustomer} noValidate>
              <div className="form-group">
                <label className="form-label" htmlFor="cust-name">Full name</label>
                <input id="cust-name" className="form-input" type="text" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. James Kiprop" autoFocus />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="cust-phone">Phone number</label>
                <input id="cust-phone" className="form-input" type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="0712 345 678" />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="cust-loc">Location / Town</label>
                <input id="cust-loc" className="form-input" type="text" value={location} onChange={e => setLocation(e.target.value)} placeholder="e.g. Bomet" />
              </div>
              {err && <div className="form-error" role="alert" style={{ marginBottom: 12 }}>{err}</div>}
              <div className="dialog-actions">
                <button className="btn btn-outline" type="button" onClick={() => setOpenAdd(false)}>Cancel</button>
                <button className="btn btn-primary" type="submit">Save Farmer</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

function ReportsPage({ sales, products, expenses, ...base }: PageBase & {
  sales: Sale[]; products: Product[]; expenses: Expense[];
}) {
  const totalRevenue = sales.reduce((a, s) => a + s.total, 0);
  const totalCogs = sales.reduce((a, s) => a + (s.cost ?? 0), 0);
  const totalExpenses = expenses.reduce((a, e) => a + e.amount, 0);
  const inventoryCost = products.reduce((a, p) => a + p.buyPrice * p.stock, 0);
  const netProfit = totalRevenue - totalCogs - totalExpenses;
  const margin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

  // Sales by category computed from actual sold units (unitsSold30d * sellPrice)
  const categoryMap = new Map<string, { revenue: number; units: number }>();
  products.forEach(p => {
    const cat = p.category;
    if (!categoryMap.has(cat)) categoryMap.set(cat, { revenue: 0, units: 0 });
    const cur = categoryMap.get(cat)!;
    cur.revenue += p.sellPrice * p.unitsSold30d;
    cur.units += p.unitsSold30d;
  });
  const totalCatRevenue = Array.from(categoryMap.values()).reduce((a, c) => a + c.revenue, 0);
  const categories = Array.from(categoryMap.entries()).map(([cat, data]) => {
    const pct = totalCatRevenue > 0 ? Math.round((data.revenue / totalCatRevenue) * 100) : 0;
    return [cat, `${formatKsh(data.revenue)} · ${data.units} units (${pct}%)`] as [string, string];
  });

  // Payment methods from actual sales
  const methodMap = new Map<string, { count: number; total: number }>();
  sales.forEach(s => {
    const cur = methodMap.get(s.payment) ?? { count: 0, total: 0 };
    cur.count += 1;
    cur.total += s.total;
    methodMap.set(s.payment, cur);
  });
  const totalTx = sales.length;
  const methods = Array.from(methodMap.entries()).map(([method, info]) => {
    const pct = totalTx > 0 ? Math.round((info.count / totalTx) * 100) : 0;
    return [method, `${formatKsh(info.total)} (${pct}%)`] as [string, string];
  });

  const chartData = buildLast7Days(sales);

  return (
    <>
      <PageHeader name={base.name} greeting={base.greeting} subtitle="Business reports · Sales, profit, stock" />
      <div className="stat-grid">
        <StatCard label="Total Revenue" icon="💰" iconClass="green" value={formatKsh(totalRevenue)} sub={`${sales.length} recorded sale${sales.length === 1 ? '' : 's'}`} tone="success" />
        <StatCard label="Net Profit" icon="📈" value={formatKsh(netProfit)} sub={`After COGS (${formatKsh(totalCogs)}) & expenses (${formatKsh(totalExpenses)})`} tone={netProfit >= 0 ? 'success' : 'danger'} />
        <StatCard label="Inventory Value" icon="📦" iconClass="blue" value={formatKsh(inventoryCost)} sub={`${products.reduce((a, p) => a + p.stock, 0)} units in stock`} />
        <StatCard label="Net Margin" icon="📊" iconClass="purple" value={totalRevenue > 0 ? `${margin.toFixed(1)}%` : '0%'} sub="Of total revenue" />
      </div>
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head"><div className="panel-title">📈 Revenue vs Units Sold — Last 7 Days</div></div>
        <MultiAxisLineChart data={chartData} />
      </div>
      <div className="panel-grid eq">
        <div className="panel">
          <div className="panel-head"><div className="panel-title">📊 Sales by Category (30 days)</div></div>
          {categories.length > 0 ? (
            categories.map(([l, v]) => <div className="insight-row" key={l}><span className="insight-label">{l}</span><span className="insight-val">{v}</span></div>)
          ) : (
            <EmptyState icon="📊" title="No category data yet" subtitle="Add products and complete sales to see category breakdowns." />
          )}
        </div>
        <div className="panel">
          <div className="panel-head"><div className="panel-title">💳 Payment Methods</div></div>
          {methods.length > 0 ? (
            methods.map(([l, v]) => <div className="insight-row" key={l}><span className="insight-label">{l}</span><span className="insight-val">{v}</span></div>)
          ) : (
            <EmptyState icon="💳" title="No payments recorded yet" subtitle="Payment method distribution will appear once sales are recorded." />
          )}
        </div>
      </div>
    </>
  );
}

function ProfilePage(base: PageBase) {
  const [draft, setDraft] = useState<ShopProfile>(() => ({
    ...base.shopProfile,
    ownerFullName: base.shopProfile.ownerFullName || base.name,
  }));
  const [kraError, setKraError] = useState('');

  const updateDraft = (key: keyof ShopProfile, value: string) => {
    setDraft(current => ({ ...current, [key]: value }));
    if (key === 'kraPin') setKraError('');
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const pin = draft.kraPin.trim().toUpperCase();
    if (pin && !/^[AP]\d{9}[A-Z]$/.test(pin)) {
      setKraError('KRA PIN should match e.g. P051234567K or A012345678Z.');
      return;
    }
    void base.saveShopProfile({ ...draft, kraPin: pin });
  };

  return (
    <>
      <PageHeader name={base.name} greeting={base.greeting} subtitle="Your shop profile and business details synced to Supabase" />
      <div className="panel" style={{ maxWidth: 640 }}>
        <div className="panel-head">
          <div className="panel-title">🏪 Shop Information</div>
          <span className="etims-badge etims-ok">Supabase synced</span>
        </div>
        <form onSubmit={handleSubmit}>
          <label className="form-group">
            <span className="form-label">Owner / manager full name</span>
            <input
              className="form-input"
              value={draft.ownerFullName}
              onChange={event => updateDraft('ownerFullName', event.target.value)}
              placeholder="e.g. Samuel Kipchoge"
            />
          </label>
          <label className="form-group">
            <span className="form-label">Shop name</span>
            <input className="form-input" required value={draft.name} onChange={event => updateDraft('name', event.target.value)} placeholder="e.g. Olerai Agro-Vet & Feeds" />
          </label>
          <label className="form-group">
            <span className="form-label">KVMD permit number</span>
            <input className="form-input" required value={draft.permit} onChange={event => updateDraft('permit', event.target.value)} placeholder="e.g. KVMD/2026/04812" />
          </label>
          <label className="form-group">
            <span className="form-label">KRA PIN</span>
            <input
              className="form-input mono"
              value={draft.kraPin}
              onChange={event => updateDraft('kraPin', event.target.value.toUpperCase())}
              placeholder="e.g. P051234567K"
              maxLength={11}
            />
            {kraError && <span className="form-error" role="alert">{kraError}</span>}
          </label>
          <label className="form-group">
            <span className="form-label">Phone number</span>
            <input className="form-input" required value={draft.phone} onChange={event => updateDraft('phone', event.target.value)} placeholder="e.g. 0712 345 678" />
          </label>
          <label className="form-group">
            <span className="form-label">Town / county</span>
            <input className="form-input" required value={draft.town} onChange={event => updateDraft('town', event.target.value)} placeholder="e.g. Bomet" />
          </label>
          <label className="form-group">
            <span className="form-label">Physical location</span>
            <input className="form-input" required value={draft.address} onChange={event => updateDraft('address', event.target.value)} placeholder="e.g. Highway Plaza, Ground Floor" />
          </label>
          <label className="form-group">
            <span className="form-label">Operating hours</span>
            <input className="form-input" value={draft.hours} onChange={event => updateDraft('hours', event.target.value)} placeholder="e.g. Mon–Sat · 7:30 AM – 6:30 PM" />
          </label>
          <button className="btn btn-primary btn-block btn-sm" type="submit" disabled={base.savingData} style={{ marginTop: 14 }}>
            {base.savingData ? 'Saving to Supabase…' : 'Save Shop Profile to Supabase'}
          </button>
        </form>
      </div>
    </>
  );
}

function VerificationPage(base: PageBase) {
  const ready = Boolean(
    base.shopProfile.name.trim() &&
      base.shopProfile.permit.trim() &&
      base.shopProfile.phone.trim() &&
      base.shopProfile.town.trim() &&
      base.shopProfile.address.trim(),
  );
  const status = base.shopProfile.verificationStatus;

  const submitForReview = () => {
    if (!ready) {
      base.toast('Complete your Shop Profile (name, KVMD permit, phone, town, location) first.', '⚠️');
      base.go('profile');
      return;
    }
    void base.saveShopProfile({
      ...base.shopProfile,
      verificationStatus: 'Pending Review',
    });
  };

  return (
    <>
      <PageHeader name={base.name} greeting={base.greeting} subtitle="Your shop credentials and verification status" />
      <div className="panel" style={{ maxWidth: 640 }}>
        <div className="verify-card">
          <div className="verify-mark">{status === 'Verified' ? '✅' : status === 'Pending Review' ? '⏳' : '🏪'}</div>
          <div>
            <div style={{ fontWeight: 900, color: 'var(--brand-light)', fontSize: '1.1rem' }}>
              {status === 'Verified'
                ? 'Verified Agro-Vet'
                : status === 'Pending Review'
                  ? 'Verification Submitted (Pending Review)'
                  : 'Shop Credentials Not Submitted Yet'}
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {status === 'Verified'
                ? `Verified on ${base.shopProfile.verifiedOn}`
                : status === 'Pending Review'
                  ? 'Your KVMD permit and shop details are saved in Supabase awaiting compliance review.'
                  : 'Complete your Shop Profile and submit your KVMD permit to verify your storefront.'}
            </div>
          </div>
        </div>
        <Field label="Shop name" value={base.shopProfile.name} readOnly />
        <Field label="KVMD permit number" value={base.shopProfile.permit || 'Not set'} readOnly />
        <Field label="KRA PIN" value={base.shopProfile.kraPin || 'Not set'} readOnly />
        <Field label="County & physical location" value={[base.shopProfile.town, base.shopProfile.address].filter(Boolean).join(' · ') || 'Not set'} readOnly />
        <Field label="Verified on" value={base.shopProfile.verifiedOn} readOnly />
        <Field label="Product categories" value="Feed, Drugs, Supplements, Equipment" readOnly />
        <Field label="Status" value={status} readOnly />
        <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
          <button className="btn btn-outline btn-sm" type="button" onClick={() => base.go('profile')}>
            ✏️ Edit Shop Profile
          </button>
          {status !== 'Verified' && (
            <button
              className="btn btn-primary btn-sm"
              type="button"
              disabled={base.savingData || status === 'Pending Review'}
              onClick={submitForReview}
            >
              {status === 'Pending Review' ? '⏳ Submitted for Review' : '✅ Submit Credentials for Review'}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

function SettingsPage({ fullName, ...base }: PageBase & { fullName: string }) {
  const [profileDraft, setProfileDraft] = useState<ShopProfile>(() => ({
    ...base.shopProfile,
    ownerFullName: base.shopProfile.ownerFullName || fullName,
  }));
  const [settingsDraft, setSettingsDraft] = useState<AgroChemistSettingsRecord>(base.agroSettings);
  const [profileError, setProfileError] = useState('');

  const updateProfileField = (key: keyof ShopProfile, value: string) => {
    setProfileDraft(prev => ({ ...prev, [key]: value }));
    if (profileError) setProfileError('');
  };

  const handleSaveProfileOnly = async () => {
    const trimmedOwner = profileDraft.ownerFullName.trim();
    if (!trimmedOwner) {
      setProfileError('Enter your name before saving your profile.');
      return;
    }
    setProfileError('');
    await base.saveShopProfile(
      { ...profileDraft, ownerFullName: trimmedOwner },
      { requireCompleteShop: false },
    );
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedOwner = profileDraft.ownerFullName.trim();
    if (!trimmedOwner) {
      setProfileError('Enter your name before saving.');
      return;
    }
    setProfileError('');
    const nextProfile: ShopProfile = {
      ...profileDraft,
      ownerFullName: trimmedOwner,
    };
    await base.saveAgroSettings(settingsDraft, nextProfile);
  };

  const handleReset = async () => {
    setSettingsDraft(DEFAULT_AGRO_SETTINGS);
    await base.saveAgroSettings(DEFAULT_AGRO_SETTINGS);
  };

  return (
    <>
      <PageHeader name={base.name} greeting={base.greeting} subtitle="Manage your profile, alerts and POS preferences synced to Supabase" />
      <form onSubmit={e => { void handleSaveAll(e); }}>
        <div className="panel-grid eq">
          <div className="panel">
            <div className="panel-head">
              <div className="panel-title">👤 Account &amp; Owner Profile</div>
              <span className="etims-badge etims-ok">Editable</span>
            </div>
            <Field
              label="Full name"
              value={profileDraft.ownerFullName}
              onChange={v => updateProfileField('ownerFullName', v)}
              placeholder="e.g. Collins Ruto"
            />
            <div className="form-grid">
              <Field
                label="Phone number"
                value={profileDraft.phone}
                onChange={v => updateProfileField('phone', v)}
                placeholder="e.g. 0712 345 678"
              />
              <Field
                label="Town / county"
                value={profileDraft.town}
                onChange={v => updateProfileField('town', v)}
                placeholder="e.g. Bomet"
              />
            </div>
            <div className="form-grid">
              <Field
                label="Shop name"
                value={profileDraft.name}
                onChange={v => updateProfileField('name', v)}
                placeholder="e.g. Olerai Agro-Vet"
              />
              <Field
                label="KVMD permit number"
                value={profileDraft.permit}
                onChange={v => updateProfileField('permit', v)}
                placeholder="e.g. KVMD/2026/04812"
              />
            </div>
            <Field
              label="Physical location"
              value={profileDraft.address}
              onChange={v => updateProfileField('address', v)}
              placeholder="e.g. Highway Plaza, Ground Floor"
            />
            {profileError && (
              <div className="form-error" role="alert" style={{ marginBottom: 10 }}>
                {profileError}
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <button
                className="btn btn-primary btn-sm"
                type="button"
                disabled={base.savingData}
                onClick={() => { void handleSaveProfileOnly(); }}
                style={{ flex: 1 }}
              >
                {base.savingData ? 'Saving Profile…' : 'Save Profile to Supabase'}
              </button>
              <button
                className="btn btn-outline btn-sm"
                type="button"
                onClick={() => base.go('profile')}
              >
                KRA PIN &amp; Hours →
              </button>
            </div>
          </div>
          <div className="panel">
            <div className="panel-head"><div className="panel-title">🎭 My Roles &amp; POS Defaults</div></div>
            <RoleToggle name="🏪 Agro-Vet" desc={`Active · ${profileDraft.permit || 'Permit not set'}`} active />
            <div className="form-group" style={{ marginTop: 14 }}>
              <label className="form-label" htmlFor="agro-default-pay">Default POS payment method</label>
              <select
                id="agro-default-pay"
                className="form-select"
                value={settingsDraft.defaultPaymentMethod}
                onChange={e =>
                  setSettingsDraft(prev => ({
                    ...prev,
                    defaultPaymentMethod: e.target.value as AgroChemistSettingsRecord['defaultPaymentMethod'],
                  }))
                }
              >
                <option value="Cash">💵 Cash</option>
                <option value="M-Pesa">📱 M-Pesa</option>
                <option value="Credit">📝 Credit (Debt)</option>
                <option value="Bank Transfer">🏦 Bank Transfer</option>
              </select>
            </div>
            <div className="form-grid">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="agro-default-deliv">Default delivery fee (Ksh)</label>
                <input
                  id="agro-default-deliv"
                  className="form-input"
                  type="number"
                  min={0}
                  step={10}
                  value={settingsDraft.defaultDeliveryFeeKsh}
                  onChange={e =>
                    setSettingsDraft(prev => ({
                      ...prev,
                      defaultDeliveryFeeKsh: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="agro-overdue-days">Overdue debt threshold (days)</label>
                <input
                  id="agro-overdue-days"
                  className="form-input"
                  type="number"
                  min={1}
                  max={180}
                  step={1}
                  value={settingsDraft.debtOverdueDays}
                  onChange={e =>
                    setSettingsDraft(prev => ({
                      ...prev,
                      debtOverdueDays: Math.max(1, Math.min(180, Number(e.target.value) || 14)),
                    }))
                  }
                />
              </div>
            </div>
          </div>
        </div>

        <div className="panel" style={{ marginTop: 16 }}>
          <div className="panel-head">
            <div className="panel-title">🔔 Notifications &amp; Shop Automation</div>
            <span className="etims-badge etims-ok">Saved in Supabase</span>
          </div>
          <ToggleRow
            label="New online farmer order alerts"
            note="Highlight pending online marketplace orders in the header and sidebar badges."
            checked={settingsDraft.newOrderAlerts}
            onChange={v => setSettingsDraft(prev => ({ ...prev, newOrderAlerts: v }))}
          />
          <ToggleRow
            label="Low stock threshold warnings"
            note="Show restock banners and navigation alerts when items reach minimum stock."
            checked={settingsDraft.lowStockAlerts}
            onChange={v => setSettingsDraft(prev => ({ ...prev, lowStockAlerts: v }))}
          />
          <ToggleRow
            label="Overdue farmer debt alerts"
            note={`Flag open customer balances older than ${settingsDraft.debtOverdueDays} days as urgent.`}
            checked={settingsDraft.debtReminders}
            onChange={v => setSettingsDraft(prev => ({ ...prev, debtReminders: v }))}
          />
          <ToggleRow
            label="Daily sales summary preference"
            note="Save your opt-in preference for daily end-of-day sales summaries."
            checked={settingsDraft.dailySummaryEnabled}
            onChange={v => setSettingsDraft(prev => ({ ...prev, dailySummaryEnabled: v }))}
          />
          <ToggleRow
            label="Auto-submit sales to KRA eTIMS (KRA gateway not connected yet)"
            checked={false}
            disabled
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
            <button
              className="btn btn-outline btn-sm"
              type="button"
              disabled={base.savingData}
              onClick={() => { void handleReset(); }}
            >
              Reset Defaults
            </button>
            <button className="btn btn-primary btn-sm" type="submit" disabled={base.savingData}>
              {base.savingData ? 'Saving to Supabase…' : 'Save Profile & Preferences'}
            </button>
          </div>
        </div>
      </form>

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="panel-head">
          <div className="panel-title">🛡️ Privacy, Legal &amp; Account Deletion</div>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6, marginBottom: 14 }}>
          Review how Olerai Ranchly handles your shop records and personal data under the Kenya Data Protection Act, 2019, or permanently delete your account and associated workspace data.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12 }}>
            <Link href="/privacy" style={{ color: 'var(--amber)', textDecoration: 'underline', textUnderlineOffset: 4 }}>
              Privacy Policy
            </Link>
            <Link href="/terms" style={{ color: 'var(--amber)', textDecoration: 'underline', textUnderlineOffset: 4 }}>
              Terms of Service
            </Link>
            <Link href="/account/update-password" style={{ color: 'var(--text-muted)', textDecoration: 'underline', textUnderlineOffset: 4 }}>
              Update Password
            </Link>
          </div>
          <Link
            href="/account-deletion"
            className="btn btn-outline btn-sm"
            style={{ borderColor: 'rgba(251, 113, 133, 0.45)', color: '#FDA4AF' }}
          >
            Delete Account &amp; Data
          </Link>
        </div>
      </div>
    </>
  );
}

/* ============================================================
   MODALS
   ============================================================ */
function PosModal({ products, customers, defaultPaymentMethod = 'Cash', onClose, onOpenAddProduct, onComplete, toast }: {
  products: Product[]; customers: Customer[]; defaultPaymentMethod?: string; onClose: () => void; onOpenAddProduct: () => void;
  onComplete: (data: {
    customer: string; customerId: string | null; newCustomerPhone?: string; newCustomerLocation?: string;
    payment: string; transmit: boolean; items: CartItem[]; total: number; notes?: string;
  }) => void;
  toast: (msg: string, icon?: string) => void;
}) {
  const [customerId, setCustomerId] = useState('walkin');
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustLocation, setNewCustLocation] = useState('');
  const [productId, setProductId] = useState(
    () => products.find(p => p.stock > 0)?.id ?? products[0]?.id ?? '',
  );
  const [qty, setQty] = useState(1);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [payment, setPayment] = useState(defaultPaymentMethod);
  const transmit = false;
  const [notes, setNotes] = useState('');

  const total = cart.reduce((a, i) => a + i.product.sellPrice * i.qty, 0);
  const totalUnits = cart.reduce((a, i) => a + i.qty, 0);

  const addItem = () => {
    const product = products.find(p => p.id === productId);
    if (!product) { toast('Select a product first', '⚠️'); return; }
    const q = Math.max(1, Math.floor(qty) || 1);
    const already = cart.filter(i => i.product.id === product.id).reduce((a, i) => a + i.qty, 0);
    if (already + q > product.stock) {
      toast(`Only ${product.stock} units available in stock`, '⚠️');
      return;
    }
    setCart(c => {
      const existing = c.find(i => i.product.id === product.id);
      return existing
        ? c.map(i => (i.product.id === product.id ? { ...i, qty: i.qty + q } : i))
        : [...c, { product, qty: q }];
    });
    setQty(1);
    toast('Added to cart', '🛒');
  };

  const complete = () => {
    if (cart.length === 0) { toast('Add items to cart first', '⚠️'); return; }
    if (customerId === 'new') {
      if (newCustName.trim().length < 2) { toast('Enter the new farmer name', '⚠️'); return; }
      const norm = normalisePhone(newCustPhone);
      if (!norm) { toast('Enter a valid Kenyan phone number (e.g. 0712 345 678)', '⚠️'); return; }
      onComplete({
        customer: newCustName.trim(),
        customerId: null,
        newCustomerPhone: norm,
        newCustomerLocation: newCustLocation.trim() || 'Local Farmer',
        payment,
        transmit,
        items: cart,
        total,
        notes: notes.trim() || undefined,
      });
      return;
    }
    const c = customers.find(x => x.id === customerId);
    if (payment === 'Credit' && !c) {
      toast('Select a registered farmer or choose "+ New Farmer" for credit sales', '⚠️');
      return;
    }
    onComplete({
      customer: c ? c.name : 'Walk-in',
      customerId: c ? c.id : null,
      payment,
      transmit,
      items: cart,
      total,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal wide" role="dialog" aria-modal="true" aria-label="New sale">
        <button className="modal-close" type="button" onClick={onClose} aria-label="Close">✕</button>
        <h2>💰 New Sale · POS</h2>
        <p>Record a real sale for a walk-in farmer or a registered customer</p>

        {products.length === 0 ? (
          <div className="summary-box" style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 800, marginBottom: 6 }}>No products in your catalog yet</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 12 }}>
              Add your first product and opening stock before ringing up a sale.
            </div>
            <button className="btn btn-primary btn-sm" type="button" onClick={onOpenAddProduct}>+ Add Product &amp; Stock</button>
          </div>
        ) : null}

        <div className="form-group">
          <label className="form-label">Customer</label>
          <select className="form-select" value={customerId} onChange={e => setCustomerId(e.target.value)}>
            <option value="walkin">🚶 Walk-in Customer</option>
            {customers.map(c => <option key={c.id} value={c.id}>👤 {c.name} · {c.location}</option>)}
            <option value="new">➕ Register New Farmer</option>
          </select>
        </div>

        {customerId === 'new' && (
          <div className="form-grid" style={{ marginBottom: 12 }}>
            <div className="form-group">
              <label className="form-label">Farmer Name</label>
              <input className="form-input" type="text" value={newCustName} onChange={e => setNewCustName(e.target.value)} placeholder="e.g. James Kiprop" />
            </div>
            <div className="form-group">
              <label className="form-label">Phone Number</label>
              <input className="form-input" type="tel" value={newCustPhone} onChange={e => setNewCustPhone(e.target.value)} placeholder="0712 345 678" />
            </div>
            <div className="form-group">
              <label className="form-label">Location</label>
              <input className="form-input" type="text" value={newCustLocation} onChange={e => setNewCustLocation(e.target.value)} placeholder="e.g. Bomet" />
            </div>
          </div>
        )}

        <div className="form-group">
          <label className="form-label">Add Products to Cart</label>
          <div className="form-row">
            <select className="form-select" value={productId} onChange={e => setProductId(e.target.value)} disabled={products.length === 0}>
              {products.map(p => <option key={p.id} value={p.id}>{p.emoji} {p.name} — {formatKsh(p.sellPrice)} ({p.stock} left)</option>)}
            </select>
            <input className="form-input" type="number" min={1} value={qty} onChange={e => setQty(Number(e.target.value))} placeholder="Qty" disabled={products.length === 0} />
            <button className="btn btn-primary" type="button" onClick={addItem} disabled={products.length === 0}>+ Add</button>
          </div>
        </div>

        <div className="pos-cart">
          <div className="pos-cart-title">🛒 Cart ({totalUnits} unit{totalUnits === 1 ? '' : 's'})</div>
          {cart.length === 0 ? (
            <div className="pos-cart-empty">No items yet</div>
          ) : (
            <>
              {cart.map((item, i) => (
                <div className="pos-cart-line" key={item.product.id}>
                  <div>
                    <strong>{item.qty}× {item.product.name}</strong>
                    <small>{formatKsh(item.product.sellPrice)} each</small>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <strong style={{ color: 'var(--brand-light)' }}>{formatKsh(item.product.sellPrice * item.qty)}</strong>
                    <button className="pos-remove" type="button" aria-label={`Remove ${item.product.name}`} onClick={() => setCart(c => c.filter((_, idx) => idx !== i))}>✕</button>
                  </div>
                </div>
              ))}
              <div className="pos-cart-total"><span>Total:</span><span style={{ color: 'var(--brand-light)' }}>{formatKsh(total)}</span></div>
            </>
          )}
        </div>

        <div className="form-group">
          <label className="form-label">Payment Method</label>
          <select className="form-select" value={payment} onChange={e => setPayment(e.target.value)}>
            <option value="Cash">💵 Cash</option>
            <option value="M-Pesa">📱 M-Pesa</option>
            <option value="Credit">📝 Credit (Debt)</option>
            <option value="Bank Transfer">🏦 Bank Transfer</option>
          </select>
        </div>

        <div className="form-group">
          <label className="form-label">Notes (Optional)</label>
          <textarea className="form-textarea" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Any additional notes…" />
        </div>

        <div className="etims-box">
          <span style={{ fontSize: '1.3rem' }}>🧾</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: '0.85rem' }}>Auto-submit to KRA eTIMS</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              KRA eTIMS is not connected. This sale will be saved with a pending invoice.
            </div>
          </div>
          <button type="button" role="switch" aria-checked={false} aria-label="Auto-submit to KRA eTIMS" className="switch" disabled title="KRA eTIMS integration is not configured" />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 20 }}>
          <button className="btn btn-outline" style={{ flex: '1 1 110px' }} type="button" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" style={{ flex: '2 1 180px' }} type="button" onClick={complete}>Complete Sale &amp; Print Receipt</button>
        </div>
      </div>
    </div>
  );
}

function ReceiptModal({ receipt, onClose, toast }: { receipt: ReceiptData; onClose: () => void; toast: (msg: string, icon?: string) => void }) {
  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Sale receipt">
        <button className="modal-close" type="button" onClick={onClose} aria-label="Close">✕</button>
        <h2>🧾 Sale Receipt</h2>
        <p>Transaction complete · {receipt.stamp}</p>
        <div className="receipt">
          <div className="receipt-head">
            <strong>{receipt.shopProfile.name.toUpperCase()}</strong>
            <div>{receipt.shopProfile.address}</div>
            <div>KRA PIN: {receipt.shopProfile.kraPin || 'Not set'}</div>
            <div>Tel: {receipt.shopProfile.phone}</div>
          </div>
          <div><strong>Receipt #:</strong> {receipt.id}</div>
          <div><strong>Date:</strong> {receipt.stamp}</div>
          <div><strong>Customer:</strong> {receipt.customer}</div>
          <div><strong>Payment:</strong> {receipt.payment}</div>
          {receipt.notes && <div><strong>Note:</strong> {receipt.notes}</div>}
          <div className="receipt-section">
            {receipt.items.map(item => (
              <div className="receipt-line" key={item.product.id}>
                <span>{item.qty}× {item.product.name}</span><span>{formatKsh(item.product.sellPrice * item.qty)}</span>
              </div>
            ))}
          </div>
          <div className="receipt-section receipt-total"><span>TOTAL:</span><span>{formatKsh(receipt.total)}</span></div>
          <div className="receipt-foot">
            <div>✅ Recorded in OleraiRanchly</div>
            <div style={{ marginTop: 6 }}>Thank you for your business!</div>
            <div style={{ marginTop: 8, fontWeight: 800 }}>Powered by OleraiRanchly</div>
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button className="btn btn-outline" style={{ flex: '1 1 95px' }} type="button" onClick={() => window.print()}>🖨️ Print</button>
          <button className="btn btn-outline" style={{ flex: '1 1 110px' }} type="button" onClick={() => toast('SMS is not configured; no message was sent.', '⚠️')}>📱 Send SMS</button>
          <button className="btn btn-primary" style={{ flex: '1 1 95px' }} type="button" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   MAIN COMPONENT
   ============================================================ */
export default function AgroChemistDashboard({
  email,
  initialFirstName,
  initialFullName,
}: AgroChemistDashboardProps) {
  const legacyStorageKey = useMemo(() => `olerai_agro_dash_v1_${email || 'default'}`, [email]);

  const [page, setPage] = useState<Page>('overview');
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [collectedPayments, setCollectedPayments] = useState<CollectedPayment[]>([]);
  const [onlineOrders, setOnlineOrders] = useState<OnlineAgroOrder[]>([]);
  const [onlineFarmers, setOnlineFarmers] = useState<FarmerPresence[]>([]);
  const [shopProfile, setShopProfile] = useState<ShopProfile>(SHOP);
  const [agroSettings, setAgroSettings] = useState<AgroChemistSettingsRecord>(DEFAULT_AGRO_SETTINGS);
  const [dataError, setDataError] = useState('');
  const [savingData, setSavingData] = useState(false);
  const [saveRequest, setSaveRequest] = useState(0);
  const lastSavedSnapshotRef = useRef<string | null>(null);
  const lastLocalSaveAtRef = useRef<number>(0);
  const [supplierErpState, setSupplierErpState] = useState<SupplierErpState>(() =>
    buildDefaultSupplierErpState(todayLocal()),
  );
  const [hydrated, setHydrated] = useState(false);

  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [headerPanel, setHeaderPanel] = useState<'inquiries' | 'notifications' | null>(null);
  const [shopOpen, setShopOpen] = useState(true);
  const [posOpen, setPosOpen] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [quickModal, setQuickModal] = useState<QuickModal | null>(null);
  const [restockProductId, setRestockProductId] = useState<string | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState('');
  const [greeting, setGreeting] = useState('Welcome');
  const [toastState, setToastState] = useState<{ msg: string; icon: string; show: boolean }>({ msg: '', icon: '✓', show: false });
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roleWrapRef = useRef<HTMLDivElement>(null);

  const fullName = useMemo(
    () => shopProfile.ownerFullName.trim() || initialFullName?.trim() || initialFirstName?.trim() || nameFromEmail(email),
    [shopProfile.ownerFullName, initialFullName, initialFirstName, email],
  );
  const firstName = useMemo(
    () => extractFirstName([shopProfile.ownerFullName, initialFirstName, initialFullName], email, 'Agro-Vet'),
    [shopProfile.ownerFullName, initialFirstName, initialFullName, email],
  );
  const avatar = useMemo(() => initialsOf(firstName), [firstName]);
  const shopProfileReady = Boolean(
    shopProfile.name.trim() &&
    shopProfile.permit.trim() &&
    shopProfile.phone.trim() &&
    shopProfile.town.trim() &&
    shopProfile.address.trim(),
  );

  const showToast = useCallback((msg: string, icon = '✓') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastState({ msg, icon, show: true });
    toastTimer.current = setTimeout(() => setToastState(t => ({ ...t, show: false })), 2800);
  }, []);

  const reloadFromStorage = useCallback(async () => {
    setDataError('');
    const [savedState, account, orders, farmers] = await Promise.all([
      loadMyAgroChemistDashboardState(),
      loadMyAgroChemistAccount(),
      loadMyAgroChemistOrders(),
      loadOnlineFarmersFromSupabase(),
    ]);
    void hydrateSmartProductMemoryFromSupabase();

    let nextProducts: Product[] = [];
    let nextSales: Sale[] = [];
    let nextDebts: Debt[] = [];
    let nextCustomers: Customer[] = [];
    let nextExpenses: Expense[] = [];
    let nextCollectedPayments: CollectedPayment[] = [];
    let nextErp: SupplierErpState = buildDefaultSupplierErpState(todayLocal());
    let nextProfile: ShopProfile = {
      ...SHOP,
      ownerFullName: account.metadataFullName || nameFromEmail(email),
    };
    let nextSettings: AgroChemistSettingsRecord = DEFAULT_AGRO_SETTINGS;
    let nextShopOpen = true;

    let sourceState: Record<string, unknown> | null = savedState;
    let migratedFromLegacy = false;

    if (!sourceState) {
      const rawLegacyState = window.localStorage.getItem(legacyStorageKey);
      if (rawLegacyState) {
        let legacyState: Record<string, unknown>;
        try {
          const parsed: unknown = JSON.parse(rawLegacyState);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('Legacy dashboard data is not a valid object.');
          }
          legacyState = parsed as Record<string, unknown>;
        } catch {
          throw new AgroChemistDataError('Your saved browser dashboard data could not be imported. It has been left unchanged.');
        }

        sourceState = {
          products: [],
          sales: [],
          debts: [],
          customers: [],
          expenses: [],
          collectedPayments: [],
          ...legacyState,
          supplierErpState: loadSupplierErpState(email, todayLocal()),
          shopProfile: nextProfile,
        };
        migratedFromLegacy = true;
      }
    }

    if (sourceState) {
      if (Array.isArray(sourceState.products)) nextProducts = sourceState.products as Product[];
      if (Array.isArray(sourceState.sales)) {
        nextSales = (sourceState.sales as Sale[]).map(sale => ({ ...sale, etims: 'pending' }));
      }
      if (Array.isArray(sourceState.debts)) nextDebts = sourceState.debts as Debt[];
      if (Array.isArray(sourceState.customers)) nextCustomers = sourceState.customers as Customer[];
      if (Array.isArray(sourceState.expenses)) nextExpenses = sourceState.expenses as Expense[];
      if (Array.isArray(sourceState.collectedPayments)) {
        nextCollectedPayments = sourceState.collectedPayments as CollectedPayment[];
      }
      if (sourceState.shopProfile && typeof sourceState.shopProfile === 'object' && !Array.isArray(sourceState.shopProfile)) {
        nextProfile = { ...nextProfile, ...(sourceState.shopProfile as Partial<ShopProfile>) };
      }
      if (sourceState.supplierErpState && typeof sourceState.supplierErpState === 'object' && !Array.isArray(sourceState.supplierErpState)) {
        nextErp = sourceState.supplierErpState as SupplierErpState;
      }
      if (sourceState.agroSettings && typeof sourceState.agroSettings === 'object' && !Array.isArray(sourceState.agroSettings)) {
        nextSettings = { ...DEFAULT_AGRO_SETTINGS, ...(sourceState.agroSettings as Partial<AgroChemistSettingsRecord>) };
      }
      if (typeof sourceState.shopOpen === 'boolean') {
        nextShopOpen = sourceState.shopOpen;
      }
    }

    // Prefer dedicated agro_chemist_profiles / agro_chemist_settings tables when present
    if (account.profile) {
      nextProfile = {
        ownerFullName: account.profile.ownerFullName || nextProfile.ownerFullName,
        name: account.profile.name || nextProfile.name,
        permit: account.profile.permit || nextProfile.permit,
        kraPin: account.profile.kraPin || nextProfile.kraPin,
        phone: account.profile.phone || nextProfile.phone,
        town: account.profile.town || nextProfile.town,
        address: account.profile.address || nextProfile.address,
        hours: account.profile.hours || nextProfile.hours,
        verificationStatus: account.profile.verificationStatus || nextProfile.verificationStatus,
        verifiedOn: account.profile.verifiedOn || nextProfile.verifiedOn,
      };
      nextShopOpen = account.profile.shopOpen;
    }
    if (account.settings) {
      nextSettings = account.settings;
    }

    const normalizedProducts = normalizeProductsWithShop(nextProducts, nextProfile, email);
    const loadedStateSnapshot = {
      products: normalizedProducts,
      sales: nextSales,
      debts: nextDebts,
      customers: nextCustomers,
      expenses: nextExpenses,
      collectedPayments: nextCollectedPayments,
      supplierErpState: nextErp,
      shopProfile: nextProfile,
      agroSettings: nextSettings,
      shopOpen: nextShopOpen,
    };

    if (migratedFromLegacy) {
      lastLocalSaveAtRef.current = Date.now();
      await saveMyAgroChemistDashboardState(loadedStateSnapshot);
    }

    // Initialize lastSavedSnapshotRef immediately so initial hydration does NOT trigger a redundant write/loop
    lastSavedSnapshotRef.current = JSON.stringify(loadedStateSnapshot);

    setProducts(normalizedProducts);
    setSales(nextSales);
    setDebts(nextDebts);
    setCustomers(nextCustomers);
    setExpenses(nextExpenses);
    setCollectedPayments(nextCollectedPayments);
    setSupplierErpState(nextErp);
    setShopProfile(nextProfile);
    setAgroSettings(nextSettings);
    setShopOpen(nextShopOpen);
    setOnlineOrders(orders);
    setOnlineFarmers(farmers);
    setHydrated(true);
  }, [email, legacyStorageKey]);

  const retryLoad = useCallback(() => {
    void reloadFromStorage().catch(error => {
      setDataError(error instanceof Error ? error.message : 'We could not load your shop data.');
    });
  }, [reloadFromStorage]);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      const h = new Date().getHours();
      setGreeting(h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');
      void reloadFromStorage().catch(error => {
        if (!active) return;
        setDataError(error instanceof Error ? error.message : 'We could not load your shop data.');
      });
    }, 0);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [reloadFromStorage]);

  // Broadcast Agro-Chemist shop online presence & availability to Supabase (for Farmer Marketplace)
  useEffect(() => {
    if (!hydrated) return;
    const broadcastShop = (online: boolean) => {
      void upsertAgroShopPresenceToSupabase({
        shopName: shopProfile.name,
        permit: shopProfile.permit,
        county: shopProfile.town,
        location: shopProfile.address,
        phone: shopProfile.phone,
        email,
        shopOpen,
        isOnline: online,
      });
    };
    broadcastShop(true);
    const timer = window.setInterval(() => broadcastShop(true), 25_000);
    const onUnload = () => broadcastShop(false);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [hydrated, shopOpen, email, shopProfile]);

  // Subscribe to real-time farmer online presence via Supabase Realtime + local fallback
  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    let unsubscribeSupabase: (() => void) | undefined;
    const refreshFarmers = () => {
      void loadOnlineFarmersFromSupabase().then(list => {
        if (active) setOnlineFarmers(list);
      });
    };
    const unsubscribeLocal = subscribeAgroCommerce(refreshFarmers);
    void subscribeToAgroPresence(refreshFarmers)
      .then(cleanup => {
        if (active) unsubscribeSupabase = cleanup;
        else cleanup();
      })
      .catch(() => {
        // Non-blocking: periodic presence polling continues if realtime disconnects
      });
    return () => {
      active = false;
      unsubscribeLocal();
      unsubscribeSupabase?.();
    };
  }, [hydrated]);

  // Subscribe to real-time online orders from the Farmer Dashboard Marketplace (loop-safe)
  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void subscribeToMyAgroOrders((source) => {
      // Ignore self-echoed dashboard state updates triggered by our own autosave within 3 seconds
      if (source === 'state' && Date.now() - lastLocalSaveAtRef.current < 3000) {
        return;
      }
      void reloadFromStorage().catch(error => {
        if (active) setDataError(error instanceof Error ? error.message : 'We could not refresh shop data.');
      });
    }).then(cleanup => {
      if (active) unsubscribe = cleanup;
      else cleanup();
    }).catch(error => {
      if (active) setDataError(error instanceof Error ? error.message : 'Live order updates are unavailable.');
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [hydrated, reloadFromStorage]);

  // Persist dashboard records in Supabase and publish only explicitly authorized products.
  useEffect(() => {
    if (!hydrated) return;
    const timeout = window.setTimeout(() => {
      const savedProducts = normalizeProductsWithShop(products, shopProfile, email);
      const stateToSave = {
        products: savedProducts,
        sales,
        debts,
        customers,
        expenses,
        collectedPayments,
        supplierErpState,
        shopProfile,
        agroSettings,
        shopOpen,
      };
      const snapshot = JSON.stringify(stateToSave);
      if (lastSavedSnapshotRef.current === snapshot) return;

      const previousSnapshot = lastSavedSnapshotRef.current;
      lastSavedSnapshotRef.current = snapshot;
      lastLocalSaveAtRef.current = Date.now();
      setSavingData(true);
      void saveMyAgroChemistDashboardState(stateToSave).then(() => {
        setDataError('');
      }).catch(error => {
        if (lastSavedSnapshotRef.current === snapshot) {
          lastSavedSnapshotRef.current = previousSnapshot;
        }
        setDataError(error instanceof Error ? error.message : 'We could not save your shop data.');
      }).finally(() => {
        setSavingData(false);
      });

      const published = savedProducts
        .filter(p => Boolean(p.publishedOnline))
        .map(p => ({
          ...p,
          publishedOnline: true,
          negotiable: Boolean(p.negotiable),
          updatedAt: p.updatedAt || new Date().toISOString(),
        }));
      saveAgroStorefrontProducts(published);
    }, 500);
    return () => window.clearTimeout(timeout);
  }, [hydrated, products, sales, debts, customers, expenses, collectedPayments, supplierErpState, shopProfile, agroSettings, shopOpen, email, saveRequest]);

  const saveShopProfile = useCallback(async (
    profile: ShopProfile,
    options?: { requireCompleteShop?: boolean },
  ): Promise<boolean> => {
    const hasPublishedProducts = products.some(p => Boolean(p.publishedOnline));
    const requireComplete = options?.requireCompleteShop ?? true;
    const isComplete = [profile.name, profile.permit, profile.phone, profile.town, profile.address].every(value => value.trim());
    if ((requireComplete || hasPublishedProducts) && !isComplete) {
      setDataError('Complete the shop name, permit, phone, town, and physical location before saving.');
      return false;
    }

    setSavingData(true);
    try {
      const normalizedProfile: ShopProfile = {
        ...profile,
        ownerFullName: profile.ownerFullName.trim() || fullName,
        name: profile.name.trim() || SHOP.name,
        permit: profile.permit.trim(),
        kraPin: profile.kraPin.trim().toUpperCase(),
        phone: profile.phone.trim(),
        town: profile.town.trim(),
        address: profile.address.trim(),
        hours: profile.hours.trim(),
      };
      const savedProducts = normalizeProductsWithShop(products, normalizedProfile, email);
      const stateToSave = {
        products: savedProducts,
        sales,
        debts,
        customers,
        expenses,
        collectedPayments,
        supplierErpState,
        shopProfile: normalizedProfile,
        agroSettings,
        shopOpen,
      };
      lastLocalSaveAtRef.current = Date.now();
      await Promise.all([
        saveMyAgroChemistDashboardState(stateToSave),
        saveMyAgroChemistProfile({
          ...normalizedProfile,
          shopOpen,
        }),
      ]);
      lastSavedSnapshotRef.current = JSON.stringify(stateToSave);
      setProducts(savedProducts);
      setShopProfile(normalizedProfile);
      setDataError('');
      showToast('Profile saved to Supabase.', '✅');
      return true;
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'We could not save your shop profile.');
      return false;
    } finally {
      setSavingData(false);
    }
  }, [products, sales, debts, customers, expenses, collectedPayments, supplierErpState, agroSettings, shopOpen, email, fullName, showToast]);

  const saveAgroSettings = useCallback(async (
    nextSettings: AgroChemistSettingsRecord,
    overrideProfile?: ShopProfile,
  ) => {
    const effectiveProfile: ShopProfile = overrideProfile
      ? {
          ...overrideProfile,
          ownerFullName: overrideProfile.ownerFullName.trim() || fullName,
          name: overrideProfile.name.trim() || SHOP.name,
          permit: overrideProfile.permit.trim(),
          kraPin: overrideProfile.kraPin.trim().toUpperCase(),
          phone: overrideProfile.phone.trim(),
          town: overrideProfile.town.trim(),
          address: overrideProfile.address.trim(),
          hours: overrideProfile.hours.trim(),
        }
      : shopProfile;

    const hasPublishedProducts = products.some(p => Boolean(p.publishedOnline));
    const isComplete = [
      effectiveProfile.name,
      effectiveProfile.permit,
      effectiveProfile.phone,
      effectiveProfile.town,
      effectiveProfile.address,
    ].every(value => value.trim());

    if (overrideProfile && hasPublishedProducts && !isComplete) {
      setDataError('Keep your shop name, permit, phone, town, and physical location filled while products are live on the Marketplace.');
      return;
    }

    setSavingData(true);
    try {
      const savedProducts = normalizeProductsWithShop(products, effectiveProfile, email);
      const stateToSave = {
        products: savedProducts,
        sales,
        debts,
        customers,
        expenses,
        collectedPayments,
        supplierErpState,
        shopProfile: effectiveProfile,
        agroSettings: nextSettings,
        shopOpen,
      };
      lastLocalSaveAtRef.current = Date.now();
      await Promise.all([
        saveMyAgroChemistDashboardState(stateToSave),
        saveMyAgroChemistSettings(nextSettings),
        ...(overrideProfile
          ? [saveMyAgroChemistProfile({ ...effectiveProfile, shopOpen })]
          : []),
      ]);
      lastSavedSnapshotRef.current = JSON.stringify(stateToSave);
      if (overrideProfile) {
        setProducts(savedProducts);
        setShopProfile(effectiveProfile);
      }
      setAgroSettings(nextSettings);
      setDataError('');
      showToast(
        overrideProfile ? 'Profile & preferences saved to Supabase.' : 'Shop preferences saved to Supabase.',
        '✅',
      );
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'We could not save your settings.');
    } finally {
      setSavingData(false);
    }
  }, [products, sales, debts, customers, expenses, collectedPayments, supplierErpState, shopProfile, shopOpen, email, fullName, showToast]);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  // Close role menu on outside click; close modals on Escape.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (roleWrapRef.current && !roleWrapRef.current.contains(e.target as Node)) setRoleMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setPosOpen(false); setReceipt(null); setRoleMenuOpen(false); setQuickModal(null); }
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
  }, []);

  // Lock page scroll while a modal is open.
  useEffect(() => {
    document.body.style.overflow = posOpen || receipt || quickModal ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [posOpen, receipt, quickModal]);

  const go = useCallback((p: Page) => {
    setPage(p);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleLogout = async () => {
    await signOutAndRedirect();
  };

  const nextReceiptSeq = useCallback((list: Sale[]) => {
    return list.reduce((m, s) => {
      const num = Number(s.id.replace(/^[A-Z]+-/, '')) || 0;
      return Math.max(m, num);
    }, 1000) + 1;
  }, []);

  const completeSale = (data: {
    customer: string; customerId: string | null; newCustomerPhone?: string; newCustomerLocation?: string;
    payment: string; transmit: boolean; items: CartItem[]; total: number; notes?: string;
  }) => {
    const nextNum = nextReceiptSeq(sales);
    const id = `S-${nextNum}`;
    const now = new Date();
    const isoDate = todayLocal();
    const stamp = `${now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} ${now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
    const itemsText = data.items.map(i => `${i.qty}x ${i.product.name}`).join(' + ');
    const units = data.items.reduce((a, i) => a + i.qty, 0);
    const cost = data.items.reduce((a, i) => a + i.product.buyPrice * i.qty, 0);

    let resolvedCustomerId = data.customerId;
    let resolvedPhone = '';

    if (!resolvedCustomerId && data.newCustomerPhone) {
      const newId = nextPrefixedId(customers.map(c => c.id), 'C', 3);
      resolvedCustomerId = newId;
      resolvedPhone = data.newCustomerPhone;
      setCustomers(prev => [
        {
          id: newId,
          name: data.customer,
          phone: data.newCustomerPhone!,
          location: data.newCustomerLocation || 'Local Farmer',
          totalSpent: data.total,
          orders: 1,
          debt: data.payment === 'Credit' ? data.total : 0,
          joined: isoDate,
        },
        ...prev,
      ]);
    } else if (resolvedCustomerId) {
      const existing = customers.find(x => x.id === resolvedCustomerId);
      resolvedPhone = existing?.phone ?? '';
      setCustomers(prev => prev.map(c => (
        c.id === resolvedCustomerId
          ? {
              ...c,
              orders: c.orders + 1,
              totalSpent: c.totalSpent + data.total,
              debt: data.payment === 'Credit' ? c.debt + data.total : c.debt,
            }
          : c
      )));
    }

    setSales(s => [{
      id, date: isoDate, customer: data.customer, items: itemsText,
      total: data.total, units, cost, payment: data.payment, etims: 'pending', notes: data.notes,
    }, ...s]);

    setProducts(ps => ps.map(p => {
      const sold = data.items.find(i => i.product.id === p.id);
      return sold ? { ...p, stock: Math.max(0, p.stock - sold.qty), unitsSold30d: p.unitsSold30d + sold.qty } : p;
    }));

    if (data.payment === 'Credit' && resolvedCustomerId) {
      setDebts(d => [{
        customerId: resolvedCustomerId!,
        name: data.customer,
        phone: resolvedPhone,
        amount: data.total,
        since: isoDate,
        days: 0,
        item: itemsText,
      }, ...d]);
    }

    setPosOpen(false);
    setReceipt({ id, customer: data.customer, payment: data.payment, total: data.total, items: data.items, stamp, shopProfile, notes: data.notes });
  };

  const onCollect = useCallback((d: Debt) => {
    setDebts(prev => prev.filter(item => !(item.customerId === d.customerId && item.since === d.since && item.amount === d.amount && item.item === d.item)));
    setCollectedPayments(prev => [{
      id: `PAY-${Date.now()}`,
      customerId: d.customerId,
      name: d.name,
      amount: d.amount,
      date: todayLocal(),
    }, ...prev]);
    setCustomers(prev => prev.map(c => (
      c.id === d.customerId || c.phone === d.phone
        ? { ...c, debt: Math.max(0, c.debt - d.amount) }
        : c
    )));
    showToast(`Collected ${formatKsh(d.amount)} from ${d.name}`, '✅');
  }, [showToast]);

  const onViewSale = (s: Sale) =>
    showToast(
      `Sale ${s.id} · ${s.customer} · ${formatKsh(s.total)} (${saleUnits(s)} units)${s.notes ? ` · ${s.notes}` : ''}`,
      '🧾',
    );

  const onSubmitEtims = (id: string) => {
    showToast(`Invoice ${id} remains pending. KRA eTIMS is not connected yet.`, '⚠️');
  };

  const onSyncAllEtims = () => {
    const count = sales.filter(s => s.etims === 'pending').length;
    if (count === 0) return;
    showToast(`${count} invoice${count === 1 ? '' : 's'} remain pending. KRA eTIMS is not connected yet.`, '⚠️');
  };

  const [pendingSmartImageFile, setPendingSmartImageFile] = useState<File | null>(null);
  const [defaultStockPaymentClass, setDefaultStockPaymentClass] = useState<'Cash' | 'Credit' | 'Split'>('Cash');

  const openModal = useCallback((m: QuickModal) => {
    setRestockProductId(undefined);
    setPendingSmartImageFile(null);
    setDefaultStockPaymentClass('Cash');
    setQuickModal(m);
  }, []);

  const handleOpenCreditStock = useCallback(() => {
    setRestockProductId(undefined);
    setPendingSmartImageFile(null);
    setDefaultStockPaymentClass('Credit');
    setQuickModal('add-stock');
  }, []);

  const handleSmartPhotoUpload = useCallback((file: File) => {
    setRestockProductId(undefined);
    setPendingSmartImageFile(file);
    setDefaultStockPaymentClass('Cash');
    setQuickModal('add-product');
  }, []);

  const recordWholesaleDeliveryInErp = useCallback((params: {
    productId: string;
    productName: string;
    category: Product['category'];
    packSize?: string;
    supplierName: string;
    qty: number;
    buyPrice: number;
    dateIso: string;
    refNo: string;
    paymentClassification: PaymentClassification;
    creditDays: number;
    depositPaid: number;
    paymentMode: SupplierPayment['paymentMode'];
    paymentRef?: string;
    batchNo?: string;
    expiryDate?: string;
    notes?: string;
  }) => {
    setSupplierErpState(prev => {
      const cleanSupName = params.supplierName.trim() || 'Wholesale Agro Supplier';
      const existingSup = prev.suppliers.find(
        s => s.name.trim().toLowerCase() === cleanSupName.toLowerCase(),
      );
      const supplierId = existingSup
        ? existingSup.id
        : nextPrefixedId(prev.suppliers.map(s => s.id), 'SUP-', 3);

      const newSupplier: SupplierMaster | null = existingSup
        ? null
        : {
            id: supplierId,
            name: cleanSupName,
            kraPin: `P051${String(prev.suppliers.length + 100000).slice(-6)}K`,
            kvmdLicense: `KVMD/WH/${20260 + prev.suppliers.length}`,
            contactPerson: 'Wholesale Dispatch Desk',
            phone: '+254 722 000 111',
            email: 'orders@wholesalesupplier.co.ke',
            location: 'Kenya',
            mpesaPaybill: '522522',
            mpesaAccount: shopProfile.name.slice(0, 12).toUpperCase(),
            creditDays: (params.creditDays === 14 || params.creditDays === 30 || params.creditDays === 45 || params.creditDays === 60 || params.creditDays === 90 ? params.creditDays : 30),
            creditLimit: 350000,
            openingBalance: 0,
            status: 'Active',
            createdAt: params.dateIso,
          };

      const seq = prev.grns.length + 1;
      const grnId = `GRN-2026-${String(seq).padStart(3, '0')}`;
      const invId = `PINV-2026-${String(prev.invoices.length + 1).padStart(3, '0')}`;
      const supplierInvoiceNo =
        params.refNo.trim() || `ETIMS-SUP-2026-${String(prev.invoices.length + 101).padStart(3, '0')}`;
      const totalValue = Math.round(params.qty * params.buyPrice);
      const effectiveDeposit =
        params.paymentClassification === 'Cash'
          ? totalValue
          : params.paymentClassification === 'Split'
            ? Math.min(totalValue, Math.max(0, Math.round(params.depositPaid)))
            : 0;
      const effectiveCreditDays = params.paymentClassification === 'Cash' ? 0 : (params.creditDays || 30);
      const dueDate =
        params.paymentClassification === 'Cash'
          ? params.dateIso
          : addDaysIso(params.dateIso, effectiveCreditDays);

      const uom: UnitOfMeasure =
        params.packSize?.toLowerCase().includes('50kg')
          ? '50kg Bag'
          : params.packSize?.toLowerCase().includes('25kg')
            ? '25kg Bag'
            : params.packSize?.toLowerCase().includes('10kg')
              ? '10kg Block'
              : params.category === 'Drugs'
                ? '100ml Vial'
                : 'Piece';

      const newGrn: GoodsReceivedNote = {
        id: grnId,
        supplierId,
        supplierName: cleanSupName,
        deliveryNoteNo: params.refNo.trim() || `DN-2026-${String(seq + 800)}`,
        supplierInvoiceNo,
        receivedDate: params.dateIso,
        receivedBy: fullName,
        verifiedBy: fullName,
        status: 'Verified & Locked',
        paymentClassification: params.paymentClassification,
        depositPaid: effectiveDeposit,
        paymentMode: effectiveDeposit > 0 ? params.paymentMode : undefined,
        paymentReference: effectiveDeposit > 0 ? (params.paymentRef || `REF-${seq}09`) : undefined,
        lines: [
          {
            id: `${grnId}-L1`,
            productId: params.productId,
            productName: params.productName,
            category: params.category,
            uom,
            batchNo: params.batchNo || `BN-2026-${String(seq + 400)}`,
            expiryDate: params.expiryDate || addDaysIso(params.dateIso, 365),
            orderedQty: params.qty,
            receivedGoodQty: params.qty,
            damagedQty: 0,
            shortQty: 0,
            unitCost: params.buyPrice,
            lineTotal: totalValue,
          },
        ],
        totalOrderedValue: totalValue,
        totalAcceptedValue: totalValue,
        totalVarianceValue: 0,
        notes: params.notes || `${params.qty}× ${params.productName} (${params.paymentClassification})`,
        locked: true,
        lockedAt: `${params.dateIso}T10:00:00Z`,
      };

      const newInvoice: SupplierInvoice = {
        id: invId,
        supplierInvoiceNo,
        grnId,
        supplierId,
        supplierName: cleanSupName,
        invoiceDate: params.dateIso,
        dueDate,
        paymentClassification: params.paymentClassification,
        totalAmount: totalValue,
        depositPaidOnEntry: effectiveDeposit,
        debitCreditAdjustments: 0,
        installmentsPaid: 0,
        approvedBy: fullName,
        notes: `${params.qty}× ${params.productName}`,
        locked: true,
      };

      const newPayment: SupplierPayment | null =
        effectiveDeposit > 0
          ? {
              id: `SPAY-2026-${String(prev.payments.length + 1).padStart(3, '0')}`,
              supplierId,
              supplierName: cleanSupName,
              paymentDate: params.dateIso,
              amount: effectiveDeposit,
              paymentMode: params.paymentMode,
              referenceCode: params.paymentRef || `PAID-${seq}09`,
              allocationMethod: 'Specific Invoice',
              allocations: [{ invoiceId: invId, supplierInvoiceNo, allocatedAmount: effectiveDeposit }],
              recordedBy: fullName,
              approvedBy: fullName,
              locked: true,
              notes:
                params.paymentClassification === 'Cash'
                  ? `Full Cash on Delivery payment for ${grnId}`
                  : `Split delivery deposit paid on ${grnId}`,
            }
          : null;

      const newAudit: SupplierAuditLog = {
        id: `AUD-${String(prev.auditLogs.length + 1).padStart(3, '0')}-${grnId}`,
        timestamp: `${params.dateIso}T10:00:00Z`,
        actorName: fullName,
        actorRole: 'Manager',
        entityType: 'GRN',
        entityId: grnId,
        action: 'STOCK_INCREMENTED',
        summary: `Received ${params.qty}× ${params.productName} from ${cleanSupName} (${params.paymentClassification}: Total ${formatKsh(totalValue)}, Paid ${formatKsh(effectiveDeposit)}, Credit Owed ${formatKsh(totalValue - effectiveDeposit)}).`,
      };

      return {
        ...prev,
        suppliers: newSupplier ? [newSupplier, ...prev.suppliers] : prev.suppliers,
        grns: [newGrn, ...prev.grns],
        invoices: [newInvoice, ...prev.invoices],
        payments: newPayment ? [newPayment, ...prev.payments] : prev.payments,
        auditLogs: [newAudit, ...prev.auditLogs],
      };
    });
  }, [fullName, shopProfile.name]);

  const handleAddStock = useCallback((entry: StockEntry) => {
    if ((entry.newProduct?.publishedOnline || entry.publishedOnline) && !shopProfileReady) {
      showToast('Save your shop name, permit, phone, town, and location before publishing products.', '⚠️');
      return;
    }
    const payClass: PaymentClassification = entry.paymentClassification ?? 'Cash';
    const creditDays = entry.creditDays ?? 30;
    const totalCost = Math.round(entry.qty * entry.buyPrice);
    const depositPaid =
      payClass === 'Cash'
        ? totalCost
        : payClass === 'Split'
          ? Math.min(totalCost, Math.max(0, Math.round(entry.depositPaid ?? 0)))
          : 0;
    const invoiceNo =
      entry.ref.trim() || `ETIMS-SUP-2026-${String(supplierErpState.invoices.length + 101).padStart(3, '0')}`;

    if (entry.newProduct) {
      const np = entry.newProduct;
      const isOnline = Boolean(np.publishedOnline);
      const isNeg = Boolean(np.negotiable);
      const nextId = nextPrefixedId(products.map(p => p.id), 'P', 3);
      setProducts(ps => [
        ...ps,
        {
          id: nextId,
          name: np.name,
          category: np.category,
          supplier: entry.supplier,
          buyPrice: entry.buyPrice,
          sellPrice: entry.sellPrice,
          stock: entry.qty,
          minStock: np.minStock,
          unitsSold30d: 0,
          emoji: np.emoji,
          lastPurchaseTerm: payClass,
          lastPurchaseDate: entry.date,
          lastSupplierInvoiceNo: invoiceNo,
          batchNo: entry.batchNo,
          expiryDate: entry.expiryDate,
          publishedOnline: isOnline,
          negotiable: isNeg,
          minNegotiablePrice: np.minNegotiablePrice,
          imageUrl: np.imageUrl,
          packSize: np.packSize,
          description: np.description,
          dosageOrUsage: np.dosageOrUsage,
          withdrawalPeriod: np.withdrawalPeriod,
          targetSpecies: np.targetSpecies,
          deliveryAvailable: np.deliveryAvailable !== false,
          deliveryFeeKsh: np.deliveryFeeKsh ?? agroSettings.defaultDeliveryFeeKsh,
          bulkMinQty: np.bulkMinQty,
          bulkDiscountPct: np.bulkDiscountPct,
          shopName: shopProfile.name,
          shopPermit: shopProfile.permit,
          shopCounty: shopProfile.town,
          shopLocation: shopProfile.address,
          shopPhone: shopProfile.phone,
          shopEmail: email,
          updatedAt: new Date().toISOString(),
        },
      ]);

      recordWholesaleDeliveryInErp({
        productId: nextId,
        productName: np.name,
        category: np.category,
        packSize: np.packSize,
        supplierName: entry.supplier,
        qty: entry.qty,
        buyPrice: entry.buyPrice,
        dateIso: entry.date,
        refNo: invoiceNo,
        paymentClassification: payClass,
        creditDays,
        depositPaid,
        paymentMode: entry.paymentMode ?? 'M-Pesa Paybill',
        paymentRef: entry.paymentRef,
        batchNo: entry.batchNo,
        expiryDate: entry.expiryDate,
        notes: entry.notes,
      });

      showToast(
        payClass === 'Credit'
          ? `Recorded ${np.name} (${entry.qty} units) supplied on Credit (${formatKsh(totalCost)} owed to ${entry.supplier}) 📝`
          : payClass === 'Split'
            ? `Recorded ${np.name} (${entry.qty} units) via Split Payment (${formatKsh(totalCost - depositPaid)} credit owed) ⚖️`
            : `Recorded ${np.name} (${entry.qty} units) bought on Cash from ${entry.supplier} 💵`,
        payClass === 'Credit' ? '📝' : isOnline ? '🌐' : '🏪',
      );
    } else if (entry.productId) {
      const targetProd = products.find(p => p.id === entry.productId);
      setProducts(ps => ps.map(p => (
        p.id === entry.productId
          ? {
              ...p,
              stock: p.stock + entry.qty,
              buyPrice: entry.buyPrice,
              sellPrice: entry.sellPrice > 0 ? entry.sellPrice : p.sellPrice,
              lastPurchaseTerm: payClass,
              lastPurchaseDate: entry.date,
              lastSupplierInvoiceNo: invoiceNo,
              batchNo: entry.batchNo || p.batchNo,
              expiryDate: entry.expiryDate || p.expiryDate,
              negotiable: entry.negotiable !== undefined ? entry.negotiable : p.negotiable,
              minNegotiablePrice: entry.negotiable ? entry.minNegotiablePrice : undefined,
              publishedOnline: entry.publishedOnline !== undefined ? entry.publishedOnline : p.publishedOnline,
              imageUrl: entry.imageUrl || p.imageUrl,
              packSize: entry.packSize || p.packSize,
              description: entry.description || p.description,
              dosageOrUsage: entry.dosageOrUsage || p.dosageOrUsage,
              withdrawalPeriod: entry.withdrawalPeriod || p.withdrawalPeriod,
              targetSpecies: entry.targetSpecies || p.targetSpecies,
              supplier: entry.supplier,
              updatedAt: new Date().toISOString(),
            }
          : p
      )));

      if (targetProd) {
        recordWholesaleDeliveryInErp({
          productId: targetProd.id,
          productName: targetProd.name,
          category: targetProd.category,
          packSize: entry.packSize || targetProd.packSize,
          supplierName: entry.supplier,
          qty: entry.qty,
          buyPrice: entry.buyPrice,
          dateIso: entry.date,
          refNo: invoiceNo,
          paymentClassification: payClass,
          creditDays,
          depositPaid,
          paymentMode: entry.paymentMode ?? 'M-Pesa Paybill',
          paymentRef: entry.paymentRef,
          batchNo: entry.batchNo,
          expiryDate: entry.expiryDate,
          notes: entry.notes,
        });
      }

      showToast(
        payClass === 'Credit'
          ? `Stock updated (+${entry.qty}) · Supplied on Credit (${formatKsh(totalCost)} owed to ${entry.supplier}) 📝`
          : payClass === 'Split'
            ? `Stock updated (+${entry.qty}) · Split purchase (${formatKsh(totalCost - depositPaid)} credit owed) ⚖️`
            : `Stock updated (+${entry.qty}) · Bought on Cash from ${entry.supplier} 💵`,
        payClass === 'Credit' ? '📝' : '📦',
      );
    }
    setRestockProductId(undefined);
    setPendingSmartImageFile(null);
    setQuickModal(null);
  }, [email, products, recordWholesaleDeliveryInErp, showToast, supplierErpState.invoices.length, shopProfile, shopProfileReady, agroSettings.defaultDeliveryFeeKsh]);

  const handleRecordDebt = useCallback((entry: DebtEntry) => {
    let targetCustomerId = entry.customerId;
    if (!targetCustomerId) {
      const newId = nextPrefixedId(customers.map(c => c.id), 'C', 3);
      targetCustomerId = newId;
      setCustomers(prev => [
        {
          id: newId,
          name: entry.name,
          phone: entry.phone,
          location: 'Local Farmer',
          totalSpent: entry.amount,
          orders: 1,
          debt: entry.amount,
          joined: entry.date,
        },
        ...prev,
      ]);
    } else {
      setCustomers(prev => prev.map(c => (
        c.id === targetCustomerId
          ? { ...c, debt: c.debt + entry.amount, totalSpent: c.totalSpent + entry.amount, orders: c.orders + 1 }
          : c
      )));
    }

    setDebts(d => [{
      customerId: targetCustomerId ?? `walkin-${Date.now()}`,
      name: entry.name,
      phone: entry.phone,
      amount: entry.amount,
      since: entry.date,
      days: daysSince(entry.date),
      item: entry.item,
    }, ...d]);

    showToast(`Debt recorded: ${formatKsh(entry.amount)} from ${entry.name}`, '💸');
    setQuickModal(null);
  }, [customers, showToast]);

  const handleNewInvoice = useCallback((entry: InvoiceEntry) => {
    const nextNum = nextReceiptSeq(sales);
    const id = `INV-${nextNum}`;
    const itemsText = entry.lines.map(l => `${l.qty}x ${l.desc}`).join(' + ');
    const units = entry.lines.reduce((a, l) => a + l.qty, 0);

    // Match invoice lines against catalog products to deduct stock and compute real COGS
    let cogs = 0;
    entry.lines.forEach(l => {
      const match = products.find(p => p.name.toLowerCase() === l.desc.trim().toLowerCase());
      if (match) cogs += match.buyPrice * l.qty;
    });

    setProducts(ps => ps.map(p => {
      const lineMatch = entry.lines.filter(l => l.desc.trim().toLowerCase() === p.name.toLowerCase());
      if (lineMatch.length === 0) return p;
      const soldQty = lineMatch.reduce((a, l) => a + l.qty, 0);
      return { ...p, stock: Math.max(0, p.stock - soldQty), unitsSold30d: p.unitsSold30d + soldQty };
    }));

    let resolvedCustomerId = entry.customerId;
    if (!resolvedCustomerId && entry.customerName !== 'Walk-in' && entry.buyerPhone) {
      const newId = nextPrefixedId(customers.map(c => c.id), 'C', 3);
      resolvedCustomerId = newId;
      setCustomers(prev => [
        {
          id: newId,
          name: entry.customerName,
          phone: entry.buyerPhone,
          location: 'Local Farmer',
          totalSpent: entry.total,
          orders: 1,
          debt: entry.payment === 'Credit' ? entry.total : 0,
          joined: entry.date,
        },
        ...prev,
      ]);
    } else if (resolvedCustomerId) {
      setCustomers(prev => prev.map(c => (
        c.id === resolvedCustomerId
          ? {
              ...c,
              orders: c.orders + 1,
              totalSpent: c.totalSpent + entry.total,
              debt: entry.payment === 'Credit' ? c.debt + entry.total : c.debt,
            }
          : c
      )));
    }

    if (entry.payment === 'Credit') {
      setDebts(d => [{
        customerId: resolvedCustomerId ?? `inv-${id}`,
        name: entry.customerName,
        phone: entry.buyerPhone || '—',
        amount: entry.total,
        since: entry.date,
        days: daysSince(entry.date),
        item: itemsText,
      }, ...d]);
    }

    setSales(s => [{
      id, date: entry.date, customer: entry.customerName, items: itemsText,
      total: entry.total, units, cost: cogs, payment: entry.payment, etims: 'pending',
    }, ...s]);

    showToast(`Invoice ${id} saved as pending. KRA eTIMS is not connected yet.`, '📄');
    setQuickModal(null);
  }, [customers, nextReceiptSeq, products, sales, showToast]);

  const handleAddExpense = useCallback((exp: Expense) => {
    setExpenses(prev => [exp, ...prev]);
  }, []);

  const handleAddCustomer = useCallback((c: Omit<Customer, 'id'>) => {
    setCustomers(prev => [{ ...c, id: nextPrefixedId(prev.map(x => x.id), 'C', 3) }, ...prev]);
    showToast(`Registered ${c.name} in Farmer Network`, '👥');
  }, [showToast]);

  const handleDiscountProduct = useCallback((id: string) => {
    setProducts(prev => prev.map(p => {
      if (p.id !== id) return p;
      const nextSell = Math.max(1, Math.round(p.sellPrice * 0.9));
      const nextMinNeg =
        p.negotiable && typeof p.minNegotiablePrice === 'number' && p.minNegotiablePrice >= nextSell
          ? Math.max(p.buyPrice, Math.floor(nextSell * 0.9))
          : p.minNegotiablePrice;
      return {
        ...p,
        sellPrice: nextSell,
        minNegotiablePrice: nextMinNeg !== undefined && nextMinNeg < nextSell ? nextMinNeg : undefined,
        updatedAt: new Date().toISOString(),
      };
    }));
    showToast('Applied 10% price reduction', '🏷️');
  }, [showToast]);

  const handleUpdatePrice = useCallback((id: string, newSellPrice: number) => {
    const nextSell = Math.max(1, Math.round(newSellPrice));
    setProducts(prev => prev.map(p => {
      if (p.id !== id) return p;
      const nextMinNeg =
        p.negotiable && typeof p.minNegotiablePrice === 'number' && p.minNegotiablePrice >= nextSell
          ? Math.max(p.buyPrice, Math.floor(nextSell * 0.9))
          : p.minNegotiablePrice;
      return {
        ...p,
        sellPrice: nextSell,
        minNegotiablePrice: nextMinNeg !== undefined && nextMinNeg < nextSell ? nextMinNeg : undefined,
        updatedAt: new Date().toISOString(),
      };
    }));
    showToast(`Updated retail price to ${formatKsh(nextSell)}`, '✅');
  }, [showToast]);

  const handleRestockProduct = useCallback((id: string) => {
    setRestockProductId(id);
    setQuickModal('add-stock');
  }, []);

  const handleRemoveProduct = useCallback((id: string) => {
    const target = products.find(item => item.id === id);
    if (!target) return;

    const remaining = products.filter(p => p.id !== id);
    setProducts(remaining);
    setRestockProductId(prev => (prev === id ? undefined : prev));

    // Immediately update local storefront cache so same-browser Farmer Marketplace tabs sync instantly
    const remainingPublished = remaining
      .filter(p => Boolean(p.publishedOnline))
      .map(p => ({
        ...p,
        publishedOnline: true,
        negotiable: Boolean(p.negotiable),
        updatedAt: p.updatedAt || new Date().toISOString(),
      }));
    saveAgroStorefrontProducts(remainingPublished);

    // Immediately remove any live Farmer Marketplace listing in Supabase too
    void deleteAgroProductFromMarketplace(id).catch(error => {
      setDataError(
        error instanceof Error
          ? error.message
          : 'Removed from shop, but could not remove the Marketplace listing right now.',
      );
    });

    showToast(
      target.publishedOnline
        ? `Removed "${target.name}" from your shop & Farmer Marketplace 🗑️`
        : `Removed "${target.name}" from your shop records 🗑️`,
      '🗑️',
    );
  }, [products, showToast]);

  const handleTogglePublish = useCallback((id: string) => {
    const product = products.find(item => item.id === id);
    if (product && !product.publishedOnline && !shopProfileReady) {
      showToast('Save your shop name, permit, phone, town, and location before publishing products.', '⚠️');
      return;
    }
    setProducts(prev => prev.map(p => {
      if (p.id !== id) return p;
      const nextPub = !Boolean(p.publishedOnline);
      showToast(
        nextPub
          ? `${p.name} authorized for Farmer Marketplace 🌐`
          : `${p.name} restricted to Shop Records Only 🏪`,
        nextPub ? '🌐' : '🏪',
      );
      return { ...p, publishedOnline: nextPub, updatedAt: new Date().toISOString() };
    }));
  }, [products, shopProfileReady, showToast]);

  const handleToggleNegotiable = useCallback((id: string) => {
    setProducts(prev => prev.map(p => {
      if (p.id !== id) return p;
      const nextNeg = !Boolean(p.negotiable);
      showToast(
        nextNeg
          ? `${p.name} marked as Price Negotiable 🤝`
          : `${p.name} set to Fixed Price 🔒`,
        nextNeg ? '🤝' : '🔒',
      );
      return { ...p, negotiable: nextNeg, updatedAt: new Date().toISOString() };
    }));
  }, [showToast]);

  const handleUpdateStorefront = useCallback((id: string, patch: Partial<Product>) => {
    if (patch.publishedOnline && !shopProfileReady) {
      showToast('Save your shop name, permit, phone, town, and location before publishing products.', '⚠️');
      return;
    }
    setProducts(prev => prev.map(p => (p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p)));
    showToast(
      patch.publishedOnline
        ? 'Shop record updated & authorized on Farmer Marketplace 🌐'
        : 'Shop inventory record updated ✓',
      patch.publishedOnline ? '🌐' : '🏪',
    );
  }, [shopProfileReady, showToast]);

  const handleAdvanceOrder = useCallback(async (orderId: string, status: OnlineOrderStatus) => {
    try {
      const next = await updateOnlineAgroOrderStatus(orderId, status);
      setOnlineOrders(next);
      showToast(`Order ${orderId} updated to ${status}`, '🚚');
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'We could not update that order.');
    }
  }, [showToast]);

  const handleAdjustProductStock = useCallback((
    productId: string,
    qtyDelta: number,
    newBuyPrice?: number,
    supplierName?: string,
  ) => {
    setProducts(prev => prev.map(p => {
      if (p.id !== productId) return p;
      return {
        ...p,
        stock: Math.max(0, p.stock + qtyDelta),
        buyPrice: newBuyPrice && newBuyPrice > 0 ? newBuyPrice : p.buyPrice,
        supplier: supplierName || p.supplier,
        updatedAt: new Date().toISOString(),
      };
    }));
  }, []);

  const handleSwitchInvoiceTerm = useCallback((invoiceId: string) => {
    const targetInv = supplierErpState.invoices.find(i => i.id === invoiceId);
    if (!targetInv) return;
    const nextClass: PaymentClassification = targetInv.paymentClassification === 'Credit' ? 'Cash' : 'Credit';
    const nextDeposit = nextClass === 'Cash' ? targetInv.totalAmount : 0;
    const sup = supplierErpState.suppliers.find(s => s.id === targetInv.supplierId);
    const nextCreditDays = nextClass === 'Cash' ? 0 : (sup?.creditDays || 30);
    const nextDueDate =
      nextClass === 'Cash'
        ? targetInv.invoiceDate
        : addDaysIso(targetInv.invoiceDate, nextCreditDays);

    setSupplierErpState(prev => ({
      ...prev,
      invoices: prev.invoices.map(inv =>
        inv.id === invoiceId
          ? {
              ...inv,
              paymentClassification: nextClass,
              depositPaidOnEntry: nextDeposit,
              installmentsPaid: nextClass === 'Cash' ? 0 : inv.installmentsPaid,
              dueDate: nextDueDate,
            }
          : inv,
      ),
      grns: prev.grns.map(g =>
        g.id === targetInv.grnId
          ? {
              ...g,
              paymentClassification: nextClass,
              depositPaid: nextDeposit,
            }
          : g,
      ),
    }));

    showToast(
      nextClass === 'Credit'
        ? `Invoice ${targetInv.supplierInvoiceNo} marked as Supplied on Credit (${formatKsh(targetInv.totalAmount)} owed to ${targetInv.supplierName}) 📝`
        : `Invoice ${targetInv.supplierInvoiceNo} marked as Bought on Cash (Paid in full) 💵`,
      nextClass === 'Credit' ? '📝' : '💵',
    );
  }, [showToast, supplierErpState.invoices, supplierErpState.suppliers]);

  const handlePaySupplierInvoice = useCallback((invoiceId: string) => {
    const targetInv = supplierErpState.invoices.find(i => i.id === invoiceId);
    if (!targetInv) return;
    const balance = computeInvoiceBalance(targetInv);
    if (balance <= 0) return;
    const todayIso = todayLocal();

    setSupplierErpState(prev => {
      const payId = `SPAY-2026-${String(prev.payments.length + 1).padStart(3, '0')}`;
      const newPay: SupplierPayment = {
        id: payId,
        supplierId: targetInv.supplierId,
        supplierName: targetInv.supplierName,
        paymentDate: todayIso,
        amount: balance,
        paymentMode: 'M-Pesa Paybill',
        referenceCode: `MPESA-${String(prev.payments.length + 801)}`,
        allocationMethod: 'Specific Invoice',
        allocations: [{ invoiceId: targetInv.id, supplierInvoiceNo: targetInv.supplierInvoiceNo, allocatedAmount: balance }],
        recordedBy: fullName,
        approvedBy: fullName,
        locked: true,
        notes: `Full settlement of ${targetInv.supplierInvoiceNo}`,
      };
      const newAudit: SupplierAuditLog = {
        id: `AUD-${String(prev.auditLogs.length + 1).padStart(3, '0')}-${payId}`,
        timestamp: `${todayIso}T12:00:00Z`,
        actorName: fullName,
        actorRole: 'Manager',
        entityType: 'PAYMENT',
        entityId: payId,
        action: 'PAYMENT_ALLOCATED',
        summary: `Settled ${formatKsh(balance)} to ${targetInv.supplierName} against invoice ${targetInv.supplierInvoiceNo}.`,
      };
      return {
        ...prev,
        invoices: prev.invoices.map(inv =>
          inv.id === invoiceId
            ? { ...inv, installmentsPaid: inv.installmentsPaid + balance }
            : inv,
        ),
        payments: [newPay, ...prev.payments],
        auditLogs: [newAudit, ...prev.auditLogs],
      };
    });

    showToast(`Paid ${formatKsh(balance)} to ${targetInv.supplierName} (${targetInv.supplierInvoiceNo} settled ✓)`, '✅');
  }, [fullName, showToast, supplierErpState.invoices]);

  const handleToggleProductPurchaseTerm = useCallback((product: Product) => {
    const wholesale = getProductWholesaleSummary(product, supplierErpState);
    if (wholesale.invoiceId) {
      handleSwitchInvoiceTerm(wholesale.invoiceId);
      const nextTerm: PaymentClassification = wholesale.classification === 'Credit' ? 'Cash' : 'Credit';
      setProducts(prev => prev.map(p => (p.id === product.id ? { ...p, lastPurchaseTerm: nextTerm } : p)));
      return;
    }

    const nextTerm: PaymentClassification = (product.lastPurchaseTerm ?? 'Cash') === 'Credit' ? 'Cash' : 'Credit';
    const qty = Math.max(1, product.stock);
    const totalCost = Math.round(qty * product.buyPrice);
    const todayIso = todayLocal();
    const invNo = product.lastSupplierInvoiceNo || `ETIMS-SUP-2026-${String(supplierErpState.invoices.length + 101).padStart(3, '0')}`;

    setProducts(prev =>
      prev.map(p =>
        p.id === product.id
          ? {
              ...p,
              lastPurchaseTerm: nextTerm,
              lastPurchaseDate: p.lastPurchaseDate || todayIso,
              lastSupplierInvoiceNo: invNo,
            }
          : p,
      ),
    );

    recordWholesaleDeliveryInErp({
      productId: product.id,
      productName: product.name,
      category: product.category,
      packSize: product.packSize,
      supplierName: product.supplier,
      qty,
      buyPrice: product.buyPrice,
      dateIso: product.lastPurchaseDate || todayIso,
      refNo: invNo,
      paymentClassification: nextTerm,
      creditDays: 30,
      depositPaid: nextTerm === 'Cash' ? totalCost : 0,
      paymentMode: 'M-Pesa Paybill',
      notes: `Recorded wholesale purchase terms (${nextTerm}) for ${product.name}`,
    });

    showToast(
      nextTerm === 'Credit'
        ? `${product.name} recorded as Supplied on Credit (${formatKsh(totalCost)} owed to ${product.supplier}) 📝`
        : `${product.name} recorded as Bought on Cash from ${product.supplier} 💵`,
      nextTerm === 'Credit' ? '📝' : '💵',
    );
  }, [handleSwitchInvoiceTerm, recordWholesaleDeliveryInErp, showToast, supplierErpState]);

  const lowStockCount = useMemo(() => products.filter(p => p.stock <= p.minStock).length, [products]);
  const etimsPendingCount = useMemo(() => sales.filter(s => s.etims === 'pending').length, [sales]);
  const overdueDebtsCount = useMemo(
    () => debts.filter(d => daysSince(d.since) > agroSettings.debtOverdueDays).length,
    [debts, agroSettings.debtOverdueDays],
  );
  const pendingOnlineOrders = useMemo(() => onlineOrders.filter(o => o.status !== 'Delivered').length, [onlineOrders]);
  const supplierPendingOrOverdueCount = useMemo(() => {
    const todayIso = todayLocal();
    const pendingApprovals =
      supplierErpState.grns.filter(g => g.status === 'Pending Manager Approval').length +
      supplierErpState.notes.filter(n => n.status === 'Pending Manager Approval').length;
    const overdueSup = supplierErpState.suppliers.filter(
      s =>
        computeSupplierLedgerSummary(
          s,
          supplierErpState.invoices,
          supplierErpState.notes,
          supplierErpState.payments,
          todayIso,
        ).overdueBalance > 0,
    ).length;
    return pendingApprovals + overdueSup;
  }, [supplierErpState]);
  const alertCount =
    (agroSettings.lowStockAlerts ? lowStockCount : 0) +
    etimsPendingCount +
    (agroSettings.debtReminders ? overdueDebtsCount : 0) +
    (agroSettings.newOrderAlerts ? pendingOnlineOrders : 0) +
    supplierPendingOrOverdueCount;

  const realInquiries = useMemo(
    () =>
      onlineOrders
        .filter(o => Boolean(o.consultationNote?.trim()) || o.status !== 'Delivered')
        .map(o => ({
          id: o.id,
          sender: o.farmerName,
          preview: o.consultationNote?.trim() || `${o.items.length} item${o.items.length === 1 ? '' : 's'} · ${o.status} (${o.fulfilment})`,
          meta: `${o.farmerCounty} · ${o.farmerPhone} · ${formatKsh(o.total)}`,
          time: o.dateIso,
          targetPage: 'products' as Page,
        })),
    [onlineOrders],
  );

  const realNotifications = useMemo(() => {
    const items: Array<{ id: string; icon: string; title: string; detail: string; targetPage: Page }> = [];
    if (agroSettings.lowStockAlerts) {
      for (const p of products) {
        if (p.stock <= p.minStock) {
          items.push({
            id: `low-stock-${p.id}`,
            icon: '📦',
            title: `${p.name} · ${p.stock === 0 ? 'Out of stock' : `${p.stock} left`}`,
            detail: `Minimum threshold: ${p.minStock} · Supplier: ${p.supplier}`,
            targetPage: 'stock',
          });
        }
      }
    }
    if (agroSettings.debtReminders) {
      for (const d of debts) {
        if (daysSince(d.since) > agroSettings.debtOverdueDays) {
          items.push({
            id: `debt-${d.customerId}-${d.since}`,
            icon: '💸',
            title: `Overdue debt · ${d.name}`,
            detail: `${formatKsh(d.amount)} owed since ${d.since}`,
            targetPage: 'debts',
          });
        }
      }
    }
    for (const s of sales) {
      if (s.etims === 'pending') {
        items.push({
          id: `etims-${s.id}`,
          icon: '🧾',
          title: `eTIMS invoice pending · ${s.id}`,
          detail: `${s.customer} · ${formatKsh(s.total)} · ${s.date}`,
          targetPage: 'etims',
        });
      }
    }
    if (agroSettings.newOrderAlerts) {
      for (const o of onlineOrders) {
        if (o.status !== 'Delivered') {
          items.push({
            id: `order-${o.id}`,
            icon: '🛒',
            title: `Online order ${o.id} · ${o.status}`,
            detail: `${o.farmerName} (${o.farmerCounty}) · ${formatKsh(o.total)}`,
            targetPage: 'products',
          });
        }
      }
    }
    for (const g of supplierErpState.grns) {
      if (g.status === 'Pending Manager Approval') {
        items.push({
          id: `grn-${g.id}`,
          icon: '📥',
          title: `GRN pending approval · ${g.id}`,
          detail: `${g.supplierName} · ${formatKsh(g.totalAcceptedValue)}`,
          targetPage: 'suppliers',
        });
      }
    }
    for (const n of supplierErpState.notes) {
      if (n.status === 'Pending Manager Approval') {
        items.push({
          id: `note-${n.id}`,
          icon: '🔄',
          title: `Supplier note pending lock · ${n.id}`,
          detail: `${n.supplierName} · ${formatKsh(n.amount)}`,
          targetPage: 'suppliers',
        });
      }
    }
    const todayIso = todayLocal();
    for (const s of supplierErpState.suppliers) {
      const summary = computeSupplierLedgerSummary(
        s,
        supplierErpState.invoices,
        supplierErpState.notes,
        supplierErpState.payments,
        todayIso,
      );
      if (summary.overdueBalance > 0) {
        items.push({
          id: `sup-overdue-${s.id}`,
          icon: '🚚',
          title: `Overdue supplier balance · ${s.name}`,
          detail: `${formatKsh(summary.overdueBalance)} overdue across ${summary.overdueCount} invoice${summary.overdueCount === 1 ? '' : 's'}`,
          targetPage: 'suppliers',
        });
      }
    }
    return items;
  }, [agroSettings.debtOverdueDays, agroSettings.debtReminders, agroSettings.lowStockAlerts, agroSettings.newOrderAlerts, debts, onlineOrders, products, sales, supplierErpState]);

  const navBadgeFor = (id: Page): { value: number; gold?: boolean } | undefined => {
    if (id === 'products' && agroSettings.newOrderAlerts && pendingOnlineOrders > 0) return { value: pendingOnlineOrders, gold: true };
    if (id === 'stock' && agroSettings.lowStockAlerts && lowStockCount > 0) return { value: lowStockCount, gold: true };
    if (id === 'suppliers' && supplierPendingOrOverdueCount > 0) return { value: supplierPendingOrOverdueCount, gold: true };
    if (id === 'debts' && agroSettings.debtReminders && debts.length > 0) return { value: debts.length };
    if (id === 'etims' && etimsPendingCount > 0) return { value: etimsPendingCount, gold: true };
    return undefined;
  };

  const handleGlobalSearch = useCallback((rawTerm: string) => {
    const term = rawTerm.trim();
    if (!term) return;
    const qLower = term.toLowerCase();
    setActiveSearchQuery(term);
    if (products.some(p => `${p.name} ${p.id} ${p.supplier} ${p.category} ${p.packSize ?? ''}`.toLowerCase().includes(qLower))) {
      go('products');
      showToast(`Showing products matching "${term}"`, '🔍');
      return;
    }
    if (sales.some(s => `${s.id} ${s.customer} ${s.items} ${s.notes ?? ''}`.toLowerCase().includes(qLower))) {
      go('sales');
      showToast(`Showing sales matching "${term}"`, '🔍');
      return;
    }
    if (customers.some(c => `${c.name} ${c.phone} ${c.location}`.toLowerCase().includes(qLower))) {
      go('customers');
      showToast(`Showing farmers matching "${term}"`, '🔍');
      return;
    }
    go('products');
    showToast(`No exact match for "${term}" — opened Products search.`, '🔍');
  }, [customers, go, products, sales, showToast]);

  const handleToggleShopOpen = useCallback(() => {
    const nextOpen = !shopOpen;
    setShopOpen(nextOpen);
    void saveMyAgroChemistProfile({
      ...shopProfile,
      ownerFullName: shopProfile.ownerFullName || fullName,
      shopOpen: nextOpen,
    }).catch(() => {
      // Non-fatal: autosave also persists shopOpen in agro_chemist_dashboard_state
    });
    showToast(nextOpen ? 'Shop marked as open (synced to Supabase)' : 'Shop marked as closed (synced to Supabase)', nextOpen ? '✅' : '🔒');
  }, [fullName, shopOpen, shopProfile, showToast]);

  const base: PageBase = {
    name: firstName,
    greeting,
    go,
    toast: showToast,
    openModal,
    shopProfile,
    saveShopProfile,
    agroSettings,
    saveAgroSettings,
    savingData,
    debtOverdueDays: agroSettings.debtOverdueDays,
  };
  const openPOS = () => setPosOpen(true);

  const profileKey = `${shopProfile.ownerFullName}|${shopProfile.name}|${shopProfile.permit}|${shopProfile.kraPin}|${shopProfile.phone}|${shopProfile.town}|${shopProfile.address}|${shopProfile.hours}`;
  const settingsKey = `${profileKey}|${JSON.stringify(agroSettings)}`;

  const renderPage = () => {
    switch (page) {
      case 'overview': return <OverviewPage {...base} products={products} sales={sales} debts={debts} openPOS={openPOS} onViewSale={onViewSale} onCollect={onCollect} />;
      case 'pos': return <PosPage {...base} openPOS={openPOS} />;
      case 'sales': return <SalesPage key={`sales-${activeSearchQuery}`} {...base} sales={sales} initialQuery={activeSearchQuery} />;
      case 'products': return (
        <ProductsPage
          key={`products-${activeSearchQuery}`}
          {...base}
          products={products}
          supplierErpState={supplierErpState}
          onlineOrders={onlineOrders}
          onlineFarmers={onlineFarmers}
          shopOpen={shopOpen}
          initialQuery={activeSearchQuery}
          onTogglePublish={handleTogglePublish}
          onToggleNegotiable={handleToggleNegotiable}
          onToggleProductPurchaseTerm={handleToggleProductPurchaseTerm}
          onUpdateStorefront={handleUpdateStorefront}
          onRestockProduct={handleRestockProduct}
          onRemoveProduct={handleRemoveProduct}
          onAdvanceOrder={handleAdvanceOrder}
          onSmartPhotoUpload={handleSmartPhotoUpload}
        />
      );
      case 'stock': return (
        <StockPage
          {...base}
          products={products}
          supplierErpState={supplierErpState}
          onTogglePublish={handleTogglePublish}
          onToggleNegotiable={handleToggleNegotiable}
          onToggleProductPurchaseTerm={handleToggleProductPurchaseTerm}
          onSwitchInvoiceTerm={handleSwitchInvoiceTerm}
          onPaySupplierInvoice={handlePaySupplierInvoice}
          onOpenCreditStock={handleOpenCreditStock}
          onRemoveProduct={handleRemoveProduct}
        />
      );
      case 'suppliers': return (
        <>
          <PageHeader
            name={base.name}
            greeting={base.greeting}
            subtitle="Supplier Debt, Credit, and Delivery Management (GRN · Accounts Payable · Debit/Credit Notes · Aging & Loss Reports)"
          />
          <SupplierErpWorkspace
            erpState={supplierErpState}
            onChangeErpState={setSupplierErpState}
            products={products}
            onAdjustProductStock={handleAdjustProductStock}
            todayIso={todayLocal()}
            managerName={fullName}
            toast={showToast}
          />
        </>
      );
      case 'debts': return (
        <DebtsPage
          {...base}
          debts={debts}
          collectedPayments={collectedPayments}
          supplierErpState={supplierErpState}
          onCollect={onCollect}
          onOpenCreditStock={handleOpenCreditStock}
          onSwitchInvoiceTerm={handleSwitchInvoiceTerm}
          onPaySupplierInvoice={handlePaySupplierInvoice}
        />
      );
      case 'etims': return <EtimsPage {...base} sales={sales} onSubmit={onSubmitEtims} onSyncAll={onSyncAllEtims} />;
      case 'expenses': return <ExpensesPage {...base} expenses={expenses} onAddExpense={handleAddExpense} />;
      case 'intelligence': return (
        <IntelligencePage
          {...base}
          products={products}
          sales={sales}
          expenses={expenses}
          onDiscountProduct={handleDiscountProduct}
          onUpdatePrice={handleUpdatePrice}
          onRestockProduct={handleRestockProduct}
          openPOS={openPOS}
        />
      );
      case 'customers': return <CustomersPage key={`customers-${activeSearchQuery}`} {...base} customers={customers} initialQuery={activeSearchQuery} onAddCustomer={handleAddCustomer} />;
      case 'reports': return <ReportsPage {...base} sales={sales} products={products} expenses={expenses} />;
      case 'profile': return <ProfilePage key={profileKey} {...base} />;
      case 'verification': return <VerificationPage {...base} />;
      case 'settings': return <SettingsPage key={settingsKey} {...base} fullName={fullName} />;
    }
  };

  const activeRole = ROLES.find(r => r.key === 'agro')!;

  return (
    <div className="agro-dash">
      <aside id="agro-dashboard-navigation" className="sidebar">
        <Link href="/dashboard/agro-chemist" aria-label="Olerai Ranchly Agro-Vet dashboard" className="sidebar-logo">
          <BrandLogo theme="agro-chemist" size={44} subtitle="AGRO-VET WORKSPACE" />
        </Link>

        <div className="role-switch-wrap" ref={roleWrapRef}>
          <button className={`role-switch${roleMenuOpen ? ' open' : ''}`} type="button" aria-label={`Active role: ${activeRole.label}. Change role`} aria-haspopup="menu" aria-expanded={roleMenuOpen} title="Change role" onClick={() => setRoleMenuOpen(o => !o)}>
            <div className="rs-icon">{activeRole.icon}</div>
            <span className="role-switch-mobile-label">Role</span>
            <div className="rs-body">
              <div className="rs-label">Active Role</div>
              <div className="rs-name">{activeRole.label}</div>
            </div>
            <div className="rs-arrow">▾</div>
          </button>
          {roleMenuOpen && (
            <div className="role-menu" role="menu">
              {ROLES.map(r => (
                <Link key={r.key} href={r.href} role="menuitem" className={`role-item${r.key === 'agro' ? ' active' : ''}`} onClick={() => setRoleMenuOpen(false)}>
                  <div className="role-item-icon" style={{ background: r.bg }}>{r.icon}</div>
                  <div className="role-item-name">{r.label}</div>
                  {r.key === 'agro' && <div className="role-item-check">✓</div>}
                </Link>
              ))}
            </div>
          )}
        </div>

        {NAV.map(section => (
          <div key={section.group}>
            <div className="side-section">{section.group}</div>
            {section.items.map(item => {
              const isSignout = item.id === 'signout';
              const badge = navBadgeFor(item.id);
              return (
                <button key={item.id} className={`side-link${isSignout ? ' signout' : page === item.id ? ' active' : ''}`} type="button" onClick={isSignout ? handleLogout : () => go(item.id)} aria-label={item.label} aria-current={isSignout ? undefined : page === item.id ? 'page' : undefined} title={item.label} style={isSignout ? { color: '#d97706', borderColor: '#d97706' } : undefined}>
                  <span className="sl-icon">{item.icon}</span>
                  <span className="side-link-label">{item.label}</span>
                  <span className="side-link-mobile-label">{MOBILE_NAV_LABELS[item.id]}</span>
                  {badge && <span className={`sl-count${badge.gold ? ' gold' : ''}`}>{badge.value}</span>}
                </button>
              );
            })}
          </div>
        ))}

        <div className="side-footer">
          <div className="verif-pill">Business profile · {shopProfile.permit || 'Permit not set'}</div>
          <div className="side-email" title={email}>{email}</div>
          <button className="logout-btn" type="button" onClick={handleLogout}>Log Out</button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <div className="search-bar">
              <input
                type="text"
                value={search}
                onChange={e => {
                  setSearch(e.target.value);
                  if (!e.target.value.trim()) setActiveSearchQuery('');
                }}
                onKeyDown={e => { if (e.key === 'Enter' && search.trim()) handleGlobalSearch(search); }}
                placeholder="Search products, farmers, sales, receipts… (Enter)"
              />
            </div>
            <button
              className={`shop-status-pill${shopOpen ? '' : ' closed'}`}
              type="button"
              onClick={handleToggleShopOpen}
              aria-label={shopOpen ? 'Shop Open — click to close' : 'Shop Closed — click to open'}
              title={shopOpen ? 'Shop Open — click to close' : 'Shop Closed — click to open'}
            >
              <span className="shop-dot" />
              <span>{shopOpen ? 'Shop Open' : 'Shop Closed'}</span>
            </button>
          </div>
          <div className="topbar-right">
            <button
              className="icon-btn"
              type="button"
              title="Messages & inquiries"
              aria-label="Messages and inquiries"
              onClick={() => setHeaderPanel(current => (current === 'inquiries' ? null : 'inquiries'))}
            >
              💬{realInquiries.length > 0 && <span className="badge-num">{realInquiries.length}</span>}
            </button>
            <button
              className="icon-btn"
              type="button"
              title="Notifications"
              aria-label="Notifications"
              onClick={() => setHeaderPanel(current => (current === 'notifications' ? null : 'notifications'))}
            >
              🔔{alertCount > 0 && <span className="badge-num">{alertCount}</span>}
            </button>
            <button className="user-avatar-btn" type="button" title="Open settings" onClick={() => go('settings')}>{avatar}</button>
          </div>
        </header>

        <main className="content">
          {dataError && (
            <div role="alert" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 16, padding: '12px 16px', borderRadius: 10, border: '1px solid rgba(248, 113, 113, 0.45)', background: 'rgba(127, 29, 29, 0.2)', color: '#fecaca' }}>
              <span style={{ flex: '1 1 200px', minWidth: 0 }}>{dataError}</span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => hydrated ? setSaveRequest(n => n + 1) : retryLoad()}
              >
                {hydrated ? 'Retry save' : 'Retry load'}
              </button>
            </div>
          )}
          {savingData && <div role="status" style={{ marginBottom: 12, color: 'var(--text-muted)' }}>Saving changes to Supabase…</div>}
          {!hydrated
            ? dataError
              ? null
              : <div role="status">Loading your shop data from Supabase…</div>
            : renderPage()}
        </main>
      </div>

      {posOpen && (
        <PosModal
          products={products}
          customers={customers}
          defaultPaymentMethod={agroSettings.defaultPaymentMethod}
          onClose={() => setPosOpen(false)}
          onOpenAddProduct={() => { setPosOpen(false); setQuickModal('add-product'); }}
          onComplete={completeSale}
          toast={showToast}
        />
      )}
      {receipt && <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} toast={showToast} />}

      {(quickModal === 'add-stock' || quickModal === 'add-product') && (
        <AddStockModal
          products={products}
          supplierNames={supplierErpState.suppliers.map(s => s.name)}
          defaultMode={quickModal === 'add-product' ? 'new' : undefined}
          defaultPaymentClassification={defaultStockPaymentClass}
          defaultDeliveryFeeKsh={agroSettings.defaultDeliveryFeeKsh}
          initialProductId={restockProductId}
          initialImageFile={pendingSmartImageFile}
          onClose={() => {
            setRestockProductId(undefined);
            setPendingSmartImageFile(null);
            setDefaultStockPaymentClass('Cash');
            setQuickModal(null);
          }}
          onSave={handleAddStock}
        />
      )}
      {quickModal === 'record-debt' && (
        <RecordDebtModal
          debtors={customers.map(c => ({ id: c.id, name: c.name, phone: c.phone }))}
          debts={debts}
          onClose={() => setQuickModal(null)}
          onSave={handleRecordDebt}
        />
      )}
      {quickModal === 'new-invoice' && (
        <InvoiceModal
          products={products}
          buyers={customers.map(c => ({ id: c.id, name: c.name, phone: c.phone }))}
          nextNumber={String(nextReceiptSeq(sales))}
          onClose={() => setQuickModal(null)}
          onSave={handleNewInvoice}
        />
      )}

      {headerPanel && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setHeaderPanel(null); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-label={headerPanel === 'inquiries' ? 'Messages and inquiries' : 'Notifications'}>
            <button className="modal-close" type="button" onClick={() => setHeaderPanel(null)} aria-label="Close">✕</button>
            <h2>
              {headerPanel === 'inquiries'
                ? `💬 Messages & Inquiries (${realInquiries.length})`
                : `🔔 Notifications (${realNotifications.length})`}
            </h2>
            <p>
              {headerPanel === 'inquiries'
                ? 'Live inquiries and notes from real farmer orders.'
                : 'Live operational alerts derived from your recorded stock, sales, debts, and supplier ledger.'}
            </p>
            {headerPanel === 'inquiries' ? (
              realInquiries.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
                  {realInquiries.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => { setHeaderPanel(null); go(item.targetPage); }}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: 12,
                        borderRadius: 10,
                        background: 'var(--surface-2)',
                        border: '1px solid var(--border)',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                        <strong style={{ color: 'var(--text)', fontSize: '0.84rem' }}>{item.sender}</strong>
                        <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{item.time}</span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-mid)', marginTop: 4 }}>{item.preview}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 4 }}>{item.meta}</div>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon="💬"
                  title="No recorded activity"
                  subtitle="No farmer inquiries or messages recorded yet. Real order notes will appear here automatically."
                />
              )
            ) : realNotifications.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
                {realNotifications.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setHeaderPanel(null); go(item.targetPage); }}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: 12,
                      borderRadius: 10,
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10,
                    }}
                  >
                    <span style={{ fontSize: '1.1rem', flexShrink: 0 }}>{item.icon}</span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--text)' }}>{item.title}</div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 2 }}>{item.detail}</div>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState
                icon="🔔"
                title="No recorded activity"
                subtitle="No notifications recorded yet. Real alerts appear automatically for low stock, overdue debts, pending eTIMS, online orders, and supplier approvals."
              />
            )}
          </div>
        </div>
      )}

      <div className={`toast${toastState.show ? ' show' : ''}`} role="status" aria-live="polite">
        <span>{toastState.icon}</span><span>{toastState.msg}</span>
      </div>
    </div>
  );
}
