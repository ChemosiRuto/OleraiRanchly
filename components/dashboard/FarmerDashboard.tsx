'use client';

import { type FormEvent, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import BrandLogo from '@/components/brand/BrandLogo';
import DashboardFooter from './DashboardFooter';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Baby,
  Ban,
  Beaker,
  Beef,
  Bell,
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  CircleHelp,
  Clock,
  Coins,
  CreditCard,
  Download,
  Droplets,
  Egg,
  Eye,
  Flag,
  Globe,
  Handshake,
  HeartPulse,
  Home,
  Info,
  Leaf,
  LogOut,
  Mail,
  MapPin,
  Milk,
  Package,
  Palette,
  Pencil,
  Phone,
  Pill,
  Plus,
  RotateCcw,
  Ruler,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sprout,
  Stethoscope,
  Syringe,
  Trash2,
  TrendingUp,
  Truck,
  UserRound,
  Users,
  Wallet,
  Warehouse,
  Wheat,
  Wrench,
  X,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';
import { signOutAndRedirect } from '@/lib/authNavigation';
import { sanitizeImageUrl } from '@/lib/security';
import { useNotificationAck } from '@/lib/notificationAck';
import { useGpsWeather } from '@/hooks/useGpsWeather';
import AddAnimalDialog from '@/components/dashboard/AddAnimalDialog';
import LiveWeatherWidget from '@/components/dashboard/LiveWeatherWidget';
import MarketplaceImageLightbox, {
  type MarketplaceLightboxItem,
} from '@/components/dashboard/MarketplaceImageLightbox';
import {
  type Animal,
  AnimalDataError,
  type AnimalStatus,
  type NewAnimalInput,
  deleteMyAnimal,
  getAnimalPhotoSignedUrl,
  loadMyAnimals,
  updateMyAnimal,
} from '@/lib/animals';
import {
  type MedicineCategory,
  type MedicineRecord,
  type MilkRecord,
  RecordDataError,
  createMyMedicineRecord,
  createMyMilkRecordsBatch,
  deleteMyMilkRecord,
  loadMyMedicineRecords,
  loadMyMilkRecords,
  MEDICINE_CATEGORIES,
} from '@/lib/records';
import {
  type FarmExpenseEntry,
  type FarmerLocalLedgerState,
  FarmerLedgerError,
  type LedgerCloudSyncStatus,
  type LocalMilkEntry,
  type MergedMilkRecord,
  type MilkBuyerChannel,
  type OtherFarmIncomeEntry,
  deleteFarmExpenseFromSupabase,
  deleteOtherIncomeFromSupabase,
  formatKsh as formatLedgerKsh,
  getFarmerLocalLedgerSnapshot,
  getLocalIsoDate,
  getServerFarmerLocalLedgerSnapshot,
  isUuid,
  loadFarmerLedgerFromSupabase,
  mergeMilkRecordsWithLocal,
  roundLitres,
  roundMoney,
  saveFarmExpenseToSupabase,
  saveFarmerLocalLedger,
  saveMilkPricingToSupabase,
  saveOtherIncomeToSupabase,
  subscribeFarmerLocalLedger,
  syncPendingLocalLedgerToSupabase,
} from '@/lib/farmerExpensesAndMilk';
import AddMilkDialog from './AddMilkDialog';
import FarmerExpensesSection from './FarmerExpensesSection';
import {
  type ListingCategory,
  type MarketplaceListing,
  MarketplaceDataError,
  createMarketplaceListing,
  deleteMarketplaceListing,
  KENYA_COUNTIES,
  LISTING_CATEGORIES,
  loadMarketplaceListings,
  loadMyMarketplaceListings,
  updateMarketplaceListing,
} from '@/lib/marketplace';
import {
  type AgroShopPresence,
  type AgroStoreProduct,
  type OnlineAgroOrder,
  type OnlineOrderItem,
  type SmartImageDetectionResult,
  type SmartProductTemplate,
  SMART_PRODUCT_TEMPLATES,
  analyzeProductImageFile,
  loadAgroShopPresenceFromSupabase,
  loadMyFarmerAgroOrders,
  mapAgroCategoryToListingCategory,
  placeOnlineAgroOrder,
  rememberSmartProductPrice,
  subscribeAgroCommerce,
  subscribeToAgroPresence,
  subscribeToMyFarmerAgroOrders,
  switchDetectedTemplate,
  toAgroStoreProductFromListing,
  upsertFarmerPresenceToSupabase,
} from '@/lib/agroCommerce';
import {
  type VeterinarianProfile,
  VeterinarianDirectoryError,
  loadAvailableVeterinarians,
} from '@/lib/veterinarianDirectory';
import FarmerBookVetModal from './FarmerBookVetModal';
import FarmerCommunitySection from './FarmerCommunitySection';
import FarmerFinanceSection, { type FinanceTab } from './FarmerFinanceSection';
import { extractFirstName } from '@/lib/userDisplayName';
import {
  UGC_REPORT_REASONS,
  blockUserIdentifier,
  loadBlockedIdentifiers,
  submitContentReport,
} from '@/lib/ugcModeration';
import {
  DEFAULT_FARMER_SETTINGS,
  FarmerAccountError,
  type FarmerProfileData,
  type MilkChartPeriod,
  compressFarmerPhoto,
  loadFarmerAccountFromSupabase,
  saveFarmerMilkPeriodToSupabase,
  saveFarmerProfilePhotoToSupabase,
  saveFarmerProfileToSupabase,
  saveFarmerSettingsToSupabase,
} from '@/lib/farmerProfileSettings';
import {
  type WeeklyFarmReport,
  WeeklyReportError,
  loadMyWeeklyReports,
  sendOrSaveWeeklyReport,
} from '@/lib/farmReports';
import {
  type PaidVeterinarianProfile,
  type VetAppointmentBookingDraft,
  type VetBookingSlot,
  createFarmerVetBooking,
  getServerPaidVeterinariansSnapshot,
  getServerVetBookingSlotsSnapshot,
  getServerVetBookingsSnapshot,
  loadPaidVeterinarians,
  loadVetBookingSlots,
  loadVetBookings,
  subscribePaidVeterinarians,
  subscribeVetBookingSlots,
  subscribeVetBookings,
  updateVetBookingStatus,
} from '@/lib/vetBookings';
import RoleSwitcher from './RoleSwitcher';

type DashboardSection = 'overview' | 'livestock' | 'expenses' | 'marketplace' | 'vet' | 'finance' | 'analytics' | 'community' | 'profile' | 'settings' | 'signout';
type ListingSort = 'random' | 'newest' | 'price-asc' | 'price-desc';
type DialogState =
  | { kind: 'animal-details'; animalId: string }
  | { kind: 'delete-confirm'; animal: Animal }
  | { kind: 'add-milk'; animalId?: string }
  | { kind: 'add-medicine'; animalId?: string }
  | { kind: 'post-listing'; initialImageFile?: File; listingToEdit?: MarketplaceListing }
  | { kind: 'listing-details'; listingId: string }
  | null;

type FarmerDashboardProps = {
  email: string;
  initialFirstName?: string;
  initialFullName?: string;
};

const navigation: { group: string; items: { id: DashboardSection; label: string; mobileLabel: string; icon: LucideIcon }[] }[] = [
  { group: 'Farm', items: [
    { id: 'overview', label: 'Overview', mobileLabel: 'Overview', icon: Activity },
    { id: 'livestock', label: 'My livestock', mobileLabel: 'Herd', icon: Beef },
    { id: 'expenses', label: 'Expenses & profit', mobileLabel: 'Expenses', icon: Wallet },
    { id: 'marketplace', label: 'Marketplace', mobileLabel: 'Market', icon: ShoppingBag },
  ] },
  { group: 'Services', items: [
    { id: 'vet', label: 'Vet & advisory', mobileLabel: 'Vet', icon: Stethoscope },
    { id: 'finance', label: 'Finance & cover', mobileLabel: 'Finance', icon: CreditCard },
    { id: 'analytics', label: 'Farm insights', mobileLabel: 'Insights', icon: TrendingUp },
    { id: 'community', label: 'Community', mobileLabel: 'Forum', icon: Users },
  ] },
  { group: 'Account', items: [
    { id: 'profile', label: 'My profile', mobileLabel: 'Profile', icon: UserRound },
    { id: 'settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
    { id: 'signout', label: 'Sign out', mobileLabel: 'Sign out', icon: LogOut },
  ] },
];

const marketTabs = ['All', ...LISTING_CATEGORIES];
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function shuffleItems<T>(items: T[]): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function lastSevenDays(): { iso: string; label: string; isToday: boolean }[] {
  const days: { iso: string; label: string; isToday: boolean }[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    days.push({
      iso: date.toISOString().split('T')[0],
      label: WEEKDAY_SHORT[date.getDay()],
      isToday: offset === 0,
    });
  }
  return days;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type MilkBucket = { label: string; iso: string; value: number; current: boolean };

function milkBucketLabel(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function buildMilkBuckets(period: 'daily' | 'weekly' | 'monthly' | 'yearly', milkByDate: Map<string, number>, now: Date): MilkBucket[] {
  if (period === 'daily') {
    const buckets: MilkBucket[] = [];
    for (let offset = 13; offset >= 0; offset--) {
      const date = new Date(now);
      date.setDate(date.getDate() - offset);
      const iso = date.toISOString().split('T')[0];
      buckets.push({ label: String(date.getDate()), iso, value: milkByDate.get(iso) ?? 0, current: offset === 0 });
    }
    return buckets;
  }
  if (period === 'weekly') {
    const buckets: MilkBucket[] = [];
    for (let offset = 8; offset >= 1; offset--) {
      const end = new Date(now);
      end.setDate(end.getDate() - (offset - 1) * 7);
      const start = new Date(end);
      start.setDate(start.getDate() - 6);
      const endIso = end.toISOString().split('T')[0];
      const startIso = start.toISOString().split('T')[0];
      let value = 0;
      for (const [iso, litres] of milkByDate) if (iso >= startIso && iso <= endIso) value += litres;
      buckets.push({ label: milkBucketLabel(startIso), iso: endIso, value, current: offset === 1 });
    }
    return buckets;
  }
  if (period === 'monthly') {
    const buckets: MilkBucket[] = [];
    const cursor = new Date(now.getFullYear(), now.getMonth(), 1);
    for (let offset = 11; offset >= 0; offset--) {
      const date = new Date(cursor.getFullYear(), cursor.getMonth() - offset, 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      let value = 0;
      for (const [iso, litres] of milkByDate) if (iso.startsWith(key)) value += litres;
      buckets.push({ label: MONTH_SHORT[date.getMonth()], iso: key, value, current: offset === 0 });
    }
    return buckets;
  }
  const buckets: MilkBucket[] = [];
  const currentYear = now.getFullYear();
  for (let offset = 4; offset >= 0; offset--) {
    const year = currentYear - offset;
    const key = String(year);
    let value = 0;
    for (const [iso, litres] of milkByDate) if (iso.startsWith(key)) value += litres;
    buckets.push({ label: key, iso: key, value, current: offset === 0 });
  }
  return buckets;
}

function downloadCsv(filename: string, header: string[], rows: string[][]) {
  const csv = [header.join(','), ...rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function MilkAreaChart({ buckets }: { buckets: MilkBucket[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const width = 720;
  const height = 205;
  const padX = 30;
  const padY = 20;
  const n = buckets.length;
  const maxValue = Math.max(...buckets.map((bucket) => bucket.value), 1);
  const ceiling = Math.max(maxValue * 1.15, 1);
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const stepX = n > 1 ? innerW / (n - 1) : 0;

  const pts = buckets.map((bucket, i) => ({
    x: padX + i * stepX,
    y: padY + innerH - (bucket.value / ceiling) * innerH,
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

  const areaPath = linePath && pts[0] ? `${linePath} L ${pts[n - 1].x.toFixed(1)} ${padY + innerH} L ${pts[0].x.toFixed(1)} ${padY + innerH} Z` : '';

  const tooltipLabel = (bucket: MilkBucket) =>
    /^\d{4}$/.test(bucket.iso)
      ? bucket.iso
      : /^\d{4}-\d{2}$/.test(bucket.iso)
        ? `${MONTH_SHORT[Number(bucket.iso.split('-')[1]) - 1]} ${bucket.iso.split('-')[0]}`
        : milkBucketLabel(bucket.iso);

  const handleSelectAtClientX = (clientX: number) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || n === 0) return;
    const fraction = (clientX - rect.left) / rect.width;
    setHover(Math.max(0, Math.min(n - 1, Math.round(fraction * (n - 1)))));
  };

  const handleMove = (e: React.MouseEvent) => handleSelectAtClientX(e.clientX);

  const hoverBucket = hover !== null ? buckets[hover] : null;
  const lastPoint = pts[n - 1];
  const xLabelIdx = n > 1 ? [0, Math.floor(n / 2), n - 1] : [0];

  return (
    <div>
      <div
        ref={ref}
        className="relative select-none"
        onMouseMove={handleMove}
        onClick={(e) => handleSelectAtClientX(e.clientX)}
        onTouchStart={(e) => {
          if (e.touches[0]) handleSelectAtClientX(e.touches[0].clientX);
        }}
        onMouseLeave={() => setHover(null)}
      >
        <svg viewBox={`0 0 ${width} ${height - 16}`} preserveAspectRatio="none" className="block h-36 w-full sm:h-48" role="img" aria-label="Milk production trend">
          <defs>
            <linearGradient id="milk-area-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34D399" stopOpacity="0.32" />
              <stop offset="60%" stopColor="#0EA5E9" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="milk-area-line" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0EA5E9" />
              <stop offset="45%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#6EE7B7" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75, 1].map((t) => {
            const y = padY + innerH - t * innerH;
            return (
              <line key={t} x1={padX} x2={width - padX} y1={y} y2={y} stroke="#24372D" strokeDasharray="3 5" strokeOpacity="0.55" />
            );
          })}

          <line x1={padX} x2={width - padX} y1={padY + innerH} y2={padY + innerH} stroke="#2A4033" strokeWidth="1" />

          {linePath && <path d={linePath} fill="none" stroke="url(#milk-area-line)" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="milk-area-line" />}
          {areaPath && <path d={areaPath} fill="url(#milk-area-fill)" />}

          {lastPoint && (
            <g>
              <circle cx={lastPoint.x} cy={lastPoint.y} r="3.5" fill="#6EE7B7" />
              <circle cx={lastPoint.x} cy={lastPoint.y} r="6.5" fill="none" stroke="#6EE7B7" strokeWidth="1.5" className="milk-pulse" />
            </g>
          )}

          {hover !== null && pts[hover] && (
            <g>
              <line x1={pts[hover].x} x2={pts[hover].x} y1={pts[hover].y} y2={padY + innerH} stroke="#34D399" strokeDasharray="2 3" strokeOpacity="0.8" />
              <circle cx={pts[hover].x} cy={pts[hover].y} r="4" fill="#0B1511" stroke="#6EE7B7" strokeWidth="2" />
            </g>
          )}
        </svg>

        <div className="mt-1.5 flex items-center justify-between gap-2 px-1 text-[10px]">
          {xLabelIdx.map((i) => (
            <span key={`${i}-${buckets[i]?.iso}`} className={`truncate font-mono ${buckets[i]?.current ? 'font-bold text-[#6EE7B7]' : 'text-[#829189]'}`}>
              {buckets[i]?.label}
            </span>
          ))}
        </div>

        {hoverBucket && hover !== null && pts[hover] && (
          <div
            className="pointer-events-none absolute top-2 -translate-x-1/2 whitespace-nowrap rounded-md border border-[#2A4033] bg-[#0B1511]/95 px-2.5 py-1.5 text-center shadow-lg shadow-black/50"
            style={{ left: `${Math.min(82, Math.max(18, (pts[hover].x / width) * 100))}%` }}
          >
            <p className="font-mono text-[11px] font-bold text-[#6EE7B7]">{hoverBucket.value.toLocaleString('en-KE')} L</p>
            <p className="text-[8.5px] text-[#829189]">{tooltipLabel(hoverBucket)}</p>
          </div>
        )}
      </div>
    </div>
  );
}

const dateToday = getLocalIsoDate();

function formatKsh(value: number) {
  return `KSh ${value.toLocaleString('en-KE')}`;
}

function listingCategoryIcon(category: ListingCategory) {
  switch (category) {
    case 'Livestock': return <Beef className="size-4" />;
    case 'Feed': return <Wheat className="size-4" />;
    case 'Supplements': return <Leaf className="size-4" />;
    case 'Equipment': return <Wrench className="size-4" />;
    case 'Medicines': return <Syringe className="size-4" />;
    case 'Produce': return <Egg className="size-4" />;
    case 'Transport': return <Truck className="size-4" />;
    case 'Services': return <Handshake className="size-4" />;
    default: return <Package className="size-4" />;
  }
}

function listingCategoryTone(category: ListingCategory) {
  switch (category) {
    case 'Livestock': return 'border-[#34D399]/25 bg-[#34D399]/10 text-[#6EE7B7]';
    case 'Feed': return 'border-[#FBBF24]/25 bg-[#FBBF24]/10 text-[#FCD34D]';
    case 'Supplements': return 'border-[#67E8F9]/25 bg-[#67E8F9]/10 text-[#67E8F9]';
    case 'Equipment': return 'border-[#C084FC]/25 bg-[#C084FC]/10 text-[#D8B4FE]';
    case 'Medicines': return 'border-[#FB7185]/25 bg-[#FB7185]/10 text-[#FDA4AF]';
    case 'Produce': return 'border-[#FCD34D]/25 bg-[#FCD34D]/10 text-[#FDE68A]';
    case 'Transport': return 'border-[#60A5FA]/25 bg-[#60A5FA]/10 text-[#93C5FD]';
    case 'Services': return 'border-[#F9A8D4]/25 bg-[#F9A8D4]/10 text-[#FBCFE8]';
    default: return 'border-[#9AA9A0]/25 bg-[#9AA9A0]/10 text-[#C4D0C9]';
  }
}

type ListingAttrField = { key: string; label: string; options?: string[]; placeholder?: string };

const LISTING_ATTR_FIELDS: Record<ListingCategory, ListingAttrField[]> = {
  Livestock: [
    { key: 'animal_type', label: 'Animal type', options: ['Cattle', 'Goat', 'Sheep', 'Pig', 'Poultry', 'Other livestock'] },
    { key: 'health_status', label: 'Health status', options: ['Healthy', 'Lactating', 'Pregnant', 'On heat', 'Brucellosis tested', 'Under treatment'] },
    { key: 'breed', label: 'Breed', placeholder: 'e.g. Friesian, Boer goat' },
    { key: 'age', label: 'Age', placeholder: 'e.g. 18 months' },
    { key: 'weight_kg', label: 'Weight (kg)', placeholder: 'e.g. 320' },
  ],
  Feed: [
    { key: 'feed_type', label: 'Feed type', options: ['Dairy meal', 'Calf pellets', 'Chick mash', 'Layers mash', 'Fodder', 'Hay', 'Silage', 'Mineral salt', 'Salt lick', 'Other'] },
    { key: 'brand', label: 'Brand / producer', placeholder: 'e.g. Unga, Bomet Feeds' },
    { key: 'packaging', label: 'Packaging', options: ['50 kg bag', '25 kg bag', '10 kg bag', 'Bale', 'Loose / per kg', 'Carton'] },
  ],
  Supplements: [
    { key: 'form', label: 'Form', options: ['Powder', 'Boluses', 'Mineral blocks', 'Liquid', 'Tablets', 'Injectable'] },
    { key: 'brand', label: 'Brand', placeholder: 'e.g. Maclick, Animax' },
    { key: 'target', label: 'Recommended for', options: ['Cattle', 'Goats', 'Sheep', 'Poultry', 'Pigs', 'All livestock'] },
  ],
  Equipment: [
    { key: 'equipment_type', label: 'Equipment type', options: ['Milking machine', 'Sprayer', 'Watering system', 'Hand tools', 'Incubator', 'Cattle crush', 'Tractor & implements', 'Other'] },
    { key: 'condition', label: 'Condition', options: ['New', 'Nearly new', 'Good used', 'For parts'] },
    { key: 'brand', label: 'Brand / model', placeholder: 'e.g. FarmTech 2000' },
  ],
  Medicines: [
    { key: 'product_type', label: 'Product type', options: ['Antibiotic', 'Dewormer', 'Vaccine', 'Vitamin / tonic', 'Antiseptic', 'Tick control', 'Fly control', 'Other'] },
    { key: 'form', label: 'Form', options: ['Injectable', 'Oral drench', 'Bolus', 'Powder', 'Spray', 'Pour-on'] },
    { key: 'package', label: 'Package size', placeholder: 'e.g. 100 ml vial, 250 g sachet' },
  ],
  Produce: [
    { key: 'produce_type', label: 'Produce type', options: ['Milk', 'Eggs', 'Honey', 'Meat', 'Manure', 'Vegetables', 'Fruits', 'Other'] },
    { key: 'quality', label: 'Quality', options: ['Fresh', 'Organic', 'Farm gate', 'Grade A', 'Grade B', 'Bulk'] },
    { key: 'quantity', label: 'Quantity on offer', placeholder: 'e.g. 20 litres, 30 crates, 2 tons' },
  ],
  Transport: [
    { key: 'vehicle', label: 'Vehicle type', options: ['Pickup truck', 'Lorry', 'Motorbike', 'Tractor & trailer', 'Van'] },
    { key: 'capacity', label: 'Load capacity', placeholder: 'e.g. 2 tons' },
    { key: 'route', label: 'Serving area', placeholder: 'e.g. Bomet to Nakuru corridor' },
  ],
  Services: [
    { key: 'service_type', label: 'Service', options: ['Veterinary', 'Artificial insemination', 'Farm labour', 'Fencing', 'Land preparation', 'Hoof care / hoof trimming', 'Shearing', 'Feed consultancy'] },
    { key: 'experience', label: 'Experience', placeholder: 'e.g. 5 years' },
    { key: 'availability', label: 'Availability', placeholder: 'e.g. Weekdays, weekends' },
  ],
  Other: [],
};

function listingSummary(listing: MarketplaceListing) {
  const attrs = listing.attributes ?? {};
  const parts = (() => {
    switch (listing.category) {
      case 'Livestock': return [attrs.health_status, attrs.breed, attrs.age];
      case 'Feed': return [attrs.feed_type, attrs.packaging];
      case 'Supplements': return [attrs.form, attrs.target];
      case 'Equipment': return [attrs.condition, attrs.brand];
      case 'Medicines': return [attrs.product_type, attrs.form, attrs.package];
      case 'Produce': return [attrs.produce_type, attrs.quality, attrs.quantity];
      case 'Transport': return [attrs.vehicle, attrs.capacity];
      case 'Services': return [attrs.service_type, attrs.experience];
      default: return [];
    }
  })();
  const text = parts.filter(Boolean).join(' · ');
  return text || (listing.description ? `${listing.description.split('.')[0]}.` : 'No extra details');
}

function getStatusStyle(status: AnimalStatus) {
  if (status === 'Healthy') return 'border-[#34D399]/25 bg-[#34D399]/10 text-[#6EE7B7]';
  if (status === 'Due soon') return 'border-[#FBBF24]/25 bg-[#FBBF24]/10 text-[#FCD34D]';
  return 'border-[#FB7185]/25 bg-[#FB7185]/10 text-[#FDA4AF]';
}

function SectionHeading({ eyebrow, title, description, action, compactMobile = false, prominentMobile = false }: { eyebrow: string; title: string; description?: string; action?: React.ReactNode; compactMobile?: boolean; prominentMobile?: boolean }) {
  return (
    <div className={`flex flex-col justify-between sm:flex-row sm:items-end ${compactMobile ? 'mb-3 gap-2 md:mb-6 md:gap-4' : 'mb-6 gap-4'}`}>
      <div className="min-w-0">
        <p className={`font-bold tracking-[0.18em] text-[#34D399] ${prominentMobile ? 'text-[11px]' : 'text-[10px]'} ${compactMobile ? 'mb-1 md:mb-2' : 'mb-2'}`}>{eyebrow}</p>
        <h1 className={`break-words font-bold leading-tight text-[#F0F5F2] ${compactMobile ? `${prominentMobile ? 'text-[22px]' : 'text-xl'} md:text-3xl` : 'text-2xl sm:text-3xl'}`}>{title}</h1>
        {description && <p className={`max-w-2xl text-sm leading-relaxed text-[#9AA9A0] ${compactMobile ? prominentMobile ? 'mt-1 text-[10px] leading-snug md:mt-2 md:text-sm' : 'mt-2 hidden md:block' : 'mt-2'}`}>{description}</p>}
      </div>
      {action}
    </div>
  );
}

function Panel({ title, icon: Icon, action, children, className = '' }: { title: string; icon: LucideIcon; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-lg border border-[#24372D] bg-[#111D18] p-3 sm:p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <h2 className="flex min-w-0 items-center gap-2 text-sm font-bold text-[#E7EFEA]"><Icon aria-hidden="true" className="size-4 shrink-0 text-[#34D399]" /><span className="min-w-0 break-words">{title}</span></h2>
        {action}
      </div>
      {children}
    </section>
  );
}

type ActivityEvent = { key: string; icon: LucideIcon; tone: string; title: string; time: string; badge?: string };

function formatRelativeTime(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  if (!Number.isFinite(diffMs) || diffMs < 0) return '';
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString(
    'en-GB',
    diffDays >= 365 ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' }
  );
}

function recentActivityEvents(
  animals: Animal[],
  milkRecords: MilkRecord[],
  medicineRecords: MedicineRecord[],
): ActivityEvent[] {
  const events: { at: number; event: ActivityEvent }[] = [];
  const animalNames = new Map(animals.map((animal) => [animal.id, animal]));

  for (const animal of animals) {
    const createdAt = new Date(animal.createdAt).getTime();
    const updatedAt = new Date(animal.updatedAt).getTime();
    const baseTime = Number.isFinite(createdAt) ? createdAt : 0;

    if (Number.isFinite(createdAt)) {
      events.push({
        at: createdAt,
        event: {
          key: `${animal.id}-added`,
          icon: Beef,
          tone: 'border-[#34D399]/25 bg-[#34D399]/10 text-[#6EE7B7]',
          title: `Added ${animal.name} (${animal.tagNumber}) to your herd`,
          time: formatRelativeTime(createdAt),
        },
      });
    }

    if (Number.isFinite(updatedAt) && updatedAt - baseTime > 60_000) {
      events.push({
        at: updatedAt,
        event: {
          key: `${animal.id}-updated`,
          icon: Activity,
          tone: 'border-[#67E8F9]/25 bg-[#67E8F9]/10 text-[#67E8F9]',
          title: `Updated ${animal.name} (${animal.tagNumber})`,
          time: formatRelativeTime(updatedAt),
        },
      });
    }
  }

  for (const record of milkRecords) {
    const at = new Date(record.createdAt).getTime();
    const animal = animalNames.get(record.animalId);
    const sessionTag = record.session && record.session !== 'Any' ? ` (${record.session})` : '';
    const valueTag =
      typeof record.totalRevenueKsh === 'number' && record.totalRevenueKsh > 0
        ? ` · ${formatLedgerKsh(record.totalRevenueKsh)}`
        : '';
    events.push({
      at,
      event: {
        key: `milk-${record.id}`,
        icon: Milk,
        tone: 'border-[#22D3EE]/25 bg-[#22D3EE]/10 text-[#67E8F9]',
        title: `Logged ${record.amountLitres} L${sessionTag} from ${animal ? animal.name : 'an animal'}${valueTag}`,
        time: formatRelativeTime(at),
      },
    });
  }

  for (const record of medicineRecords) {
    const at = new Date(record.createdAt).getTime();
    const animal = animalNames.get(record.animalId);
    events.push({
      at,
      event: {
        key: `medicine-${record.id}`,
        icon: Pill,
        tone: 'border-[#FB7185]/25 bg-[#FB7185]/10 text-[#FDA4AF]',
        title: `Gave ${record.medicineName} to ${animal ? animal.name : 'an animal'}`,
        time: formatRelativeTime(at),
      },
    });
  }

  events.sort((a, b) => b.at - a.at);
  return events.slice(0, 5).map((entry) => entry.event);
}

function RecentActivity({
  animals,
  milkRecords,
  medicineRecords,
}: {
  animals: Animal[];
  milkRecords: MilkRecord[];
  medicineRecords: MedicineRecord[];
}) {
  const events = recentActivityEvents(animals, milkRecords, medicineRecords);

  if (events.length === 0) {
    return <EmptyState title="No recorded activity" note="No recorded activity yet. Add an animal, log milk, or record medicine to see entries here." />;
  }

  return (
    <div className="divide-y divide-[#24372D]">
      {events.map((item) => (
        <div key={item.key} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          <span className={`flex size-9 shrink-0 items-center justify-center rounded-md border ${item.tone}`}>
            <item.icon aria-hidden="true" className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#E7EFEA]">{item.title}</p>
            <p className="mt-0.5 text-[10px] text-[#829189]">{item.time}</p>
          </div>
          {item.badge && (
            <span className="shrink-0 rounded-full border border-[#24372D] bg-[#0B1511] px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-[#718178]">
              {item.badge}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

export default function FarmerDashboard({
  email,
  initialFirstName,
  initialFullName,
}: FarmerDashboardProps) {
  const [activeSection, setActiveSection] = useState<DashboardSection>('overview');
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [animalsLoading, setAnimalsLoading] = useState(true);
  const [animalsError, setAnimalsError] = useState('');
  const [animalLoadAttempt, setAnimalLoadAttempt] = useState(0);
  const [addAnimalOpen, setAddAnimalOpen] = useState(false);
  const [animalToEdit, setAnimalToEdit] = useState<Animal | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [marketListings, setMarketListings] = useState<MarketplaceListing[]>([]);
  const [myListings, setMyListings] = useState<MarketplaceListing[]>([]);
  const [marketLoading, setMarketLoading] = useState(true);
  const [marketError, setMarketError] = useState('');
  const [marketLoadAttempt, setMarketLoadAttempt] = useState(0);
  const [veterinarians, setVeterinarians] = useState<VeterinarianProfile[]>([]);
  const [veterinariansLoading, setVeterinariansLoading] = useState(false);
  const [veterinariansError, setVeterinariansError] = useState('');
  const [veterinarianLoadAttempt, setVeterinarianLoadAttempt] = useState(0);
  const [slotToBook, setSlotToBook] = useState<VetBookingSlot | null>(null);
  const [vetToBook, setVetToBook] = useState<PaidVeterinarianProfile | null>(null);
  const paidVeterinarians = useSyncExternalStore(
    subscribePaidVeterinarians,
    loadPaidVeterinarians,
    getServerPaidVeterinariansSnapshot,
  );
  const vetBookingSlots = useSyncExternalStore(
    subscribeVetBookingSlots,
    loadVetBookingSlots,
    getServerVetBookingSlotsSnapshot,
  );
  const allVetBookings = useSyncExternalStore(
    subscribeVetBookings,
    loadVetBookings,
    getServerVetBookingsSnapshot,
  );
  const [marketSearch, setMarketSearch] = useState('');
  const [search, setSearch] = useState('');
  const [speciesFilter, setSpeciesFilter] = useState('All species');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [marketFilter, setMarketFilter] = useState('All');
  const [countyFilter, setCountyFilter] = useState('All counties');
  const [listingSort, setListingSort] = useState<ListingSort>('random');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [toast, setToast] = useState('');
  const [milkRecords, setMilkRecords] = useState<MilkRecord[]>([]);
  const localLedger = useSyncExternalStore(
    subscribeFarmerLocalLedger,
    () => getFarmerLocalLedgerSnapshot(email),
    getServerFarmerLocalLedgerSnapshot,
  );
  const [ledgerSyncStatus, setLedgerSyncStatus] = useState<LedgerCloudSyncStatus>('syncing');
  const [medicineRecords, setMedicineRecords] = useState<MedicineRecord[]>([]);
  const [recordsError, setRecordsError] = useState('');
  const [profileName, setProfileName] = useState(
    initialFullName?.trim() || initialFirstName?.trim() || extractFirstName([], email, 'Farmer'),
  );
  const [farmLocation, setFarmLocation] = useState('');
  const gpsWeather = useGpsWeather();
  const [farmName, setFarmName] = useState('Olerai Ranch');
  const [profilePhone, setProfilePhone] = useState('');
  const [primarySpecies, setPrimarySpecies] = useState('Cattle');
  const [profileBio, setProfileBio] = useState('');
  const [farmType, setFarmType] = useState<'Ranch' | 'Small-scale'>('Ranch');
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [farmAcreage, setFarmAcreage] = useState('');
  const [paddockCount, setPaddockCount] = useState('');
  const [farmingExperience, setFarmingExperience] = useState('');
  const [farmDescription, setFarmDescription] = useState('');
  const [notifications, setNotifications] = useState(DEFAULT_FARMER_SETTINGS.notifications);
  const [language, setLanguage] = useState(DEFAULT_FARMER_SETTINGS.language);
  const [currency, setCurrency] = useState(DEFAULT_FARMER_SETTINGS.currency);
  const [units, setUnits] = useState(DEFAULT_FARMER_SETTINGS.units);
  const [appearance, setAppearance] = useState<{ density: 'Comfortable' | 'Compact'; reduceMotion: boolean }>(DEFAULT_FARMER_SETTINGS.appearance);
  const [privacy, setPrivacy] = useState(DEFAULT_FARMER_SETTINGS.privacy);
  const [dataSharing, setDataSharing] = useState(DEFAULT_FARMER_SETTINGS.dataSharing);
  const [accountLoadAttempt, setAccountLoadAttempt] = useState(0);
  const [accountLoading, setAccountLoading] = useState(true);
  const [accountSyncError, setAccountSyncError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [financeTabRequest, setFinanceTabRequest] = useState<{ tab: FinanceTab; seq: number }>({
    tab: 'overview',
    seq: 0,
  });
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [milkPeriod, setMilkPeriod] = useState<MilkChartPeriod>(DEFAULT_FARMER_SETTINGS.milkChartPeriod);
  const [weeklyReports, setWeeklyReports] = useState<WeeklyFarmReport[]>([]);
  const [weeklyReportBusy, setWeeklyReportBusy] = useState(false);
  const [weeklyReportsError, setWeeklyReportsError] = useState('');
  // Live Agro-Chemist Online Storefront & Cart state
  const [agroProducts, setAgroProducts] = useState<AgroStoreProduct[]>([]);
  const [onlineOrders, setOnlineOrders] = useState<OnlineAgroOrder[]>([]);
  const [agroShopPresence, setAgroShopPresence] = useState<AgroShopPresence | null>(null);
  const [agroCart, setAgroCart] = useState<Record<string, number>>({});
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [activeOrderReceipt, setActiveOrderReceipt] = useState<OnlineAgroOrder | null>(null);
  const [storeSourceFilter, setStoreSourceFilter] = useState<'all' | 'agro-store' | 'community'>('all');
  const [marketplaceLightbox, setMarketplaceLightbox] = useState<{
    items: MarketplaceLightboxItem[];
    index: number;
  } | null>(null);
  const [blockedIdentifiers, setBlockedIdentifiers] = useState<string[]>([]);
  const mergedMilkRecords = useMemo(
    () =>
      mergeMilkRecordsWithLocal(
        milkRecords,
        localLedger.localMilkEntries,
        localLedger.pricing.defaultPricePerLitreKsh,
        localLedger.pricing.defaultBuyerChannel,
      ),
    [
      milkRecords,
      localLedger.localMilkEntries,
      localLedger.pricing.defaultPricePerLitreKsh,
      localLedger.pricing.defaultBuyerChannel,
    ],
  );
  const displayName = extractFirstName([profileName, initialFirstName], email, 'Farmer');
  const milkToday = roundLitres(
    mergedMilkRecords
      .filter((record) => record.recordedOn === dateToday)
      .reduce((total, record) => total + record.amountLitres, 0),
  );
  const milkTodayValueKsh = roundMoney(
    mergedMilkRecords
      .filter((record) => record.recordedOn === dateToday)
      .reduce((total, record) => total + record.totalRevenueKsh, 0),
  );
  const healthyCount = animals.filter(animal => animal.status === 'Healthy').length;
  const attentionCount = animals.filter(animal => animal.status !== 'Healthy').length;
  const healthyPercent = animals.length ? (healthyCount / animals.length) * 100 : 0;
  const visibleAnimals = animals.filter(animal => {
    const matchesSearch = `${animal.tagNumber} ${animal.name} ${animal.species} ${animal.breed} ${animal.purpose}`.toLowerCase().includes(search.toLowerCase());
    const matchesSpecies = speciesFilter === 'All species' || animal.species === speciesFilter;
    const matchesStatus = statusFilter === 'All statuses' || animal.status === statusFilter;
    return matchesSearch && matchesSpecies && matchesStatus;
  });
  const myVetBookings = allVetBookings.filter(
    (b) => !b.farmerEmail || b.farmerEmail.toLowerCase() === email.toLowerCase(),
  );

  const farmerNotifications = (() => {
    const items: Array<{
      id: string;
      title: string;
      detail: string;
      time: string;
      section: DashboardSection;
      tone: string;
    }> = [];

    for (const animal of animals) {
      if (animal.status !== 'Healthy') {
        items.push({
          id: `animal-status-${animal.id}`,
          title: `${animal.name} (${animal.tagNumber}) · ${animal.status}`,
          detail: `${animal.species} · ${animal.breed}`,
          time: formatRelativeTime(new Date(animal.updatedAt || animal.createdAt).getTime()),
          section: 'livestock',
          tone: 'border-[#FBBF24]/30 bg-[#FBBF24]/10 text-[#FCD34D]',
        });
      }
    }

    if (notifications.vaccination) {
      const animalMap = new Map(animals.map((a) => [a.id, a]));
      for (const record of medicineRecords) {
        if (record.nextDueDate && record.nextDueDate <= dateToday) {
          const animal = animalMap.get(record.animalId);
          items.push({
            id: `med-due-${record.id}`,
            title: `${record.medicineName} follow-up due`,
            detail: `${animal ? `${animal.name} (${animal.tagNumber})` : 'Herd animal'} · Due ${record.nextDueDate}`,
            time: record.nextDueDate,
            section: 'livestock',
            tone: 'border-[#FB7185]/30 bg-[#FB7185]/10 text-[#FDA4AF]',
          });
        }
      }
    }

    if (notifications.market) {
      for (const order of onlineOrders) {
        if (order.status !== 'Delivered') {
          items.push({
            id: `order-${order.id}`,
            title: `Agro-Vet order ${order.id} · ${order.status}`,
            detail: `${order.shopName} · KSh ${order.total.toLocaleString('en-KE')}`,
            time: order.dateIso,
            section: 'marketplace',
            tone: 'border-[#34D399]/30 bg-[#34D399]/10 text-[#6EE7B7]',
          });
        }
      }
    }

    for (const booking of myVetBookings) {
      if (booking.status === 'pending' || booking.status === 'confirmed') {
        items.push({
          id: `booking-${booking.id}`,
          title: `Vet booking ${booking.status} · ${booking.vetName}`,
          detail: `${booking.patient} · ${booking.date} ${booking.time}`,
          time: booking.date,
          section: 'vet',
          tone: 'border-[#22D3EE]/30 bg-[#22D3EE]/10 text-[#67E8F9]',
        });
      }
    }

    return items;
  })();

  const { ackedIds: ackedFarmerNotifIds, acknowledge: acknowledgeFarmerNotifs } = useNotificationAck(`farmer-notif:${email}`);
  const ackedFarmerNotifSet = new Set(ackedFarmerNotifIds);
  const unreadFarmerNotifCount = farmerNotifications.filter((n) => !ackedFarmerNotifSet.has(n.id)).length;

  const activeAnimal = dialog?.kind === 'animal-details'
    ? animals.find(animal => animal.id === dialog.animalId)
    : undefined;
  const activeListing = dialog?.kind === 'listing-details'
    ? [...marketListings, ...myListings].find(listing => listing.id === dialog.listingId)
    : undefined;

  useEffect(() => {
    let isActive = true;
    const loadAnimals = async () => {
      setAnimalsLoading(true);
      setAnimalsError('');
      try {
        const records = await loadMyAnimals();
        if (isActive) setAnimals(records);
      } catch (error) {
        if (isActive) setAnimalsError(error instanceof AnimalDataError ? error.message : 'We could not load your animals. Try again.');
      } finally {
        if (isActive) setAnimalsLoading(false);
      }
    };
    void loadAnimals();
    return () => { isActive = false; };
  }, [animalLoadAttempt]);

  useEffect(() => {
    let isActive = true;
    const loadRecords = async () => {
      setRecordsError('');
      try {
        const [milk, medicine] = await Promise.all([loadMyMilkRecords(), loadMyMedicineRecords()]);
        if (isActive) {
          setMilkRecords(milk);
          setMedicineRecords(medicine);
        }
      } catch (cause) {
        if (isActive) {
          setRecordsError(cause instanceof RecordDataError ? cause.message : 'We could not load your production and health records.');
        }
      }
    };
    void loadRecords();
    return () => { isActive = false; };
  }, [animalLoadAttempt]);

  useEffect(() => {
    let isActive = true;
    const syncLedgerWithSupabase = async () => {
      try {
        const cloud = await loadFarmerLedgerFromSupabase();
        const uploaded = await syncPendingLocalLedgerToSupabase(email);
        if (!isActive) return;

        if (uploaded.uploadedMilk.length > 0) {
          setMilkRecords((current) => {
            const existingIds = new Set(current.map((item) => item.id));
            const additions = uploaded.uploadedMilk.filter((item) => !existingIds.has(item.id));
            return additions.length > 0 ? [...additions, ...current] : current;
          });
        }

        const latestLocal = getFarmerLocalLedgerSnapshot(email);
        const cloudExpenseIds = new Set(cloud.expenses.map((e) => e.id));
        const extraUploadedExpenses = uploaded.uploadedExpenses.filter((e) => !cloudExpenseIds.has(e.id));
        const remainingPendingExpenses = latestLocal.expenses.filter((e) => !isUuid(e.id));

        const cloudIncomeIds = new Set(cloud.otherIncomes.map((i) => i.id));
        const extraUploadedIncomes = uploaded.uploadedIncomes.filter((i) => !cloudIncomeIds.has(i.id));
        const remainingPendingIncomes = latestLocal.otherIncomes.filter((i) => !isUuid(i.id));

        saveFarmerLocalLedger(email, {
          ...latestLocal,
          pricing: cloud.pricing ?? latestLocal.pricing,
          expenses: [...extraUploadedExpenses, ...cloud.expenses, ...remainingPendingExpenses],
          otherIncomes: [...extraUploadedIncomes, ...cloud.otherIncomes, ...remainingPendingIncomes],
        });
        setLedgerSyncStatus('synced');
      } catch (cause) {
        if (!isActive) return;
        if (cause instanceof FarmerLedgerError && cause.schemaPending) {
          setLedgerSyncStatus('schema-pending');
        } else {
          setLedgerSyncStatus('offline');
        }
      }
    };
    void syncLedgerWithSupabase();
    return () => { isActive = false; };
  }, [email, animalLoadAttempt]);

  useEffect(() => {
    let isActive = true;
    const loadListings = async () => {
      setMarketLoading(true);
      setMarketError('');
      try {
        const [active, mine] = await Promise.all([loadMarketplaceListings(), loadMyMarketplaceListings()]);
        if (isActive) {
          const communityOnlyActive = active.filter(
            (listing) => listing.attributes?.source !== 'agro-chemist',
          );
          const communityOnlyMine = mine.filter(
            (listing) => listing.attributes?.source !== 'agro-chemist',
          );
          const dedupedAgroMap = new Map<string, AgroStoreProduct>();
          for (const listing of active) {
            const product = toAgroStoreProductFromListing(listing);
            if (!product) continue;
            const key = `${product.shopOwnerId ?? 'shop'}::${product.id}`;
            if (!dedupedAgroMap.has(key)) {
              dedupedAgroMap.set(key, product);
            }
          }
          setMarketListings(communityOnlyActive);
          setMyListings(communityOnlyMine);
          setAgroProducts(shuffleItems(Array.from(dedupedAgroMap.values())));
        }
      } catch (cause) {
        if (isActive) {
          setMarketError(cause instanceof MarketplaceDataError ? cause.message : 'We could not load the marketplace. Try again.');
        }
      } finally {
        if (isActive) setMarketLoading(false);
      }
    };
    void loadListings();
    return () => { isActive = false; };
  }, [marketLoadAttempt]);

  useEffect(() => {
    let isActive = true;
    const loadAccount = async () => {
      setAccountLoading(true);
      setAccountSyncError('');
      try {
        const result = await loadFarmerAccountFromSupabase(email);
        if (!isActive) return;
        if (result.profile) {
          setProfileName(result.profile.fullName);
          setProfilePhone(result.profile.phone);
          setFarmName(result.profile.farmName);
          setFarmLocation(result.profile.farmLocation || 'Location not set');
          setPrimarySpecies(result.profile.primarySpecies);
          setFarmType(result.profile.farmType);
          setProfileBio(result.profile.bio);
          setProfilePhoto(result.profile.photoDataUrl);
          setFarmAcreage(result.profile.farmAcreage);
          setPaddockCount(result.profile.paddockCount);
          setFarmingExperience(result.profile.farmingExperience);
          setFarmDescription(result.profile.farmDescription);
        } else if (result.metadataFullName) {
          setProfileName(result.metadataFullName);
        }
        if (result.settings) {
          setNotifications(result.settings.notifications);
          setLanguage(result.settings.language);
          setCurrency(result.settings.currency);
          setUnits(result.settings.units);
          setAppearance(result.settings.appearance);
          setPrivacy(result.settings.privacy);
          setDataSharing(result.settings.dataSharing);
          setMilkPeriod(result.settings.milkChartPeriod);
        }
      } catch (cause) {
        if (isActive) {
          setAccountSyncError(
            cause instanceof FarmerAccountError
              ? cause.message
              : 'Could not load your profile and settings from Supabase.',
          );
        }
      } finally {
        if (isActive) setAccountLoading(false);
      }
    };
    void loadAccount();
    return () => { isActive = false; };
  }, [email, accountLoadAttempt]);

  useEffect(() => {
    if (activeSection !== 'analytics') return;
    let isActive = true;
    const loadReports = async () => {
      setWeeklyReportsError('');
      try {
        const items = await loadMyWeeklyReports();
        if (isActive) setWeeklyReports(items);
      } catch (cause) {
        if (isActive) {
          setWeeklyReportsError(
            cause instanceof WeeklyReportError
              ? cause.message
              : 'Could not load weekly report history.',
          );
        }
      }
    };
    void loadReports();
    return () => { isActive = false; };
  }, [activeSection, animalLoadAttempt]);

  useEffect(() => {
    if (activeSection !== 'vet') return;
    let isActive = true;
    const loadVeterinarians = async () => {
      setVeterinariansLoading(true);
      setVeterinariansError('');
      try {
        const directory = await loadAvailableVeterinarians();
        if (isActive) setVeterinarians(directory);
      } catch (cause) {
        if (isActive) {
          setVeterinariansError(
            cause instanceof VeterinarianDirectoryError
              ? cause.message
              : 'We could not load veterinarian availability. Please try again.',
          );
        }
      } finally {
        if (isActive) setVeterinariansLoading(false);
      }
    };
    void loadVeterinarians();
    return () => { isActive = false; };
  }, [activeSection, veterinarianLoadAttempt]);

  // Real-time sync with Agro-Chemist storefront & shop presence via Supabase
  useEffect(() => {
    let active = true;
    let unsubscribeSupabase: (() => void) | undefined;
    const sync = () => {
      void loadAgroShopPresenceFromSupabase().then((presence) => {
        if (active) setAgroShopPresence(presence);
      });
    };
    sync();
    const unsubscribeLocal = subscribeAgroCommerce(sync);
    void subscribeToAgroPresence(sync)
      .then((cleanup) => {
        if (active) unsubscribeSupabase = cleanup;
        else cleanup();
      })
      .catch(() => {
        // Non-blocking: periodic sync still refreshes presence if realtime disconnects
      });
    return () => {
      active = false;
      unsubscribeLocal();
      unsubscribeSupabase?.();
    };
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    const refreshOrders = () => {
      void loadMyFarmerAgroOrders().then(orders => {
        if (active) setOnlineOrders(orders);
      }).catch(error => {
        if (active) setMarketError(error instanceof Error ? error.message : 'We could not load your shop orders.');
      });
    };
    refreshOrders();
    void subscribeToMyFarmerAgroOrders(refreshOrders).then(cleanup => {
      if (active) unsubscribe = cleanup;
      else cleanup();
    }).catch(error => {
      if (active) setMarketError(error instanceof Error ? error.message : 'Live order updates are unavailable.');
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  // Support direct deep-linking to Marketplace & specific cluster (?section=marketplace&category=Supplements)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const sec = params.get('section');
    const cat = params.get('category');
    const t = window.setTimeout(() => {
      if (sec === 'marketplace') {
        setActiveSection('marketplace');
      }
      if (cat && marketTabs.includes(cat)) {
        setMarketFilter(cat);
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  // Broadcast real-time Farmer online availability to Agro-Chemist dashboard via Supabase
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const broadcast = (online: boolean) => {
      void upsertFarmerPresenceToSupabase({
        email,
        name: displayName,
        farmName,
        county: farmLocation.replace(' County', ''),
        activeSection,
        isOnline: online,
      });
    };
    broadcast(true);
    const timer = window.setInterval(() => broadcast(true), 25_000);
    const onUnload = () => broadcast(false);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [email, displayName, farmName, farmLocation, activeSection]);

  useEffect(() => {
    let active = true;
    void loadBlockedIdentifiers().then((list) => {
      if (active) setBlockedIdentifiers(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2800);
  };

  const setAgroCartQty = (productId: string, qty: number, maxStock: number) => {
    setAgroCart((prev) => {
      const clamped = Math.max(0, Math.min(maxStock, qty));
      const copy = { ...prev };
      if (clamped <= 0) delete copy[productId];
      else copy[productId] = clamped;
      return copy;
    });
  };

  const handleOnlineOrderPlaced = async (order: OnlineAgroOrder) => {
    const savedOrder = await placeOnlineAgroOrder(order);
    setAgroProducts(current => current.map(product => {
      const line = savedOrder.items.find(item => item.productId === product.id);
      return line
        ? { ...product, stock: Math.max(0, product.stock - line.qty), unitsSold30d: product.unitsSold30d + line.qty }
        : product;
    }));
    setOnlineOrders(current => [savedOrder, ...current]);
    setAgroCart({});
    setCheckoutOpen(false);
    setActiveOrderReceipt(savedOrder);
    notify(`Order ${savedOrder.id} sent to ${savedOrder.shopName}. Payment is not processed in this app; tax invoice remains pending.`);
  };

  const selectSection = (section: DashboardSection) => {
    setActiveSection(section);
  };

  const handleLogout = async () => {
    await signOutAndRedirect();
  };

  const handleAnimalSaved = (savedAnimal: Animal, isEdit: boolean) => {
    if (isEdit) {
      setAnimals(current => current.map(item => item.id === savedAnimal.id ? savedAnimal : item));
      notify('Animal updated successfully');
    } else {
      setAnimals(current => [savedAnimal, ...current]);
      notify('Animal added successfully');
    }
    setAnimalsError('');
    setAddAnimalOpen(false);
    setAnimalToEdit(null);
  };

  const handleAnimalStatusChange = async (animalId: string, newStatus: AnimalStatus) => {
    const animal = animals.find((a) => a.id === animalId);
    if (!animal) return;

    const healthStatusMap: Record<AnimalStatus, NewAnimalInput['health_status']> = {
      Healthy: 'Healthy',
      'Due soon': 'Unknown',
      'Needs attention': 'Needs attention',
    };

    const allowedPurposes: ReadonlyArray<NonNullable<NewAnimalInput['purpose']>> = [
      'Dairy',
      'Meat',
      'Wool',
      'Dual-purpose',
      'Pork',
      'Other',
    ];
    const normalizedPurpose: NewAnimalInput['purpose'] = allowedPurposes.includes(
      animal.purpose as NonNullable<NewAnimalInput['purpose']>,
    )
      ? (animal.purpose as NonNullable<NewAnimalInput['purpose']>)
      : animal.purpose && animal.purpose !== 'Not set'
        ? 'Other'
        : null;

    const input: NewAnimalInput = {
      tag_number: animal.tagNumber,
      name: animal.name,
      animal_type: animal.animalType as NewAnimalInput['animal_type'],
      other_animal_type: animal.otherAnimalType,
      breed: animal.breed,
      sex: animal.sex,
      color_markings: animal.colorMarkings,
      purpose: normalizedPurpose,
      acquisition_method: animal.acquisitionMethod as NewAnimalInput['acquisition_method'],
      date_of_birth: animal.dateOfBirth,
      mother_dam_tag: animal.motherDamTag,
      father_sire_tag: animal.fatherSireTag,
      birth_type: animal.birthType as NewAnimalInput['birth_type'],
      birth_weight_kg: animal.birthWeightKg,
      purchase_date: animal.purchaseDate,
      purchase_price_ksh: animal.purchasePriceKsh,
      age_at_purchase: animal.ageAtPurchase,
      seller_name: animal.sellerName,
      seller_phone: animal.sellerPhone,
      purchase_location: animal.purchaseLocation,
      consignment_owner_name: animal.consignmentOwnerName,
      consignment_owner_phone: animal.consignmentOwnerPhone,
      date_received: animal.dateReceived,
      expected_return_date: animal.expectedReturnDate,
      consignment_reason: animal.consignmentReason,
      breeding_status: animal.breedingStatus as NewAnimalInput['breeding_status'],
      first_breeding_date: animal.firstBreedingDate,
      last_mating_date: animal.lastMatingDate,
      expected_delivery_date: animal.expectedDeliveryDate,
      breeding_notes: animal.breedingNotes,
      health_status: healthStatusMap[newStatus],
      vaccination_date: animal.vaccinationDate,
      next_vaccination_date: animal.nextVaccinationDate,
      deworming_date: animal.dewormingDate,
      next_deworming_date: animal.nextDewormingDate,
      health_notes: animal.healthNotes,
      ownership_type: animal.ownershipType as NewAnimalInput['ownership_type'],
      animal_status: animal.animalStatus as NewAnimalInput['animal_status'],
      additional_notes: animal.additionalNotes,
    };

    try {
      const updated = await updateMyAnimal(animalId, input, null, false);
      setAnimals((current) => current.map((a) => (a.id === animalId ? updated : a)));
      notify(`${animal.name} status updated to ${newStatus}.`);
    } catch (cause) {
      notify(cause instanceof AnimalDataError ? cause.message : 'We could not update the animal status. Try again.');
    }
  };

  const handleStartAddAnimal = () => {
    setAnimalToEdit(null);
    setAddAnimalOpen(true);
  };

  const handleStartEdit = (animal: Animal) => {
    setDialog(null);
    setAnimalToEdit(animal);
    setAddAnimalOpen(true);
  };

  const handleStartDelete = (animal: Animal) => {
    setDialog({ kind: 'delete-confirm', animal });
  };

  const handleConfirmDelete = async (animal: Animal) => {
    setIsDeleting(true);
    try {
      await deleteMyAnimal(animal.id, animal.photoPath);
      setAnimals(current => current.filter(item => item.id !== animal.id));
      setDialog(null);
      notify('Animal deleted successfully');
    } catch (cause) {
      notify(cause instanceof AnimalDataError ? cause.message : 'We could not delete this animal. Try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleOpenAddMilk = (animalId?: string) => {
    setDialog({ kind: 'add-milk', animalId });
  };

  const handleOpenAddMedicine = (animalId?: string) => {
    setDialog({ kind: 'add-medicine', animalId });
  };

  const updateLocalLedger = (updater: (prev: FarmerLocalLedgerState) => FarmerLocalLedgerState) => {
    const current = getFarmerLocalLedgerSnapshot(email);
    const next = updater(current);
    saveFarmerLocalLedger(email, next);
    return next;
  };

  const handleUpdateMilkPricing = (patch: Partial<FarmerLocalLedgerState['pricing']>) => {
    const nextState = updateLocalLedger((prev) => ({
      ...prev,
      pricing: { ...prev.pricing, ...patch },
    }));
    void saveMilkPricingToSupabase(nextState.pricing)
      .then((savedPricing) => {
        updateLocalLedger((prev) => ({ ...prev, pricing: savedPricing }));
        setLedgerSyncStatus('synced');
      })
      .catch((cause) => {
        if (cause instanceof FarmerLedgerError && cause.schemaPending) {
          setLedgerSyncStatus('schema-pending');
        } else {
          setLedgerSyncStatus('offline');
        }
      });
  };

  const handleMilkEntriesSaved = async (
    entries: LocalMilkEntry[],
    updatedDefaultPricing?: { pricePerLitreKsh: number; buyerChannel: MilkBuyerChannel },
  ) => {
    if (updatedDefaultPricing) {
      handleUpdateMilkPricing({
        defaultPricePerLitreKsh: updatedDefaultPricing.pricePerLitreKsh,
        defaultBuyerChannel: updatedDefaultPricing.buyerChannel,
      });
    }

    const totalLitres = roundLitres(entries.reduce((sum, item) => sum + item.amountLitres, 0));
    const totalValue = roundMoney(entries.reduce((sum, item) => sum + item.totalRevenueKsh, 0));
    const sessionSummary = entries.map((e) => e.session).join(' + ');
    const animalId = entries[0]?.animalId;

    if (animalId && isUuid(animalId)) {
      try {
        const savedRecords = await createMyMilkRecordsBatch(
          animalId,
          entries.map((entry) => ({
            amount_litres: entry.amountLitres,
            recorded_on: entry.recordedOn,
            session: entry.session,
            notes: entry.notes,
            price_per_litre_ksh: entry.pricePerLitreKsh,
            total_revenue_ksh: entry.totalRevenueKsh,
            buyer_channel: entry.buyerChannel,
          })),
        );
        setMilkRecords((current) => [
          ...savedRecords,
          ...current.filter((item) => !savedRecords.some((saved) => saved.id === item.id)),
        ]);
        setDialog(null);
        notify(
          `Saved ${totalLitres} L (${sessionSummary}) · ${formatLedgerKsh(totalValue)} to Supabase.`,
        );
        return;
      } catch (cause) {
        if (cause instanceof RecordDataError && cause.schemaPending) {
          setLedgerSyncStatus('schema-pending');
        } else {
          setLedgerSyncStatus('offline');
        }
      }
    }

    // Resilient local fallback if offline or migration 202612120019 not applied yet
    updateLocalLedger((prev) => ({
      ...prev,
      localMilkEntries: [...entries, ...prev.localMilkEntries],
    }));
    setDialog(null);
    notify(
      `Saved ${totalLitres} L (${sessionSummary}) · ${formatLedgerKsh(totalValue)} locally (will sync to Supabase).`,
    );
  };

  const handleDeleteMilkEntry = (record: MergedMilkRecord) => {
    if (record.storageSource === 'local' || !isUuid(record.id)) {
      updateLocalLedger((prev) => ({
        ...prev,
        localMilkEntries: prev.localMilkEntries.filter((entry) => entry.id !== record.id),
      }));
      notify('Milk entry removed.');
      return;
    }

    const previous = milkRecords;
    setMilkRecords((current) => current.filter((item) => item.id !== record.id));
    void deleteMyMilkRecord(record.id)
      .then(() => {
        notify('Milk entry deleted from Supabase.');
      })
      .catch(() => {
        setMilkRecords(previous);
        notify('Could not delete that milk entry right now. Check connection and try again.');
      });
  };

  const handleSaveExpense = (entry: FarmExpenseEntry) => {
    updateLocalLedger((prev) => {
      const exists = prev.expenses.some((item) => item.id === entry.id);
      return {
        ...prev,
        expenses: exists
          ? prev.expenses.map((item) => (item.id === entry.id ? entry : item))
          : [entry, ...prev.expenses],
      };
    });

    void saveFarmExpenseToSupabase(entry)
      .then((saved) => {
        updateLocalLedger((prev) => ({
          ...prev,
          expenses: [
            saved,
            ...prev.expenses.filter((item) => item.id !== entry.id && item.id !== saved.id),
          ],
        }));
        setLedgerSyncStatus('synced');
      })
      .catch((cause) => {
        if (cause instanceof FarmerLedgerError && cause.schemaPending) {
          setLedgerSyncStatus('schema-pending');
        } else {
          setLedgerSyncStatus('offline');
        }
      });
  };

  const handleDeleteExpense = (id: string) => {
    updateLocalLedger((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((item) => item.id !== id),
    }));
    if (isUuid(id)) {
      void deleteFarmExpenseFromSupabase(id).catch(() => {
        notify('Expense removed locally; reconnect to confirm cloud deletion.');
      });
    }
  };

  const handleSaveOtherIncome = (entry: OtherFarmIncomeEntry) => {
    updateLocalLedger((prev) => {
      const exists = prev.otherIncomes.some((item) => item.id === entry.id);
      return {
        ...prev,
        otherIncomes: exists
          ? prev.otherIncomes.map((item) => (item.id === entry.id ? entry : item))
          : [entry, ...prev.otherIncomes],
      };
    });

    void saveOtherIncomeToSupabase(entry)
      .then((saved) => {
        updateLocalLedger((prev) => ({
          ...prev,
          otherIncomes: [
            saved,
            ...prev.otherIncomes.filter((item) => item.id !== entry.id && item.id !== saved.id),
          ],
        }));
        setLedgerSyncStatus('synced');
      })
      .catch((cause) => {
        if (cause instanceof FarmerLedgerError && cause.schemaPending) {
          setLedgerSyncStatus('schema-pending');
        } else {
          setLedgerSyncStatus('offline');
        }
      });
  };

  const handleDeleteOtherIncome = (id: string) => {
    updateLocalLedger((prev) => ({
      ...prev,
      otherIncomes: prev.otherIncomes.filter((item) => item.id !== id),
    }));
    if (isUuid(id)) {
      void deleteOtherIncomeFromSupabase(id).catch(() => {
        notify('Income removed locally; reconnect to confirm cloud deletion.');
      });
    }
  };

  const handleMedicineSaved = (record: MedicineRecord) => {
    setMedicineRecords((current) => [record, ...current.filter((item) => item.id !== record.id)]);
    const animal = animals.find((a) => a.id === record.animalId);
    setDialog(null);
    notify(`${record.medicineName} logged for ${animal ? animal.name : 'this animal'}.`);
  };

  const handleListingCreated = (listing: MarketplaceListing) => {
    setMarketListings((current) => [listing, ...current.filter((item) => item.id !== listing.id)]);
    setMyListings((current) => [listing, ...current.filter((item) => item.id !== listing.id)]);
    if (marketFilter !== 'All' && marketFilter !== listing.category) setMarketFilter(listing.category);
    setActiveSection('marketplace');
    setDialog(null);
    notify('Your listing is now live in the marketplace.');
  };

  const handleListingUpdated = (listing: MarketplaceListing) => {
    setMarketListings((current) => [listing, ...current.filter((item) => item.id !== listing.id)]);
    setMyListings((current) => [listing, ...current.filter((item) => item.id !== listing.id)]);
    setDialog(null);
    notify('Your listing has been updated.');
  };

  const handleListingDeleted = async (listing: MarketplaceListing) => {
    try {
      await deleteMarketplaceListing(listing.id);
      setMarketListings((current) => current.filter((item) => item.id !== listing.id));
      setMyListings((current) => current.filter((item) => item.id !== listing.id));
      if (dialog?.kind === 'listing-details' && dialog.listingId === listing.id) setDialog(null);
      notify('Listing removed from the marketplace.');
    } catch (cause) {
      notify(cause instanceof MarketplaceDataError ? cause.message : 'We could not remove that listing. Try again.');
    }
  };

  const buildCurrentProfileSnapshot = (photoOverride?: string | null): FarmerProfileData => ({
    fullName: profileName.trim() || 'Farmer',
    phone: profilePhone.trim(),
    farmName: farmName.trim(),
    farmLocation: farmLocation.trim() || 'Location not set',
    primarySpecies,
    farmType,
    bio: profileBio.trim(),
    photoDataUrl: photoOverride !== undefined ? photoOverride : profilePhoto,
    farmAcreage: farmAcreage.trim(),
    paddockCount: paddockCount.trim(),
    farmingExperience: farmingExperience.trim(),
    farmDescription: farmDescription.trim(),
  });

  const handleProfilePhotoUpload = async (file: File) => {
    try {
      const compressed = await compressFarmerPhoto(file);
      const previous = profilePhoto;
      setProfilePhoto(compressed);
      try {
        await saveFarmerProfilePhotoToSupabase(compressed, buildCurrentProfileSnapshot(compressed));
        setAccountSyncError('');
        notify('Profile photo saved to your account.');
      } catch (cause) {
        setProfilePhoto(previous);
        const msg = cause instanceof FarmerAccountError ? cause.message : 'Could not save profile photo.';
        setAccountSyncError(msg);
        notify(msg);
      }
    } catch {
      notify('Could not process selected photo. Try another image.');
    }
  };

  const handleSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const snapshot = buildCurrentProfileSnapshot();
    setProfileName(snapshot.fullName);
    setFarmName(snapshot.farmName);
    setFarmLocation(snapshot.farmLocation);
    setProfilePhone(snapshot.phone);
    setPrimarySpecies(snapshot.primarySpecies);
    setProfileBio(snapshot.bio);
    setFarmAcreage(snapshot.farmAcreage);
    setPaddockCount(snapshot.paddockCount);
    setFarmingExperience(snapshot.farmingExperience);
    setFarmDescription(snapshot.farmDescription);

    setProfileSaving(true);
    try {
      await saveFarmerProfileToSupabase(snapshot);
      setAccountSyncError('');
      notify('Profile saved to your account.');
    } catch (cause) {
      const msg = cause instanceof FarmerAccountError ? cause.message : 'We could not save your profile. Try again.';
      setAccountSyncError(msg);
      notify(msg);
    } finally {
      setProfileSaving(false);
    }
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      selectSection('livestock');
    }
  };

  const handleSaveGpsAreaToProfile = (areaLabel: string) => {
    setFarmLocation(areaLabel);
    setToast(`Farm location set to ${areaLabel}. Save in Profile to keep it stored.`);
  };

  const overviewLocationLabel =
    gpsWeather.data?.location.displayLabel ||
    (farmLocation.trim() && !/^location not set$/i.test(farmLocation.trim())
      ? farmLocation.trim()
      : '');

  const renderOverview = () => (
    <div className="flex flex-col">
      <div className="order-1">
      <SectionHeading
        eyebrow="FARM OVERVIEW / LIVE HERD DATA"
        title={`Welcome back, ${displayName}.`}
        description={
          overviewLocationLabel
            ? `${overviewLocationLabel} · Your herd at a glance`
            : 'Your herd at a glance'
        }
        compactMobile
        prominentMobile
      />
      </div>

      <div className="order-2 mb-4 flex items-stretch gap-2 sm:mb-5 sm:gap-2.5">
        <button
          type="button"
          onClick={handleStartAddAnimal}
          className="flex shrink-0 flex-col items-center justify-center gap-1 rounded-xl bg-[#34D399] px-2.5 py-2 text-center text-[#07150F] shadow-[0_8px_22px_rgba(52,211,153,0.18)] transition-all hover:bg-[#6EE7B7] sm:flex-row sm:gap-2 sm:px-4"
        >
          <span className="flex size-6 items-center justify-center rounded-full bg-[#07150F]/12 sm:size-7">
            <Plus aria-hidden="true" className="size-3.5 sm:size-4" />
          </span>
          <span className="whitespace-nowrap text-[11px] font-extrabold leading-tight sm:text-sm">
            Add animal
          </span>
        </button>

        <div className="flex min-w-0 flex-1">
          <LiveWeatherWidget
            weather={gpsWeather}
            theme="farmer"
            variant="card"
            savedProfileLocation={farmLocation}
            onSaveAreaToProfile={handleSaveGpsAreaToProfile}
          />
        </div>
      </div>

      <div className="order-5 md:order-2">
      {animalsError && (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-[#FB7185]/25 bg-[#FB7185]/[0.07] p-3 text-xs text-[#FDA4AF]"
        >
          <span>{animalsError}</span>
          <button
            type="button"
            onClick={() => setAnimalLoadAttempt((attempt) => attempt + 1)}
            className="font-bold underline underline-offset-4"
          >
            Retry
          </button>
        </div>
      )}
      {animalsLoading && <p role="status" className="mb-4 text-xs text-[#829189]">Loading animals from your account…</p>}
      </div>

      <section aria-label="Herd and milk summary" className="order-3 md:order-4 mb-7 rounded-xl border border-[#24372D] bg-[#111D18] p-2.5 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#829189]">Herd at a glance</p>
            <p className="mt-0.5 flex items-baseline gap-1.5">
              <strong className="text-lg font-black leading-none text-[#F0F5F2] sm:text-xl">{animals.length}</strong>
              <span className="text-[9px] font-medium text-[#9AA9A0] sm:text-[10px]">animals tracked</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => handleOpenAddMilk()}
              className="flex items-center gap-1.5 rounded-lg border border-[#22D3EE]/25 bg-[#22D3EE]/[0.07] px-2 py-1.5 text-left transition-colors hover:border-[#22D3EE]/60 hover:bg-[#22D3EE]/15 sm:px-2.5"
              title="Log Morning, Midday, or Evening milk"
            >
              <Milk aria-hidden="true" className="size-3.5 text-[#67E8F9] sm:size-4" />
              <span className="text-[8px] font-bold uppercase tracking-wide text-[#9AA9A0] sm:text-[9px]">Milk today</span>
              <strong className="text-xs font-black text-[#E7EFEA] sm:text-sm">
                {milkToday ? `${milkToday} L` : '0 L'}
              </strong>
              {milkTodayValueKsh > 0 && (
                <span className="hidden rounded bg-[#34D399]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#6EE7B7] sm:inline">
                  {formatLedgerKsh(milkTodayValueKsh)}
                </span>
              )}
              <Plus aria-hidden="true" className="size-3 text-[#67E8F9]" />
            </button>
            <button
              type="button"
              onClick={() => selectSection('expenses')}
              className="inline-flex items-center gap-1 rounded-lg border border-[#FBBF24]/25 bg-[#FBBF24]/[0.07] px-2 py-1.5 text-[10px] font-bold text-[#FDE68A] transition-colors hover:border-[#FBBF24]/60 hover:bg-[#FBBF24]/15 sm:px-2.5"
            >
              <Wallet aria-hidden="true" className="size-3.5 text-[#FBBF24]" />
              <span>Expenses</span>
            </button>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 text-[9px] font-bold uppercase tracking-wide text-[#829189]">
          <span>Herd health</span>
          <span>{animals.length ? `${Math.round(healthyPercent)}% healthy` : 'No herd data yet'}</span>
        </div>
        <div
          role="img"
          aria-label={`Herd health: ${healthyCount} healthy and ${attentionCount} needing attention out of ${animals.length} animals.`}
          className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-[#24372D]"
        >
          {animals.length > 0 && (
            <>
              <span aria-hidden="true" className="h-full bg-[#34D399] transition-[width]" style={{ width: `${healthyPercent}%` }} />
              <span aria-hidden="true" className="h-full bg-[#FBBF24] transition-[width]" style={{ width: `${100 - healthyPercent}%` }} />
            </>
          )}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-[10px]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#AEBBB3]"><span aria-hidden="true" className="size-2 rounded-full bg-[#34D399]" />Healthy <strong className="text-[#E7EFEA]">{healthyCount}</strong></span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#AEBBB3]"><span aria-hidden="true" className="size-2 rounded-full bg-[#FBBF24]" />Needs attention <strong className="text-[#E7EFEA]">{attentionCount}</strong></span>
        </div>
      </section>

      <section aria-label="Farm quick actions" className="order-2 md:order-5 mb-7">
      <SectionHeading eyebrow="FARM TOOLS" title="Quick actions" description="Pick up a common task without leaving your overview." compactMobile />
      <div className="grid grid-cols-2 gap-2 md:gap-5">
        <QuickAction
          icon={Stethoscope}
          title="Find a vet"
          note="Connect with licensed veterinary officers and livestock animal health practitioners in your county."
          highlights={['Verified vets', 'On-farm visits', 'Emergency advisory']}
          actionLabel="Find nearby vets"
          mobileActionLabel="Find vets"
          tone="cyan"
          compactOnMobile
          onClick={() => selectSection('vet')}
        />
        <QuickAction
          icon={CreditCard}
          title="Livestock loans"
          note="Compare guidelines from KCB, KWFT Kilimo Bora, Juhudi Kilimo & EP Capital and open their official portals directly."
          highlights={['KCB · KWFT', 'Juhudi · EP Capital', 'External links']}
          actionLabel="Explore loan providers"
          mobileActionLabel="Loan providers"
          tone="blue"
          compactOnMobile
          onClick={() => {
            setFinanceTabRequest((prev) => ({ tab: 'loans', seq: prev.seq + 1 }));
            selectSection('finance');
          }}
        />
        <QuickAction
          icon={Wheat}
          title="Buy feed & supplements"
          note="Source quality dairy meal, mineral salts, hay bales, and silage directly from certified agro-dealers."
          highlights={['High protein meal', 'Mineral licks', 'Bulk orders']}
          actionLabel="Shop livestock feed"
          mobileActionLabel="Shop feed"
          tone="amber"
          compactOnMobile
          onClick={() => {
            setMarketFilter('Feed');
            selectSection('marketplace');
          }}
        />
        <QuickAction
          icon={Package}
          title="Farm equipment"
          note="Equip your farm with portable milking machines, automated drinkers, churns, and chaff cutters."
          highlights={['Milking machines', 'Feed processing', 'Verified sellers']}
          actionLabel="Browse equipment"
          mobileActionLabel="Browse gear"
          tone="blue"
          compactOnMobile
          onClick={() => {
            setMarketFilter('Equipment');
            selectSection('marketplace');
          }}
        />
        <QuickAction
          icon={ShieldCheck}
          title="Livestock insurance"
          note="Review cover guidelines & exclusions from Old Mutual Kenya and Britam Connect and visit their official portals."
          highlights={['Old Mutual', 'Britam Connect', 'External links']}
          actionLabel="Explore cover providers"
          mobileActionLabel="Insurance"
          tone="green"
          compactOnMobile
          onClick={() => {
            setFinanceTabRequest((prev) => ({ tab: 'cover', seq: prev.seq + 1 }));
            selectSection('finance');
          }}
        />
        <QuickAction
          icon={Plus}
          title="List an animal for sale"
          note="Reach thousands of livestock buyers across Kenya and sell your animals at fair, transparent market prices."
          highlights={['Direct buyer chat', 'Verified pedigree', 'Fast listing']}
          actionLabel="Post animal listing"
          mobileActionLabel="List animal"
          tone="gold"
          compactOnMobile
          onClick={() => setDialog({ kind: 'post-listing' })}
        />
      </div>
      </section>

      <Panel
        title="Recent activity"
        icon={Activity}
        className="order-6 mt-10 lg:mt-8"
        action={<span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#829189]">Live · from your herd</span>}
      >
        <RecentActivity animals={animals} milkRecords={mergedMilkRecords} medicineRecords={medicineRecords} />
      </Panel>

      <div className="order-7 mt-4 flex items-center gap-3 rounded-lg border border-[#F3C96A]/30 bg-[#F3C96A]/[0.06] p-3 sm:mt-5 sm:gap-4 sm:p-6">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#E49B0F]/15 text-[#F3C96A] sm:size-11">
          <Sparkles aria-hidden="true" className="size-5" />
        </span>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#F3C96A]">Pro Tip of the Day</p>
          <p className="mt-1 text-xs leading-snug text-[#D9E3DD] sm:text-base sm:leading-relaxed">
            Monitor your cows&apos; milk production daily to detect early signs of health issues. A sudden drop could indicate stress or illness.
          </p>
        </div>
      </div>
    </div>
  );

  const renderLivestock = () => (
    <>
      <SectionHeading
        eyebrow="FARM / LIVESTOCK"
        title="My livestock"
        description="Search, view, edit, and manage animal records saved to your account."
        action={
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={handleStartAddAnimal}
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[#34D399] px-4 text-sm font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7]"
            >
              <Plus className="size-4" /> Add animal
            </button>
            <button
              type="button"
              onClick={() => handleOpenAddMilk()}
              title="Log milk production"
              className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-[#22D3EE]/30 bg-gradient-to-r from-[#0B2025] to-[#0B1511] py-1 pl-1 pr-3 text-sm font-semibold text-[#67E8F9] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_4px_12px_rgba(34,211,238,0.14)] transition-all hover:-translate-y-0.5 hover:border-[#22D3EE]/60 hover:from-[#0C262C]"
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-[#22D3EE]/15 ring-1 ring-[#22D3EE]/30 transition-colors group-hover:bg-[#22D3EE]/25">
                <Milk className="size-4" />
              </span>
              Add milk
            </button>
            <button
              type="button"
              onClick={() => handleOpenAddMedicine()}
              title="Log medicine and treatment"
              className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-[#FB7185]/30 bg-gradient-to-r from-[#21141A] to-[#0B1511] py-1 pl-1 pr-3 text-sm font-semibold text-[#FDA4AF] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_4px_12px_rgba(251,113,133,0.14)] transition-all hover:-translate-y-0.5 hover:border-[#FB7185]/60 hover:from-[#2A171E]"
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-[#FB7185]/15 ring-1 ring-[#FB7185]/30 transition-colors group-hover:bg-[#FB7185]/25">
                <Pill className="size-4" />
              </span>
              Add medicine
            </button>
          </div>
        }
      />
      <div className="mb-4 grid gap-3 rounded-lg border border-[#24372D] bg-[#111D18] p-3 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative block">
          <span className="sr-only">Search herd</span>
          <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#718178]" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] pl-9 pr-3 text-sm text-[#E7EFEA] outline-none focus:border-[#34D399]"
            placeholder="Search tag, name, breed…"
          />
        </label>
        <label>
          <span className="sr-only">Filter species</span>
          <select
            value={speciesFilter}
            onChange={(event) => setSpeciesFilter(event.target.value)}
            className="h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#E7EFEA] outline-none focus:border-[#34D399]"
          >
            <option>All species</option>
            {Array.from(new Set(['Cow', 'Goat', 'Sheep', 'Pig', ...animals.map((a) => a.species)])).map((species) => (
              <option key={species}>{species}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Filter health status</span>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-[#E7EFEA] outline-none focus:border-[#34D399]"
          >
            <option>All statuses</option>
            {(['Healthy', 'Due soon', 'Needs attention'] as AnimalStatus[]).map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
      </div>
      {recordsError && (
        <div role="alert" className="mb-4 flex items-start gap-2.5 rounded-md border border-[#E49B0F]/30 bg-[#E49B0F]/[0.06] p-3 text-xs text-[#F3C96A]">
          <CircleHelp className="mt-0.5 size-4 shrink-0" />
          <span>{recordsError}</span>
        </div>
      )}
      {animalsError && (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-[#FB7185]/25 bg-[#FB7185]/[0.07] p-3 text-xs text-[#FDA4AF]"
        >
          <span>{animalsError}</span>
          <button
            type="button"
            onClick={() => setAnimalLoadAttempt((attempt) => attempt + 1)}
            className="font-bold underline underline-offset-4"
          >
            Retry
          </button>
        </div>
      )}
      <p className="mb-3 text-xs font-medium text-[#829189]">
        {animalsLoading
          ? 'Loading animals…'
          : `Showing ${visibleAnimals.length} saved animal${visibleAnimals.length === 1 ? '' : 's'}`}
      </p>
      {visibleAnimals.length ? (
        <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-3">
          {visibleAnimals.map((animal) => (
            <AnimalCard
              key={animal.id}
              animal={animal}
              milkLitres={roundLitres(
                mergedMilkRecords
                  .filter((record) => record.animalId === animal.id)
                  .reduce((sum, record) => sum + record.amountLitres, 0),
              )}
              medicineCount={medicineRecords
                .filter((record) => record.animalId === animal.id).length}
              onDetails={() => setDialog({ kind: 'animal-details', animalId: animal.id })}
              onEdit={() => handleStartEdit(animal)}
              onDelete={() => handleStartDelete(animal)}
              onAddMilk={() => handleOpenAddMilk(animal.id)}
              onAddMedicine={() => handleOpenAddMedicine(animal.id)}
              onStatusChange={(status) => handleAnimalStatusChange(animal.id, status)}
            />
          ))}
        </div>
      ) : (
        <EmptyState title="No animals match" note="Try a different search or filter." />
      )}
    </>
  );

  const renderMarketplace = () => {
    const activeTabClass = 'border-[#34D399]/50 bg-[#34D399]/10 text-[#6EE7B7]';
    const publishedAgro = agroProducts.filter((p) => Boolean(p.publishedOnline));
    const showAgroStore = storeSourceFilter === 'all' || storeSourceFilter === 'agro-store';
    const showCommunity = storeSourceFilter === 'all' || storeSourceFilter === 'community';

    const blockedSet = new Set(blockedIdentifiers.map((v) => v.toLowerCase()));
    const myListingIds = new Set(myListings.map((l) => l.id));

    // Filter by blocked sellers, county & search first so cluster tallies reflect true, verified matching entries
    const countyAndSearchMatchedAgro = publishedAgro.filter((product) => {
      const sellerKeys = [product.shopOwnerId, product.shopEmail, product.shopPhone, product.shopName]
        .filter((v): v is string => Boolean(v && v.trim()))
        .map((v) => v.trim().toLowerCase());
      if (sellerKeys.some((key) => blockedSet.has(key))) return false;
      const shopCounty = product.shopCounty || agroShopPresence?.county || 'Bomet';
      const matchesCounty = countyFilter === 'All counties' || shopCounty === countyFilter;
      const query = marketSearch.toLowerCase();
      const matchesText = `${product.name} ${product.supplier} ${product.category} ${product.description ?? ''} ${product.targetSpecies ?? ''} ${product.packSize ?? ''} ${shopCounty}`
        .toLowerCase()
        .includes(query);
      return matchesCounty && matchesText;
    });

    const countyAndSearchMatchedCommunity = marketListings.filter((listing) => {
      if (listing.attributes?.source === 'agro-chemist') return false;
      if (!myListingIds.has(listing.id)) {
        const keys = [listing.ownerId, listing.contactPhone, listing.contactName]
          .filter((v): v is string => Boolean(v && v.trim()))
          .map((v) => v.trim().toLowerCase());
        if (keys.some((key) => blockedSet.has(key))) return false;
      }
      const matchesCounty = countyFilter === 'All counties' || listing.locationCounty === countyFilter;
      const query = marketSearch.toLowerCase();
      const matchesText = `${listing.title} ${listing.description ?? ''} ${listing.locationCounty} ${listing.category}`
        .toLowerCase()
        .includes(query);
      return matchesCounty && matchesText;
    });

    // Systematic cluster tallies across all Marketplace categories
    const clusterTallies = LISTING_CATEGORIES.map((cluster) => {
      const agroInCluster = showAgroStore
        ? countyAndSearchMatchedAgro.filter((p) => mapAgroCategoryToListingCategory(p.category) === cluster)
        : [];
      const communityInCluster = showCommunity
        ? countyAndSearchMatchedCommunity.filter((l) => l.category === cluster)
        : [];
      const sortedAgro = [...agroInCluster].sort((a, b) => {
        if (listingSort === 'price-asc') return a.sellPrice - b.sellPrice;
        if (listingSort === 'price-desc') return b.sellPrice - a.sellPrice;
        if (listingSort === 'newest') return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
        return 0;
      });
      const sortedCommunity = [...communityInCluster].sort((a, b) => {
        if (listingSort === 'price-asc') return a.priceKsh - b.priceKsh;
        if (listingSort === 'price-desc') return b.priceKsh - a.priceKsh;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      const availableUnits = sortedAgro.reduce((sum, p) => sum + p.stock, 0);
      return {
        cluster,
        agroItems: sortedAgro,
        communityItems: sortedCommunity,
        totalCount: sortedAgro.length + sortedCommunity.length,
        availableUnits,
      };
    });

    const tallyByCluster = new Map(clusterTallies.map((c) => [c.cluster, c]));
    const visibleClusters = clusterTallies.filter(
      (c) => (marketFilter === 'All' || c.cluster === marketFilter) && c.totalCount > 0,
    );

    const visibleAgroProducts = showAgroStore
      ? Array.from(
          new Map(
            countyAndSearchMatchedAgro
              .filter((product) => marketFilter === 'All' || mapAgroCategoryToListingCategory(product.category) === marketFilter)
              .map((product) => [`${product.shopOwnerId ?? 'shop'}::${product.id}`, product] as const),
          ).values(),
        ).sort((a, b) => {
          if (listingSort === 'price-asc') return a.sellPrice - b.sellPrice;
          if (listingSort === 'price-desc') return b.sellPrice - a.sellPrice;
          if (listingSort === 'newest') return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
          return 0;
        })
      : [];
    const filteredCommunityListings = Array.from(
      new Map(
        visibleClusters.flatMap((c) => c.communityItems).map((item) => [item.id, item] as const),
      ).values(),
    );

    const totalVisibleCount = visibleAgroProducts.length + filteredCommunityListings.length;
    const totalAllClustersCount = clusterTallies.reduce((sum, c) => sum + c.totalCount, 0);

    const lightboxItems: MarketplaceLightboxItem[] = [
      ...visibleAgroProducts.map((product) => {
        const mappedCategory: ListingCategory =
          product.category === 'Drugs'
            ? 'Medicines'
            : product.category === 'Feed'
              ? 'Feed'
              : product.category === 'Supplements'
                ? 'Supplements'
                : 'Equipment';
        const displayShop =
          product.shopName && product.shopName.trim().toLowerCase() === 'your agro-chemist shop'
            ? 'Your Agro-Vet Shop'
            : product.shopName || 'Agro-Vet shop';
        const phoneHref = product.shopPhone?.trim().replace(/[^+0-9]/g, '');
        return {
          id: `agro-${product.id}`,
          kind: 'agro' as const,
          title: product.name,
          category: mappedCategory,
          imageUrl: sanitizeImageUrl(product.imageUrl) ?? undefined,
          emoji: product.emoji || '🧪',
          priceLabel: formatKsh(product.sellPrice),
          unitLabel: product.packSize || 'unit',
          sellerName: displayShop,
          sellerIdentifier: product.shopOwnerId || product.shopEmail || product.shopPhone || displayShop,
          county: product.shopCounty || agroShopPresence?.county || 'Other',
          stockLabel: product.stock <= 0 ? 'Out of stock' : `${product.stock} in stock`,
          outOfStock: product.stock <= 0,
          description:
            [
              product.description || product.dosageOrUsage,
              product.targetSpecies ? `Species: ${product.targetSpecies}` : '',
              product.withdrawalPeriod ? `Withdrawal: ${product.withdrawalPeriod}` : '',
            ]
              .filter(Boolean)
              .join(' · ') || undefined,
          phone: product.shopPhone,
          phoneHref: phoneHref || undefined,
        };
      }),
      ...filteredCommunityListings.map((listing) => ({
        id: listing.id,
        kind: 'community' as const,
        title: listing.title,
        category: listing.category,
        imageUrl: sanitizeImageUrl(listing.attributes?.image_url) ?? undefined,
        priceLabel: formatKsh(listing.priceKsh),
        unitLabel: listing.negotiable ? 'Negotiable' : 'Fixed price',
        sellerName: listing.contactName || 'Verified farmer',
        county: listing.locationCounty,
        description: listingSummary(listing),
      })),
    ];

    const openLightboxAt = (itemId: string) => {
      const idx = lightboxItems.findIndex((item) => item.id === itemId);
      if (idx >= 0) {
        setMarketplaceLightbox({ items: lightboxItems, index: idx });
      }
    };

    return (
      <>
        <SectionHeading
          eyebrow="FARM / MARKETPLACE & VERIFIED AGRO-VET PRODUCTS"
          title="Marketplace & Online Agro-Vet Store"
          description="Browse verified Agro-Vet supplies and farmer listings. Tap any product photo to zoom in and inspect details."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <label className="group inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#22D3EE]/40 bg-gradient-to-r from-[#0D252C] to-[#111D18] py-1 pl-1 pr-3 text-xs font-semibold text-[#67E8F9] shadow-[0_4px_12px_rgba(34,211,238,0.14)] transition-all hover:-translate-y-0.5 hover:border-[#22D3EE]/70 sm:min-h-10 sm:gap-2 sm:pr-4 sm:text-sm">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setDialog({ kind: 'post-listing', initialImageFile: file });
                    }
                    e.target.value = '';
                  }}
                />
                <span className="flex size-7 items-center justify-center rounded-full bg-[#22D3EE]/15 ring-1 ring-[#22D3EE]/35 transition-colors group-hover:bg-[#22D3EE]/25 sm:size-8">
                  <Camera className="size-3.5 text-[#67E8F9] sm:size-4" />
                </span>
                <span className="sm:hidden">Photo detect</span>
                <span className="hidden sm:inline">Upload Photo to Auto-Detect</span>
              </label>
              <button
                type="button"
                onClick={() => setDialog({ kind: 'post-listing' })}
                className="group inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#F59E0B]/30 bg-gradient-to-r from-[#2A1F0D] to-[#111D18] py-1 pl-1 pr-3 text-xs font-semibold text-[#FCD34D] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_4px_12px_rgba(245,158,11,0.16)] transition-all hover:-translate-y-0.5 hover:border-[#F59E0B]/60 hover:from-[#33270F] sm:min-h-10 sm:gap-2 sm:pr-4 sm:text-sm"
              >
                <span className="flex size-7 items-center justify-center rounded-full bg-[#F59E0B]/15 ring-1 ring-[#F59E0B]/30 transition-colors group-hover:bg-[#F59E0B]/25 sm:size-8">
                  <Plus className="size-3.5 sm:size-4" />
                </span>
                Post listing
              </button>
            </div>
          }
        />

        {/* Compact Horizontal-Scroll Source & Category Strips on Mobile */}
        <div className="mb-2.5 flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mb-3 sm:flex-wrap">
          {([
            {
              id: 'all',
              shortLabel: `All (${countyAndSearchMatchedAgro.length + countyAndSearchMatchedCommunity.length})`,
              fullLabel: `All Verified Entries (${countyAndSearchMatchedAgro.length + countyAndSearchMatchedCommunity.length})`,
            },
            {
              id: 'agro-store',
              shortLabel: `🧪 Agro-Vet (${countyAndSearchMatchedAgro.length})`,
              fullLabel: `🧪 Verified Agro-Vet Store (${countyAndSearchMatchedAgro.length})`,
            },
            {
              id: 'community',
              shortLabel: `🌾 Community (${countyAndSearchMatchedCommunity.length})`,
              fullLabel: `🌾 Farmer Community Listings (${countyAndSearchMatchedCommunity.length})`,
            },
          ] as const).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStoreSourceFilter(pill.id)}
              className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-[11px] font-bold transition-colors sm:px-3 sm:text-xs ${
                storeSourceFilter === pill.id
                  ? 'border-[#34D399] bg-[#34D399]/15 text-[#6EE7B7]'
                  : 'border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:text-white'
              }`}
            >
              <span className="sm:hidden">{pill.shortLabel}</span>
              <span className="hidden sm:inline">{pill.fullLabel}</span>
            </button>
          ))}
        </div>

        {marketError && storeSourceFilter === 'community' && (
          <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-3 border border-[#E49B0F]/30 bg-[#E49B0F]/[0.06] p-3 text-xs text-[#F3C96A]">
            <span className="inline-flex items-center gap-2"><CircleHelp className="size-4 shrink-0" /> {marketError}</span>
            <button type="button" onClick={() => setMarketLoadAttempt((attempt) => attempt + 1)} className="font-bold underline underline-offset-4">Retry</button>
          </div>
        )}

        {/* Systematic Category Cluster Tabs with Live Verified Tallies */}
        <div
          className="mb-2.5 flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mb-3 sm:flex-wrap sm:gap-2"
          role="tablist"
          aria-label="Marketplace category clusters"
        >
          {marketTabs.map((tab) => {
            const count =
              tab === 'All'
                ? totalAllClustersCount
                : (tallyByCluster.get(tab as ListingCategory)?.totalCount ?? 0);
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={marketFilter === tab}
                onClick={() => setMarketFilter(tab)}
                className={`inline-flex min-h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 text-[11px] font-semibold transition-colors sm:min-h-9 sm:gap-1.5 sm:px-3 sm:text-xs ${
                  marketFilter === tab
                    ? activeTabClass
                    : 'border-[#24372D] bg-[#111D18] text-[#9AA9A0] hover:text-white'
                }`}
              >
                {tab !== 'All' && <span className="text-[#718178]">{listingCategoryIcon(tab as ListingCategory)}</span>}
                <span>{tab}</span>
                <span
                  className={`ml-0.5 rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold ${
                    count > 0
                      ? 'bg-[#34D399]/20 text-[#6EE7B7]'
                      : 'bg-[#1F3429] text-[#718178]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Compact Search + Side-by-Side Mobile County/Sort Bar */}
        <div className="mb-3 grid grid-cols-2 gap-2 rounded-lg border border-[#24372D] bg-[#111D18] p-2 sm:grid-cols-[1fr_170px_170px] sm:gap-2.5 sm:p-2.5">
          <label className="relative col-span-2 block sm:col-span-1">
            <span className="sr-only">Search listings</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[#718178]" />
            <input
              value={marketSearch}
              onChange={(event) => setMarketSearch(event.target.value)}
              placeholder="Search agro-vet medicines, feeds, or listings…"
              className="h-9 w-full rounded-md border border-[#2A4033] bg-[#0B1511] pl-8 pr-3 text-base text-[#E7EFEA] outline-none focus:border-[#34D399] sm:h-10 sm:pl-9 sm:text-sm"
            />
          </label>
          <label className="min-w-0">
            <span className="sr-only">Filter by county</span>
            <select
              value={countyFilter}
              onChange={(event) => setCountyFilter(event.target.value)}
              className="h-9 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-2.5 text-xs text-[#E7EFEA] outline-none focus:border-[#34D399] sm:h-10 sm:px-3 sm:text-sm"
            >
              <option>All counties</option>
              {KENYA_COUNTIES.map((county) => <option key={county}>{county}</option>)}
            </select>
          </label>
          <label className="min-w-0">
            <span className="sr-only">Sort listings</span>
            <select
              value={listingSort}
              onChange={(event) => setListingSort(event.target.value as ListingSort)}
              className="h-9 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-2.5 text-xs text-[#E7EFEA] outline-none focus:border-[#34D399] sm:h-10 sm:px-3 sm:text-sm"
            >
              <option value="random">Random order</option>
              <option value="newest">Newest first</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
            </select>
          </label>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#829189] sm:text-xs">
          <span className="min-w-0">
            {marketLoading ? 'Syncing · ' : ''}
            <strong className="font-bold text-[#C4D0C9]">{totalVisibleCount}</strong> verified item{totalVisibleCount === 1 ? '' : 's'} ({visibleAgroProducts.length} Agro-Vet · {filteredCommunityListings.length} Community)
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 text-[10px] text-[#6EE7B7] sm:text-xs">
            <ZoomIn aria-hidden="true" className="size-3.5" />
            <span>Tap photo to zoom</span>
          </span>
        </div>

        {visibleClusters.length > 0 ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 2xl:grid-cols-5">
            {visibleAgroProducts.map((product) => (
              <AgroStoreProductCard
                key={`agro-${product.id}`}
                product={product}
                onInspect={() => openLightboxAt(`agro-${product.id}`)}
              />
            ))}
            {filteredCommunityListings.map((listing) => {
              const isOwnListing = myListingIds.has(listing.id);
              return (
                <ListingCard
                  key={listing.id}
                  listing={listing}
                  onView={() => setDialog({ kind: 'listing-details', listingId: listing.id })}
                  onInspectImage={() => openLightboxAt(listing.id)}
                  onEdit={isOwnListing ? () => setDialog({ kind: 'post-listing', listingToEdit: listing }) : undefined}
                  onDelete={isOwnListing ? () => void handleListingDeleted(listing) : undefined}
                />
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-[#24372D] bg-[#111D18] p-8 text-center">
            <p className="text-base font-bold text-[#F0F5F2]">No Agro-Vet products or listings match this filter yet</p>
            <p className="mx-auto mt-1.5 max-w-xl text-xs text-[#829189]">
              When an Agro-Vet uploads or publishes a product on the{' '}
              <Link href="/dashboard/agro-chemist" className="font-bold text-[#34D399] underline underline-offset-4">
                Agro-Vet Dashboard
              </Link>
              , it appears here automatically in real time for online purchase.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <Link
                href="/dashboard/agro-chemist"
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#34D399] px-4 py-2 text-xs font-extrabold text-[#07150F]"
              >
                🧪 Upload Product in Agro-Vet Shop <ArrowRight className="size-3.5" />
              </Link>
              {marketFilter !== 'All' && (
                <button
                  type="button"
                  onClick={() => {
                    setMarketFilter('All');
                    setCountyFilter('All counties');
                    setMarketSearch('');
                  }}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#2A4033] px-4 py-2 text-xs font-semibold text-[#C4D0C9]"
                >
                  Reset filters
                </button>
              )}
            </div>
          </div>
        )}

        {/* My Online Agro-Vet Orders & Live Fulfilment Tracker */}
        <div className="mt-8 rounded-xl border border-[#24372D] bg-[#111D18] p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#34D399]">LIVE ORDER FULFILMENT &amp; ORDER RECEIPTS</p>
              <h2 className="mt-0.5 text-base font-extrabold text-[#F0F5F2]">
                📦 My Online Agro-Vet Orders ({onlineOrders.length})
              </h2>
              <p className="text-xs text-[#829189]">
                Real-time dispatch status from the Agro-Vet shop. Log delivered medicines straight into your herd health records in one click.
              </p>
            </div>
          </div>

          {onlineOrders.length > 0 ? (
            <div className="space-y-3">
              {onlineOrders.map((order) => {
                const steps: Array<'Pending' | 'Packed' | 'Dispatched' | 'Delivered'> = [
                  'Pending',
                  'Packed',
                  'Dispatched',
                  'Delivered',
                ];
                const stepIdx = steps.indexOf(order.status);
                return (
                  <div
                    key={order.id}
                    className="rounded-lg border border-[#2A4033] bg-[#0B1511] p-4 transition-colors hover:border-[#34D399]/40"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="break-all font-mono text-xs font-black text-[#6EE7B7]">{order.id}</span>
                          <span className="rounded-full border border-[#34D399]/30 bg-[#34D399]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#6EE7B7]">
                            {order.status}
                          </span>
                          <span className="rounded-full border border-[#24372D] bg-[#111D18] px-2.5 py-0.5 text-[10px] font-semibold text-[#C4D0C9]">
                            {order.paymentMethod} {order.mpesaCode ? `· ${order.mpesaCode}` : ''}
                          </span>
                          <span className="break-words font-mono text-[10px] text-[#FCD34D]">Tax invoice: {order.etimsRef || 'Pending KRA setup'}</span>
                        </div>
                        <p className="mt-1.5 break-words text-xs font-bold text-[#F0F5F2]">
                          {order.items.map((it) => `${it.qty}× ${it.productName}`).join(' + ')}
                        </p>
                        <p className="mt-0.5 break-words text-[11px] text-[#829189]">
                          {order.shopName} · {order.fulfilment === 'delivery' ? `🚚 Farm Delivery to ${order.deliveryAddress}` : '🏪 Shop Pickup'} · Ordered {order.dateIso}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="mr-2 text-left sm:text-right">
                          <p className="text-[10px] text-[#829189]">Order Total</p>
                          <p className="font-mono text-sm font-black text-[#F0F5F2]">{formatKsh(order.total)}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveOrderReceipt(order)}
                          className="rounded-md border border-[#2A4033] bg-[#111D18] px-3 py-1.5 text-[11px] font-bold text-[#6EE7B7] hover:border-[#34D399]"
                        >
                          🧾 Order Receipt
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenAddMedicine()}
                          className="rounded-md border border-[#FB7185]/35 bg-[#FB7185]/10 px-3 py-1.5 text-[11px] font-bold text-[#FDA4AF] hover:bg-[#FB7185]/20"
                        >
                          💉 Log to Livestock Health
                        </button>
                      </div>
                    </div>

                    {/* 4-Stage Fulfilment Progress Bar */}
                    <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#1F3429] pt-2 sm:grid-cols-4">
                      {steps.map((st, idx) => {
                        const done = idx <= stepIdx;
                        return (
                          <div key={st} className="flex min-w-0 items-center gap-1.5">
                            <span
                              className={`flex size-4 shrink-0 items-center justify-center rounded-full text-[9px] font-black ${
                                done ? 'bg-[#34D399] text-[#07150F]' : 'bg-[#1F3429] text-[#718178]'
                              }`}
                            >
                              {done ? '✓' : idx + 1}
                            </span>
                            <span className={`truncate text-[10px] font-bold ${done ? 'text-[#6EE7B7]' : 'text-[#718178]'}`}>
                              {st}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title="No online Agro-Vet orders yet"
              note="Use a product card above to call the Agro-Vet shop directly and discuss your order."
            />
          )}
        </div>

        <div className="mt-8">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[#E7EFEA]">My community listings</h2>
            <span className="rounded-full border border-[#24372D] bg-[#111D18] px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-[#718178]">{myListings.length}</span>
          </div>
          {myListings.length ? (
            <div className="overflow-hidden rounded-lg border border-[#24372D]">
              <div className="divide-y divide-[#24372D]">
                {myListings.map(listing => (
                  <div key={listing.id} className="flex flex-wrap items-center justify-between gap-3 bg-[#111D18] px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-[#2A4033] text-[#C4D0C9]">{listingCategoryIcon(listing.category)}</span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#E7EFEA]">{listing.title}</p>
                        <p className="mt-0.5 text-[10px] text-[#829189]">{listing.category} · {listing.locationCounty} · {formatKsh(listing.priceKsh)}{listing.negotiable ? ' · negotiable' : ''}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`rounded-full border px-2 py-1 text-[9px] font-bold ${listing.status === 'Active' ? 'border-[#34D399]/25 bg-[#34D399]/10 text-[#6EE7B7]' : 'border-[#FBBF24]/25 bg-[#FBBF24]/10 text-[#FCD34D]'}`}>{listing.status}</span>
                      <button type="button" onClick={() => setDialog({ kind: 'listing-details', listingId: listing.id })} className="rounded-md border border-[#2A4033] px-2.5 py-1.5 text-[9px] font-semibold text-[#D4DED8] hover:border-[#34D399]">View</button>
                      <button
                        type="button"
                        onClick={() => setDialog({ kind: 'post-listing', listingToEdit: listing })}
                        aria-label={`Edit ${listing.title}`}
                        title="Edit your listing"
                        className="flex size-8 items-center justify-center rounded-md border border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FCD34D] hover:bg-[#F59E0B]/20"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button type="button" onClick={() => void handleListingDeleted(listing)} aria-label={`Remove ${listing.title}`} title="Delete your listing" className="flex size-8 items-center justify-center rounded-md border border-[#2A4033] text-[#9AA9A0] hover:border-[#FB7185]/40 hover:text-[#FDA4AF]">
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState title="You have no community listings yet" note="Post your first listing and reach farmers across Kenya." />
          )}
        </div>
      </>
    );
  };

  const renderVet = () => {
    const activePaidVets = paidVeterinarians.filter((v) => v.isPaidSubscriber && v.isVisible);
    const visibleSlots = vetBookingSlots.filter((slot) => slot.status !== 'closed');

    const handleConfirmFarmerBooking = (draft: VetAppointmentBookingDraft) => {
      createFarmerVetBooking(draft);
      setSlotToBook(null);
      setVetToBook(null);
      notify(`Appointment request sent to ${draft.vetName} for ${draft.date} at ${draft.time}.`);
    };

    const handleCancelFarmerBooking = (bookingId: string) => {
      updateVetBookingStatus(bookingId, 'cancelled');
      notify('Veterinary appointment booking cancelled.');
    };

    return (
      <>
        <SectionHeading
          eyebrow="SERVICES / VETERINARY"
          title="Vet & advisory"
          description="Connect with active, verified veterinarians in your county to book appointments or call directly."
          action={
            <button
              type="button"
              onClick={() => setVeterinarianLoadAttempt((attempt) => attempt + 1)}
              disabled={veterinariansLoading}
              className="min-h-9 rounded-md border border-[#2A4033] px-3 text-xs font-semibold text-[#D4DED8] hover:border-[#67E8F9]/50 disabled:cursor-wait disabled:opacity-60"
            >
              {veterinariansLoading ? 'Refreshing…' : 'Refresh'}
            </button>
          }
        />

        {/* 1. Active Paid Veterinarians — Rows & Columns Grid */}
        <div className="mb-7">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6EE7B7]">
                Verified veterinarians available for booking &amp; calls
              </p>
              <p className="mt-0.5 text-xs text-[#9AA9A0]">
                Active verified veterinary officers ready for on-farm visits, clinic consultations, and phone advisory.
              </p>
            </div>
            <span className="shrink-0 whitespace-nowrap rounded-full border border-[#24372D] bg-[#111D18] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#9AA9A0]">
              {activePaidVets.length} active
            </span>
          </div>

          {activePaidVets.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {activePaidVets.map((vet) => {
                const openVetSlots = visibleSlots.filter(
                  (s) => s.vetEmail.toLowerCase() === vet.vetEmail.toLowerCase() && s.status === 'open',
                );
                const cleanTel = vet.phone.replace(/[^\d+]/g, '');
                return (
                  <article
                    key={vet.vetEmail}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-[#24372D] bg-[#111D18] p-5 transition-all hover:-translate-y-0.5 hover:border-[#34D399]/50 hover:shadow-xl"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[#34D399]/30 bg-[#34D399]/10 text-[#6EE7B7]">
                            <Stethoscope className="size-5" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate text-base font-bold text-[#E7EFEA]">{vet.fullName}</h3>
                            <p className="truncate text-xs text-[#9AA9A0]">{vet.practiceName}</p>
                          </div>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#34D399]/35 bg-[#34D399]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#6EE7B7]">
                          <ShieldCheck className="size-3" /> Active
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md border border-[#24372D] bg-[#0B1511] px-2.5 py-1 text-[11px] font-semibold text-[#D4DED8]">
                          {vet.specialty}
                        </span>
                        {openVetSlots.length > 0 && (
                          <span className="rounded-md border border-[#67E8F9]/30 bg-[#67E8F9]/10 px-2 py-1 text-[10px] font-bold text-[#67E8F9]">
                            {openVetSlots.length} open slot{openVetSlots.length === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1.5 rounded-lg border border-[#24372D]/80 bg-[#0B1511]/70 p-3 text-xs text-[#C4D0C9]">
                        <p className="flex items-center gap-2">
                          <MapPin className="size-3.5 shrink-0 text-[#34D399]" />
                          <span className="truncate">{vet.county} · {vet.serviceArea}</span>
                        </p>
                        <p className="flex items-center gap-2">
                          <Clock className="size-3.5 shrink-0 text-[#34D399]" />
                          <span className="truncate">{vet.availabilityHours}</span>
                        </p>
                        <p className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="inline-flex items-center gap-2">
                            <Phone className="size-3.5 shrink-0 text-[#67E8F9]" />
                            <span className="font-mono text-[#E7EFEA]">{vet.phone}</span>
                          </span>
                          <span className="font-mono font-bold text-[#6EE7B7]">
                            KSh {vet.consultationFee.toLocaleString('en-KE')}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 border-t border-[#24372D] pt-3">
                      <button
                        type="button"
                        onClick={() => setVetToBook(vet)}
                        className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md bg-[#34D399] px-3 text-xs font-bold text-[#052E16] transition-colors hover:bg-[#6EE7B7]"
                      >
                        <CalendarDays className="size-3.5" />
                        Book vet
                      </button>
                      {cleanTel ? (
                        <a
                          href={`tel:${cleanTel}`}
                          className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border border-[#67E8F9]/35 bg-[#67E8F9]/10 px-3 text-xs font-bold text-[#67E8F9] transition-colors hover:bg-[#67E8F9]/20"
                        >
                          <Phone className="size-3.5" />
                          Call vet
                        </a>
                      ) : (
                        <span className="inline-flex min-h-9 items-center justify-center rounded-md border border-[#24372D] bg-[#0B1511] px-3 text-xs font-semibold text-[#718178]">
                          No phone
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-[#24372D] bg-[#111D18] p-6 text-center">
              <p className="text-sm font-semibold text-[#E7EFEA]">No active verified veterinarians currently visible</p>
              <p className="mt-1 text-xs text-[#9AA9A0]">
                Active verified veterinarians automatically appear here in rows and columns for direct booking and phone calls.
              </p>
            </div>
          )}
        </div>

        {/* 2. Published Specific Vet Booking Slots — Rows & Columns Grid */}
        {visibleSlots.length > 0 && (
          <div className="mb-7">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#67E8F9]">
                  Published appointment time slots
                </p>
                <p className="mt-0.5 text-xs text-[#9AA9A0]">
                  Specific date and time windows opened by veterinarians for immediate booking.
                </p>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full border border-[#24372D] bg-[#111D18] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#9AA9A0]">
                {visibleSlots.filter((s) => s.status === 'open').length} open
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visibleSlots.map((slot) => {
                const isOpen = slot.status === 'open';
                const cleanTel = (slot.phone || '').replace(/[^\d+]/g, '');
                return (
                  <div
                    key={slot.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#24372D] bg-[#111D18] p-4 transition-colors hover:border-[#34D399]/50"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#E7EFEA]">{slot.vetName}</p>
                          <p className="text-[11px] text-[#9AA9A0]">{slot.practiceName}</p>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                            isOpen
                              ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]'
                              : 'border-[#67E8F9]/35 bg-[#67E8F9]/10 text-[#67E8F9]'
                          }`}
                        >
                          {isOpen ? 'Available' : 'Booked'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded border border-[#24372D] bg-[#0B1511] px-2 py-0.5 text-[11px] font-semibold text-[#D4DED8]">
                          {slot.serviceType}
                        </span>
                        <span className="font-mono text-xs font-bold text-[#6EE7B7]">
                          KSh {slot.fee.toLocaleString('en-KE')}
                        </span>
                      </div>

                      <div className="space-y-1 text-xs text-[#9AA9A0]">
                        <p className="font-mono text-[#C4D0C9]">
                          {slot.date} · {slot.startTime} – {slot.endTime}
                        </p>
                        <p>{slot.location}{slot.phone ? ` · ${slot.phone}` : ''}</p>
                      </div>

                      {slot.notes && (
                        <p className="text-xs leading-relaxed text-[#9AA9A0]">{slot.notes}</p>
                      )}
                    </div>

                    <div className={`grid gap-2 border-t border-[#24372D] pt-3 ${cleanTel ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      <button
                        type="button"
                        disabled={!isOpen}
                        onClick={() => setSlotToBook(slot)}
                        className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-bold transition-colors ${
                          isOpen
                            ? 'bg-[#34D399] text-[#052E16] hover:bg-[#6EE7B7]'
                            : 'cursor-not-allowed border border-[#24372D] bg-[#0B1511] text-[#718178]'
                        }`}
                      >
                        <CalendarDays className="size-3.5" />
                        {isOpen ? 'Book slot' : 'Booked'}
                      </button>
                      {cleanTel && (
                        <a
                          href={`tel:${cleanTel}`}
                          className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border border-[#67E8F9]/35 bg-[#67E8F9]/10 px-3 text-xs font-bold text-[#67E8F9] hover:bg-[#67E8F9]/20"
                        >
                          <Phone className="size-3.5" />
                          Call vet
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. Farmer's Submitted Vet Bookings */}
        {myVetBookings.length > 0 && (
          <div className="mb-6 rounded-xl border border-[#24372D] bg-[#111D18] p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#67E8F9]">
                My vet bookings
              </p>
              <span className="font-mono text-[11px] text-[#9AA9A0]">
                {myVetBookings.length} booking{myVetBookings.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {myVetBookings.map((booking) => (
                <div
                  key={booking.id}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-[#24372D] bg-[#0B1511] p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#E7EFEA]">{booking.vetName}</p>
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                          booking.status === 'confirmed'
                            ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]'
                            : booking.status === 'pending'
                            ? 'border-[#FBBF24]/35 bg-[#FBBF24]/10 text-[#FCD34D]'
                            : booking.status === 'cancelled'
                            ? 'border-[#FB7185]/35 bg-[#FB7185]/10 text-[#FDA4AF]'
                            : 'border-[#22D3EE]/35 bg-[#22D3EE]/10 text-[#67E8F9]'
                        }`}
                      >
                        {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
                      </span>
                      <span className="text-[11px] text-[#9AA9A0]">{booking.type}</span>
                    </div>
                    <p className="text-xs text-[#C4D0C9]">
                      Animal: {booking.patient} · <span className="font-mono">{booking.date} {booking.time}</span> ·{' '}
                      <span className="font-mono font-semibold text-[#6EE7B7]">KSh {booking.fee.toLocaleString('en-KE')}</span>
                    </p>
                    {booking.notes && (
                      <p className="text-[11px] text-[#9AA9A0]">{booking.notes}</p>
                    )}
                  </div>
                  {booking.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleCancelFarmerBooking(booking.id)}
                      className="self-start rounded-md border border-[#FB7185]/35 bg-[#FB7185]/10 px-3 py-1.5 text-[11px] font-semibold text-[#FDA4AF] hover:bg-[#FB7185]/20 sm:self-center"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {veterinariansError && (
          <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FB7185]/35 bg-[#FB7185]/10 px-4 py-3 text-xs text-[#FECDD3]">
            <span>{veterinariansError}</span>
            <button
              type="button"
              onClick={() => setVeterinarianLoadAttempt((attempt) => attempt + 1)}
              className="rounded-md border border-[#FB7185]/45 px-3 py-1 font-semibold text-white hover:bg-[#FB7185]/20"
            >
              Retry
            </button>
          </div>
        )}

        {/* Existing Connected Directory Cards (if any loaded) */}
        {veterinarians.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {veterinarians.map((veterinarian) => (
              <ProviderCard key={veterinarian.ownerId} provider={veterinarian} />
            ))}
          </div>
        )}

        {(slotToBook || vetToBook) && (
          <FarmerBookVetModal
            slot={slotToBook}
            vet={vetToBook}
            farmerEmail={email}
            animals={animals.map((a) => ({
              id: a.id,
              name: a.name,
              tag: a.tagNumber,
              species: a.species,
              breed: a.breed,
            }))}
            onClose={() => {
              setSlotToBook(null);
              setVetToBook(null);
            }}
            onConfirmBooking={handleConfirmFarmerBooking}
          />
        )}
      </>
    );
  };

  const renderExpenses = () => (
    <FarmerExpensesSection
      animals={animals}
      mergedMilkRecords={mergedMilkRecords}
      medicineRecords={medicineRecords}
      ledger={localLedger}
      syncStatus={ledgerSyncStatus}
      dateToday={dateToday}
      onUpdatePricing={handleUpdateMilkPricing}
      onSaveExpense={handleSaveExpense}
      onDeleteExpense={handleDeleteExpense}
      onSaveOtherIncome={handleSaveOtherIncome}
      onDeleteOtherIncome={handleDeleteOtherIncome}
      onDeleteMilkEntry={handleDeleteMilkEntry}
      onOpenAddMilk={handleOpenAddMilk}
      onNotify={notify}
    />
  );

  const renderFinance = () => (
    <FarmerFinanceSection
      key={`${financeTabRequest.tab}-${financeTabRequest.seq}`}
      animals={animals}
      milkRecords={mergedMilkRecords}
      medicineRecords={medicineRecords}
      farmName={farmName}
      farmLocation={farmLocation}
      farmType={farmType}
      primarySpecies={primarySpecies}
      currency={currency}
      dateToday={dateToday}
      initialTab={financeTabRequest.tab}
      onNotify={notify}
      onNavigateSection={(section) => selectSection(section)}
    />
  );

  const handleToggleWeeklyReportEmail = async () => {
    const nextReportEnabled = !notifications.report;
    const nextNotifications = { ...notifications, report: nextReportEnabled };
    setNotifications(nextNotifications);
    try {
      await saveFarmerSettingsToSupabase({
        notifications: nextNotifications,
        language,
        currency,
        units,
        appearance,
        privacy,
        dataSharing,
        milkChartPeriod: milkPeriod,
      });
      setAccountSyncError('');
      notify(nextReportEnabled ? 'Weekly Monday reports enabled.' : 'Weekly Monday reports paused.');
    } catch (cause) {
      setNotifications(notifications);
      notify(cause instanceof FarmerAccountError ? cause.message : 'Could not update weekly report preference.');
    }
  };

  const handleSendOrSaveWeeklyReport = async () => {
    setWeeklyReportBusy(true);
    setWeeklyReportsError('');
    try {
      const result = await sendOrSaveWeeklyReport();
      setWeeklyReports((current) => [result.report, ...current.filter((item) => item.id !== result.report.id)].slice(0, 5));
      notify(result.message);
    } catch (cause) {
      const msg = cause instanceof WeeklyReportError ? cause.message : 'Could not save or send weekly report.';
      setWeeklyReportsError(msg);
      notify(msg);
    } finally {
      setWeeklyReportBusy(false);
    }
  };

  const renderAnalytics = () => {
    const week = lastSevenDays();
    const weekTotal = roundLitres(
      mergedMilkRecords.reduce(
        (total, record) => (week.some((day) => day.iso === record.recordedOn) ? total + record.amountLitres : total),
        0,
      ),
    );
    const weekMilkCount = mergedMilkRecords.filter((record) => week.some((day) => day.iso === record.recordedOn)).length;

    const weekStartMs = new Date(`${week[0].iso}T00:00:00`).getTime();
    const prevWeekTotal = mergedMilkRecords.reduce((total, record) => {
      const at = new Date(`${record.recordedOn}T00:00:00`).getTime();
      if (at < weekStartMs && at >= weekStartMs - 7 * 86_400_000) total += record.amountLitres;
      return total;
    }, 0);
    const weekPct = prevWeekTotal > 0 ? Math.round((weekTotal / prevWeekTotal - 1) * 100) : null;

    const animalById = new Map(animals.map((animal) => [animal.id, animal]));
    const producerTotals = new Map<string, number>();
    for (const record of mergedMilkRecords) {
      if (week.some((day) => day.iso === record.recordedOn)) {
        producerTotals.set(record.animalId, (producerTotals.get(record.animalId) ?? 0) + record.amountLitres);
      }
    }
    const topProducers = [...producerTotals.entries()]
      .map(([id, litres]) => ({ animal: animalById.get(id), litres }))
      .filter((entry): entry is { animal: Animal; litres: number } => Boolean(entry.animal))
      .sort((a, b) => b.litres - a.litres)
      .slice(0, 5);
    const maxProducer = topProducers[0]?.litres ?? 1;

    const dueCount = animals.filter((animal) => animal.status === 'Due soon').length;
    const needsCount = animals.filter((animal) => animal.status === 'Needs attention').length;
    const healthyPct = animals.length ? Math.round((healthyCount / animals.length) * 100) : 0;
    const duePct = animals.length ? Math.round((dueCount / animals.length) * 100) : 0;
    const needsPct = animals.length ? Math.max(0, 100 - healthyPct - duePct) : 0;
    const donutSegs: [number, string][] = animals.length
      ? ([[healthyPct, '#34D399'], [duePct, '#FBBF24'], [needsPct, '#FB7185']] as [number, string][]).filter(([pct]) => pct > 0)
      : [[100, '#24372D']];
    let acc = 0;
    const donutGradient = `conic-gradient(${donutSegs.map(([pct, color]) => {
      const from = acc;
      acc += pct;
      return `${color} ${from}% ${acc}%`;
    }).join(', ')})`;

    const treatmentCount = medicineRecords.length;
    const treatmentsThisWeek = medicineRecords.filter((record) => week.some((day) => day.iso === record.givenOn)).length;
    const medCatCounts = new Map<string, number>();
    for (const record of medicineRecords) medCatCounts.set(record.category, (medCatCounts.get(record.category) ?? 0) + 1);
    const topMedCats = [...medCatCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);

    const speciesTotals = new Map<string, number>();
    for (const animal of animals) speciesTotals.set(animal.species, (speciesTotals.get(animal.species) ?? 0) + 1);
    const speciesOrdered = [...speciesTotals.entries()].sort((a, b) => b[1] - a[1]);
    const speciesColor: Record<string, string> = { Cow: '#34D399', Goat: '#67E8F9', Sheep: '#FBBF24', Poultry: '#FB7185', Pig: '#93C5FD' };

    const lactating = animals.filter((animal) => animal.breedingStatus === 'Lactating').length;
    const pregnant = animals.filter((animal) => animal.breedingStatus === 'Pregnant').length;
    const dryCount = animals.filter((animal) => animal.breedingStatus === 'Dry').length;
    const bredCount = animals.filter((animal) => animal.breedingStatus === 'Bred' || animal.breedingStatus === 'Open').length;

    const todayMs = new Date(dateToday).getTime();
    const upcomingCalvings = animals
      .map((animal) => ({
        animal,
        days: animal.expectedDeliveryDate ? Math.round((new Date(animal.expectedDeliveryDate).getTime() - todayMs) / 86_400_000) : Infinity,
      }))
      .filter((entry) => entry.days <= 60)
      .sort((a, b) => a.days - b.days);
    const nearestCalving = upcomingCalvings[0];

    const assetValue = animals.reduce((total, animal) => total + (animal.purchasePriceKsh ?? 0), 0);
    const valuedCount = animals.filter((animal) => animal.purchasePriceKsh != null).length;
    const assetLabel = assetValue >= 1_000_000
      ? `KSh ${(assetValue / 1_000_000).toFixed(1)}M`
      : assetValue >= 1000
        ? `KSh ${Math.round(assetValue / 1000)}K`
        : `KSh ${assetValue}`;

    const description = animals.length || weekTotal || treatmentsThisWeek
      ? `You logged ${weekTotal.toLocaleString('en-KE')} L of milk across ${weekMilkCount} record${weekMilkCount === 1 ? '' : 's'} this week${treatmentsThisWeek ? ` and ${treatmentsThisWeek} treatment${treatmentsThisWeek === 1 ? '' : 's'}` : ''}.${topProducers[0] ? ` Your top producer is ${topProducers[0].animal.name}.` : ''}`
      : 'Add animals and start logging milk and treatments to unlock performance summaries.';

    const milkByDate = new Map<string, number>();
    for (const record of mergedMilkRecords) milkByDate.set(record.recordedOn, (milkByDate.get(record.recordedOn) ?? 0) + record.amountLitres);
    const nowDate = new Date();
    const milkBuckets = buildMilkBuckets(milkPeriod, milkByDate, nowDate);
    const periodTotal = milkBuckets.reduce((total, bucket) => total + bucket.value, 0);
    const periodAvg = periodTotal / milkBuckets.length;
    const periodPeak = milkBuckets.reduce((best, bucket) => (bucket.value > best.value ? bucket : best), milkBuckets[0]);
    const periodCurrent = milkBuckets[milkBuckets.length - 1]?.value ?? 0;
    const periodPrevious = milkBuckets.length > 1 ? (milkBuckets[milkBuckets.length - 2]?.value ?? 0) : 0;
    const dropAlert = periodPrevious > 0 && periodCurrent < periodPrevious * 0.6;
    const periodNoun =
      milkPeriod === 'daily'
        ? 'day'
        : milkPeriod === 'weekly'
          ? 'week'
          : milkPeriod === 'monthly'
            ? 'month'
            : 'year';
    const periodSummary =
      milkPeriod === 'daily'
        ? `You averaged ${periodAvg.toFixed(1)} L/day across the last ${milkBuckets.length} days.`
        : milkPeriod === 'weekly'
          ? `You produced ${periodTotal.toLocaleString('en-KE')} L across the last ${milkBuckets.length} weeks — ${Math.round(periodTotal / milkBuckets.length).toLocaleString('en-KE')} L/week average.`
          : milkPeriod === 'monthly'
            ? `You produced ${periodTotal.toLocaleString('en-KE')} L across the last ${milkBuckets.length} months — ${Math.round(periodTotal / milkBuckets.length).toLocaleString('en-KE')} L/month average.`
            : `You produced ${periodTotal.toLocaleString('en-KE')} L across the last ${milkBuckets.length} years — ${Math.round(periodTotal / milkBuckets.length).toLocaleString('en-KE')} L/year average.`;
    const handleExport = () => {
      downloadCsv(`milk-production-${milkPeriod}.csv`, ['Period', 'Litres'], milkBuckets.map((bucket) => [bucket.iso, String(bucket.value)]));
      notify(`${milkPeriod.charAt(0).toUpperCase()}${milkPeriod.slice(1)} milk report downloaded.`);
    };
    const reportStartDate = new Date(nowDate);
    reportStartDate.setDate(reportStartDate.getDate() - 6);
    const reportStartIso = reportStartDate.toISOString().split('T')[0];
    const reportRange = `${milkBucketLabel(reportStartIso)} – ${milkBucketLabel(dateToday)}`;
    const weeklyReportRows: string[][] = [
      ['Covered period', reportRange],
      ['Milk produced', `${weekTotal.toLocaleString('en-KE')} L`],
      ['vs previous week', weekPct !== null ? `${weekPct >= 0 ? '+' : ''}${weekPct}%` : 'No previous data'],
      ['Milk records', String(weekMilkCount)],
      ['Average per day', `${(weekTotal / Math.max(weekMilkCount, 1)).toFixed(1)} L`],
      ['Top producer', topProducers[0] ? `${topProducers[0].animal.name} (${topProducers[0].litres.toLocaleString('en-KE')} L)` : 'None yet'],
      ['Treatments logged', String(treatmentsThisWeek)],
      ['Herd health', animals.length ? `${healthyPct}% (${healthyCount}/${animals.length})` : 'No animals yet'],
      ['Herd size', `${animals.length} animal${animals.length === 1 ? '' : 's'}`],
    ];

    return (
      <>
        <SectionHeading
          eyebrow="FARM / INSIGHTS"
          title="Farm insights"
          description={description}
          action={<button type="button" onClick={handleExport} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[#2A4033] px-3 text-xs font-semibold text-[#C4D0C9] hover:border-[#34D399]"><Download className="size-4" /> Export report</button>}
        />

        {(animalsError || recordsError) && (
          <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FBBF24]/40 bg-[#FBBF24]/10 p-3.5 text-xs text-[#FDE68A]">
            <span className="inline-flex items-center gap-2"><AlertTriangle className="size-4 shrink-0 text-[#FBBF24]" /> {animalsError || recordsError}</span>
            <button type="button" onClick={() => setAnimalLoadAttempt((n) => n + 1)} className="rounded-md border border-[#FBBF24]/40 bg-[#0B1511] px-3 py-1.5 font-bold text-[#FCD34D] hover:bg-[#111D18]">Retry</button>
          </div>
        )}

        <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <MetricCard
            label="Milk this week"
            value={`${weekTotal.toLocaleString('en-KE')} L`}
            detail={
              weekPct !== null
                ? weekPct === 0
                  ? '0% vs last week'
                  : `${weekPct > 0 ? '▲' : '▼'} ${Math.abs(weekPct)}% vs last week`
                : 'No milk logged last week'
            }
            icon={Droplets}
            tone="cyan"
          />
          <MetricCard label="Herd health" value={`${healthyPct}%`} detail={`${healthyCount} healthy · ${attentionCount} need attention`} icon={HeartPulse} tone="green" />
          <MetricCard label="Treatments this week" value={String(treatmentsThisWeek)} detail={treatmentCount ? `Total logged: ${treatmentCount}${topMedCats[0] ? ` · ${topMedCats[0][0]}` : ''}` : 'No treatments logged yet'} icon={Beaker} tone="amber" />
          <MetricCard label="Herd asset value" value={assetLabel} detail={valuedCount ? `Based on ${valuedCount} recorded purchase${valuedCount === 1 ? '' : 's'}` : 'No purchase values recorded'} icon={Coins} tone="blue" />
        </div>

        <section aria-label="Insights charts" className="mb-4 grid gap-3 lg:grid-cols-3">
          <Panel
            title="Milk production"
            icon={Milk}
            className="lg:col-span-2"
            action={
              <div className="grid w-full grid-cols-4 gap-1 rounded-md border border-[#24372D] bg-[#0B1511] p-0.5 sm:flex sm:w-auto sm:items-center">
                {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      setMilkPeriod(option);
                      void saveFarmerMilkPeriodToSupabase(option);
                    }}
                    className={`rounded px-1.5 py-1 text-[9px] font-bold uppercase tracking-wide transition-colors sm:px-2.5 ${milkPeriod === option ? 'bg-[#34D399]/15 text-[#6EE7B7]' : 'text-[#718178] hover:text-white'}`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            }
          >
            <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
              <p className="text-[11px] leading-relaxed text-[#829189]">
                {periodSummary}{' '}
                {dropAlert ? (
                  <span className="ml-1 inline-flex items-center gap-1 rounded border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-1.5 py-0.5 text-[9px] font-bold text-[#FCD34D]">
                    <ArrowUpRight className="size-3 rotate-90" /> Down {Math.round((1 - periodCurrent / periodPrevious) * 100)}% {milkPeriod === 'daily' ? 'vs yesterday' : milkPeriod === 'weekly' ? 'vs last week' : milkPeriod === 'monthly' ? 'vs last month' : 'vs last year'}
                  </span>
                ) : (
                  <span className="ml-1 inline-flex items-center gap-1 rounded border border-[#34D399]/30 bg-[#34D399]/10 px-1.5 py-0.5 text-[9px] font-bold text-[#6EE7B7]">
                    <Activity className="size-3" /> {periodCurrent.toLocaleString('en-KE')} L latest {periodNoun}
                  </span>
                )}
              </p>
              <button type="button" onClick={handleExport} className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#2A4033] px-2.5 py-1 text-[9px] font-semibold text-[#C4D0C9] hover:border-[#34D399]"><Download className="size-3" /> Export CSV</button>
            </div>

            {periodTotal > 0 ? (
              <MilkAreaChart buckets={milkBuckets} />
            ) : (
              <p className="py-10 text-center text-xs leading-relaxed text-[#829189]">No milk logged in this period. Start logging and the trend curve will appear here.</p>
            )}

            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#24372D]/80 pt-3 text-center">
              <div>
                <p className="text-[8.5px] font-bold uppercase tracking-[0.12em] text-[#718178]">Average</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-[#E7EFEA]">{periodAvg.toFixed(periodAvg >= 1000 ? 0 : 1)} L</p>
              </div>
              <div>
                <p className="text-[8.5px] font-bold uppercase tracking-[0.12em] text-[#718178]">Peak</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-[#6EE7B7]">{periodPeak.value.toLocaleString('en-KE')} L</p>
              </div>
              <div>
                <p className="text-[8.5px] font-bold uppercase tracking-[0.12em] text-[#718178]">Total</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-[#E7EFEA]">{periodTotal.toLocaleString('en-KE')} L</p>
              </div>
            </div>
          </Panel>

          <Panel title="Top producers" icon={Beef} action={topProducers.length > 0 && <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#829189]">This week</span>}>
            {topProducers.length ? (
              topProducers.map(({ animal, litres }, index) => (
                <div key={animal.id} className="mb-3 last:mb-0">
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-[#C4D0C9]"><span className="font-mono text-[#718178]">{String(index + 1).padStart(2, '0')}</span> <span className="font-semibold">{animal.name}</span> <span className="text-[#718178]">({animal.tagNumber})</span></span>
                    <span className="shrink-0 font-mono font-bold text-[#6EE7B7]">{litres.toLocaleString('en-KE')} L</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[#24372D]">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#087B52] to-[#6EE7B7]" style={{ width: `${(litres / maxProducer) * 100}%` }} />
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs leading-relaxed text-[#829189]">Producers will rank here once you log milk this week.</p>
            )}
          </Panel>

          <Panel title="Health snapshot" icon={HeartPulse} action={<span className="shrink-0 whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.14em] text-[#829189]">{animals.length} animals</span>}>
            <div className="flex items-center gap-3 sm:gap-5">
              <div className="relative size-24 shrink-0 rounded-full sm:size-28" style={{ background: donutGradient }}>
                <div className="absolute inset-2.5 grid place-items-center rounded-full bg-[#111D18]">
                  <span className="text-base font-black text-[#F0F5F2] sm:text-lg">{animals.length ? `${healthyPct}%` : '—'}</span>
                </div>
              </div>
              <div className="min-w-0 flex-1 space-y-2.5">
                {[
                  { label: 'Healthy', value: healthyCount, dot: '#34D399' },
                  { label: 'Due soon', value: dueCount, dot: '#FBBF24' },
                  { label: 'Needs attention', value: needsCount, dot: '#FB7185' },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-[#C4D0C9]"><span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: row.dot }} /><span className="truncate">{row.label}</span></span>
                    <span className="shrink-0 font-mono font-bold text-[#E7EFEA]">{row.value}</span>
                  </div>
                ))}
              </div>
            </div>
            <p className="mt-4 border-t border-[#24372D]/80 pt-3 text-[11px] leading-relaxed text-[#829189]">
              {attentionCount > 0 ? `${attentionCount} animal${attentionCount === 1 ? '' : 's'} ${attentionCount === 1 ? 'is' : 'are'} due for a follow-up or treatment.` : 'Your herd is fully healthy — all animals are up to date.'}
            </p>
          </Panel>

          <Panel title="Treatment activity" icon={Beaker} action={<span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#829189]">All time: {treatmentCount}</span>}>
            <p className="text-4xl font-black tracking-tight text-[#F0F5F2]">{treatmentsThisWeek}</p>
            <p className="mt-1 text-[11px] text-[#829189]">treatments logged in the last 7 days</p>
            {topMedCats.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {topMedCats.map(([category, count]) => (
                  <span key={category} className="rounded-md border border-[#24372D] bg-[#0B1511] px-2.5 py-1 text-[10px] font-semibold text-[#AEBBB3]">
                    {category} · {count}
                  </span>
                ))}
              </div>
            )}
            {treatmentCount === 0 && <p className="mt-3 text-xs leading-relaxed text-[#829189]">Log medicine records and they will be summarised here.</p>}
          </Panel>

          <Panel title="Herd composition" icon={Activity} action={animals.length > 0 && <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#829189]">{animals.length} animals</span>}>
            {speciesOrdered.length ? (
              speciesOrdered.map(([name, count]) => (
                <DistributionRow key={name} label={name} value={count} total={speciesOrdered[0][1]} color={speciesColor[name] ?? '#9AA9A0'} />
              ))
            ) : (
              <p className="text-xs leading-relaxed text-[#829189]">Add animals to see how your herd is made up across species.</p>
            )}
          </Panel>

          <Panel title="Breeding radar" icon={CalendarDays} action={nearestCalving ? <span className="text-[10px] font-bold text-[#FCD34D]">Next · {nearestCalving.animal.name}</span> : undefined}>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Lactating', value: lactating, icon: Milk },
                { label: 'Pregnant', value: pregnant, icon: Baby },
                { label: 'Dry', value: dryCount, icon: Leaf },
                { label: 'Bred / open', value: bredCount, icon: Sprout },
              ].map(({ label, value, icon: ChipIcon }) => (
                <div key={label} className="flex items-center gap-2 rounded-md border border-[#24372D] bg-[#0B1511] px-2.5 py-2">
                  <ChipIcon className="size-3.5 text-[#67E8F9]" />
                  <span className="text-[10px] text-[#829189]">{label}</span>
                  <span className="ml-auto font-mono text-xs font-bold text-[#E7EFEA]">{value}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 border-t border-[#24372D]/80 pt-3">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#829189]">Calving soon · next 60 days</p>
              {upcomingCalvings.length ? (
                <>
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="truncate font-semibold text-[#C4D0C9]">{nearestCalving?.animal.name} <span className="font-normal text-[#718178]">({nearestCalving?.animal.tagNumber})</span></span>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold ${(nearestCalving?.days ?? 0) < 0 ? 'border-[#FB7185]/25 bg-[#FB7185]/10 text-[#FDA4AF]' : 'border-[#FBBF24]/25 bg-[#FBBF24]/10 text-[#FCD34D]'}`}>
                      {(nearestCalving?.days ?? 0) < 0 ? `${Math.abs(nearestCalving?.days ?? 0)}d overdue` : (nearestCalving?.days ?? 0) === 0 ? 'Due today' : `Due in ${nearestCalving?.days}d`}
                    </span>
                  </div>
                  {upcomingCalvings.length > 1 && <p className="mt-2 text-[10px] text-[#829189]">+{upcomingCalvings.length - 1} more expected this window</p>}
                </>
              ) : (
                <p className="text-[11px] text-[#829189]">No calvings expected in the next two months.</p>
              )}
            </div>
          </Panel>
        </section>

        <Panel
          title="Weekly email report"
          icon={Mail}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleToggleWeeklyReportEmail()}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[10px] font-bold transition-colors ${
                  notifications.report
                    ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#6EE7B7]'
                    : 'border-[#24372D] bg-[#0B1511] text-[#829189] hover:text-white'
                }`}
              >
                <Check className="size-3" /> {notifications.report ? 'Mondays: On' : 'Mondays: Paused'}
              </button>
              <span className="hidden items-center gap-1.5 rounded-md border border-[#24372D] bg-[#0B1511] px-2.5 py-1 text-[10px] text-[#9AA9A0] sm:inline-flex">
                <Mail className="size-3 text-[#67E8F9]" /> {email}
              </span>
            </div>
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-bold text-[#F0F5F2]">Your ranch, delivered to your inbox</p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={weeklyReportBusy}
                onClick={() => void handleSendOrSaveWeeklyReport()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#34D399] px-3 py-1.5 text-[11px] font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7] disabled:cursor-wait disabled:opacity-60"
              >
                <Mail className="size-3.5" /> {weeklyReportBusy ? 'Saving & sending…' : 'Send / save report now'}
              </button>
              <button
                type="button"
                onClick={() => downloadCsv(`weekly-herd-report-${dateToday}.csv`, ['Metric', 'Value'], weeklyReportRows)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#2A4033] px-2.5 py-1.5 text-[10px] font-semibold text-[#C4D0C9] hover:border-[#34D399]"
              >
                <Download className="size-3.5" /> Download CSV
              </button>
            </div>
          </div>

          {weeklyReportsError && (
            <div role="alert" className="mt-3 flex items-center gap-2 rounded-lg border border-[#FBBF24]/35 bg-[#FBBF24]/10 px-3 py-2 text-[11px] text-[#FDE68A]">
              <AlertTriangle className="size-3.5 shrink-0 text-[#FBBF24]" />
              <span>{weeklyReportsError}</span>
            </div>
          )}

          <div className="mt-4 overflow-hidden rounded-xl border border-[#24372D] bg-[#0B1511]">
            <div className="flex items-center justify-between border-b border-[#24372D] px-4 py-2.5">
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-[#FB7185]" />
                <span className="size-2.5 rounded-full bg-[#FBBF24]" />
                <span className="size-2.5 rounded-full bg-[#34D399]" />
              </div>
              <span className="text-[9px] font-medium tracking-wide text-[#718178]">news@olerairanchly.farm</span>
            </div>
            <div className="px-4 py-4">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#829189]">Subject</p>
              <p className="mt-1 text-sm font-bold text-[#F0F5F2]">Your ranch at a glance — {reportRange} <span className="ml-1 inline-flex items-center gap-1 rounded bg-[#34D399]/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#6EE7B7]"><Sparkles className="size-3" /> OleraiRanchly</span></p>

              <p className="mt-3 text-xs leading-relaxed text-[#9AA9A0]">
                Hi there, here is your weekly summary. You produced <span className="font-bold text-[#E7EFEA]">{weekTotal.toLocaleString('en-KE')} L</span> of milk across {weekMilkCount} record{weekMilkCount === 1 ? '' : 's'}
                {weekPct !== null ? <>, <span className={weekPct < 0 ? 'font-bold text-[#FCD34D]' : 'font-bold text-[#6EE7B7]'}>{weekPct >= 0 ? '+' : ''}{weekPct}%</span> vs the previous week</> : ''}.
                {topProducers[0] && <> <span className="text-[#C4D0C9]">{topProducers[0].animal.name}</span> led the herd with a steady output.</>}
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: 'Milk produced', value: `${weekTotal.toLocaleString('en-KE')} L`, tone: 'text-[#6EE7B7]' },
                  { label: 'vs last week', value: weekPct !== null ? `${weekPct >= 0 ? '+' : ''}${weekPct}%` : '—', tone: weekPct !== null && weekPct < 0 ? 'text-[#FCD34D]' : 'text-[#6EE7B7]' },
                  { label: 'Top producer', value: topProducers[0] ? topProducers[0].animal.name : 'None yet', tone: 'text-[#E7EFEA]' },
                  { label: 'Herd health', value: animals.length ? `${healthyPct}%` : '—', tone: healthyPct >= 80 ? 'text-[#6EE7B7]' : 'text-[#FCD34D]' },
                ].map((metric) => (
                  <div key={metric.label} className="rounded-lg border border-[#24372D] bg-[#111D18] p-3">
                    <p className="text-[8.5px] font-bold uppercase tracking-[0.12em] text-[#718178]">{metric.label}</p>
                    <p className={`mt-1 truncate text-base font-bold ${metric.tone}`}>{metric.value}</p>
                  </div>
                ))}
              </div>

              <p className="mt-4 border-t border-[#24372D] pt-3 text-[10px] leading-relaxed text-[#829189]">
                Recipient: <span className="font-semibold text-[#C4D0C9]">{email}</span> · Weekly schedule is <span className="font-semibold text-[#E7EFEA]">{notifications.report ? 'enabled' : 'paused'}</span> in your account settings. Click <strong className="text-[#E7EFEA]">Send / save report now</strong> to archive a verified snapshot in Supabase (and deliver via email when <code className="text-[#67E8F9]">RESEND_API_KEY</code> is set).
              </p>
            </div>
          </div>

          {weeklyReports.length > 0 && (
            <div className="mt-4 border-t border-[#24372D] pt-3.5">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#829189]">Recent Supabase report snapshots</p>
              <div className="space-y-2">
                {weeklyReports.map((rep) => (
                  <div key={rep.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#24372D] bg-[#0B1511] px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#E7EFEA]">{rep.periodStart} → {rep.periodEnd}</p>
                      <p className="text-[10px] text-[#829189]">{rep.milkTotalLitres.toLocaleString('en-KE')} L · {rep.treatmentsCount} treatments · {rep.healthyPct}% healthy</p>
                    </div>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                      rep.deliveryStatus === 'sent'
                        ? 'border-[#34D399]/40 bg-[#34D399]/15 text-[#6EE7B7]'
                        : rep.deliveryStatus === 'failed'
                          ? 'border-[#FB7185]/40 bg-[#FB7185]/15 text-[#FDA4AF]'
                          : 'border-[#60A5FA]/40 bg-[#60A5FA]/15 text-[#93C5FD]'
                    }`}>
                      {rep.deliveryStatus}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Panel>
      </>
    );
  };

  const renderCommunity = () => (
    <FarmerCommunitySection
      email={email}
      farmerName={displayName}
      farmerLocation={farmLocation}
      onNotify={notify}
      onOpenVet={() => selectSection('vet')}
    />
  );

  const renderProfile = () => {
    const initials = displayName.split(' ').filter(Boolean).slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase() || 'F';
    const profileStats: { label: string; value: string; detail: string; icon: LucideIcon; tone: 'green' | 'amber' | 'cyan' | 'blue' }[] = [
      { label: 'Herd size', value: String(animals.length), detail: animals.length === 1 ? 'animal saved' : 'animals saved', icon: Beef, tone: 'green' },
      { label: 'Healthy', value: String(healthyCount), detail: 'current status', icon: HeartPulse, tone: 'cyan' },
      { label: 'Milk today', value: milkToday ? `${milkToday} L` : '0 L', detail: milkToday ? 'production logged' : 'nothing logged yet', icon: Milk, tone: 'blue' },
      { label: 'Listings', value: String(myListings.length), detail: myListings.length === 1 ? 'active listing' : 'active listings', icon: ShoppingBag, tone: 'amber' },
    ];
    const toneRing: Record<'green' | 'amber' | 'cyan' | 'blue', string> = {
      green: 'border-[#34D399]/25 bg-[#34D399]/10 text-[#6EE7B7]',
      amber: 'border-[#FBBF24]/25 bg-[#FBBF24]/10 text-[#FCD34D]',
      cyan: 'border-[#22D3EE]/25 bg-[#22D3EE]/10 text-[#67E8F9]',
      blue: 'border-[#60A5FA]/25 bg-[#60A5FA]/10 text-[#93C5FD]',
    };

    const profileFields = [
      { filled: profileName.trim().length > 0 && profileName.trim().toLowerCase() !== 'farmer', label: 'Full name' },
      { filled: profilePhone.replace(/\D/g, '').length >= 9, label: 'Phone number' },
      { filled: farmName.trim().length > 0, label: 'Farm / ranch name' },
      { filled: farmLocation.trim().length > 0 && farmLocation !== 'Location not set', label: 'County / location' },
      { filled: primarySpecies.trim().length > 0, label: 'Primary livestock' },
      { filled: profileBio.trim().length > 0, label: 'About your farm' },
      { filled: !!profilePhoto, label: 'Profile photo' },
      { filled: farmAcreage.trim().length > 0, label: farmType === 'Ranch' ? 'Ranch acreage' : 'Plot size' },
      { filled: farmingExperience.trim().length > 0, label: 'Farming experience' },
    ];
    const profileCompletion = Math.round((profileFields.filter(field => field.filled).length / profileFields.length) * 100);
    const nextMissing = profileFields.find(field => !field.filled)?.label;

    const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      void handleProfilePhotoUpload(file);
      e.target.value = '';
    };

    return (
      <>
        <SectionHeading
          eyebrow="ACCOUNT / PROFILE"
          title="My profile"
          description="Manage how you appear across your ranch workspace. Changes save directly to your account."
          action={
            <span className="inline-flex items-center gap-2 rounded-full border border-[#34D399]/30 bg-[#34D399]/[0.07] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#6EE7B7]">
              <Sparkles className="size-3.5" /> {accountLoading ? 'Syncing…' : 'Farmer workspace'}
            </span>
          }
        />

        {accountSyncError && (
          <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FBBF24]/40 bg-[#FBBF24]/10 p-3.5 text-xs text-[#FDE68A]">
            <span className="inline-flex items-center gap-2"><AlertTriangle className="size-4 shrink-0 text-[#FBBF24]" /> {accountSyncError}</span>
            <button type="button" onClick={() => setAccountLoadAttempt((n) => n + 1)} className="rounded-md border border-[#FBBF24]/40 bg-[#0B1511] px-3 py-1.5 font-bold text-[#FCD34D] hover:bg-[#111D18]">Retry</button>
          </div>
        )}

        {/* Hero identity card */}
        <section className="relative mb-4 overflow-hidden rounded-lg border border-[#24372D] bg-gradient-to-br from-[#0F2A1E] via-[#0E2019] to-[#0B1511] p-3.5 sm:p-7">
          <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-[#34D399]/10 blur-3xl" />
          <span aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-1/3 size-56 rounded-full bg-[#22D3EE]/[0.07] blur-3xl" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
            <div className="flex min-w-0 items-start gap-3 sm:items-center sm:gap-4">
              <div className="relative shrink-0">
                <label htmlFor="profile-photo-hero" className="group relative block cursor-pointer">
                  <div className="flex size-14 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#34D399] to-[#0E9F6E] text-lg font-black text-[#07150F] shadow-lg shadow-[#34D399]/20 ring-4 ring-[#34D399]/15 sm:size-24 sm:text-3xl">
                    {profilePhoto
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={profilePhoto} alt="Profile photo" className="size-full object-cover" />
                      : initials}
                  </div>
                  <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                    <Camera className="size-6 text-white drop-shadow" />
                  </div>
                  <input id="profile-photo-hero" type="file" accept="image/*" className="sr-only" onChange={handlePhotoChange} />
                </label>
                <span className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full border-2 border-[#0E2019] bg-[#34D399] text-[#07150F] sm:size-7">
                  <Check className="size-3 sm:size-3.5" />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-lg font-bold text-[#F0F5F2] sm:text-2xl">{displayName}</h2>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/30 bg-[#34D399]/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#6EE7B7]">
                    <ShieldCheck className="size-3" /> Verified
                  </span>
                  {/* Farm type badge */}
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${farmType === 'Ranch' ? 'border-[#F3C96A]/30 bg-[#F3C96A]/10 text-[#F3C96A]' : 'border-[#67E8F9]/30 bg-[#67E8F9]/10 text-[#67E8F9]'}`}>
                    {farmType === 'Ranch' ? <Warehouse className="size-3" /> : <Home className="size-3" />}
                    {farmType}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#9AA9A0]">
                  <span className="inline-flex max-w-full min-w-0 items-center gap-1.5"><Mail className="size-3.5 shrink-0 text-[#718178]" /><span className="truncate">{email}</span></span>
                  <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5 shrink-0 text-[#718178]" />{farmLocation === 'Location not set' ? 'Location not set' : farmLocation}</span>
                  {profilePhone.trim() && <span className="inline-flex items-center gap-1.5"><Phone className="size-3.5 shrink-0 text-[#718178]" />{profilePhone}</span>}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#24372D] bg-[#0B1511]/60 px-2.5 py-1 text-[10px] font-semibold text-[#C4D0C9]"><Beef className="size-3 text-[#6EE7B7]" /> {primarySpecies}</span>
                  {farmName.trim() && <span className="inline-flex items-center gap-1.5 rounded-full border border-[#24372D] bg-[#0B1511]/60 px-2.5 py-1 text-[10px] font-semibold text-[#C4D0C9]"><Warehouse className="size-3 text-[#67E8F9]" /> {farmName}</span>}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-start gap-3 rounded-md border border-[#24372D] bg-[#0B1511]/60 px-4 py-3 sm:items-end">
              <div className="flex items-center gap-3 sm:flex-row-reverse">
                <div className="relative flex size-14 items-center justify-center">
                  <svg viewBox="0 0 36 36" className="size-14 -rotate-90">
                    <circle cx="18" cy="18" r="15.5" fill="none" stroke="#24372D" strokeWidth="3" />
                    <circle cx="18" cy="18" r="15.5" fill="none" stroke={profileCompletion === 100 ? '#34D399' : '#22D3EE'} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(profileCompletion / 100) * 97.4} 97.4`} className="transition-all duration-500" />
                  </svg>
                  <span className="absolute text-[11px] font-black text-[#E7EFEA]">{profileCompletion}%</span>
                </div>
                <div className="sm:text-right">
                  <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#718178]">Profile strength</p>
                  <p className="text-xs font-semibold text-[#C4D0C9]">{profileCompletion === 100 ? 'All set!' : nextMissing ? `Add ${nextMissing.toLowerCase()}` : 'Looking good'}</p>
                </div>
              </div>
              <p className="inline-flex items-center gap-2 text-sm font-bold text-[#E7EFEA]"><Sprout className="size-4 text-[#6EE7B7]" /> Farmer</p>
            </div>
          </div>
        </section>

        {/* Quick stats */}
        <div className="mb-4 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          {profileStats.map((stat) => (
            <div key={stat.label} className="min-w-0 rounded-lg border border-[#24372D] bg-[#111D18] p-3 sm:p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="min-w-0 break-words text-[9px] font-bold uppercase tracking-[0.1em] text-[#829189] sm:tracking-[0.12em]">{stat.label}</p>
                <span className={`flex size-7 shrink-0 items-center justify-center rounded-md border sm:size-8 ${toneRing[stat.tone]}`}><stat.icon className="size-3.5 sm:size-4" /></span>
              </div>
              <p className="truncate text-lg font-black leading-none tracking-tight text-[#F0F5F2] sm:text-2xl">{stat.value}</p>
              <p className="mt-1.5 text-[10px] text-[#829189]">{stat.detail}</p>
            </div>
          ))}
        </div>

        {/* Editable details + side cards */}
        <form onSubmit={(e) => void handleSaveProfile(e)} className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
          <Panel title="Personal information" icon={UserRound}>
            <p className="mb-4 text-xs leading-relaxed text-[#829189]">Update the details shown across your dashboard. Your email is tied to your secure sign-in.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Full name
                <span className="relative mt-2 block">
                  <UserRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                  <input name="name" value={profileName} onChange={(e) => setProfileName(e.target.value)} className="h-11 w-full rounded-md border border-[#2A4033] bg-[#0B1511] pl-9 pr-3 text-sm font-normal text-[#E7EFEA] outline-none transition focus:border-[#34D399] focus:ring-2 focus:ring-[#34D399]/15" />
                </span>
              </label>
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Phone number
                <span className="relative mt-2 block">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                  <input name="phone" type="tel" inputMode="tel" value={profilePhone} onChange={(e) => setProfilePhone(e.target.value)} placeholder="e.g. 0712 345 678" className="h-11 w-full rounded-md border border-[#2A4033] bg-[#0B1511] pl-9 pr-3 text-sm font-normal text-[#E7EFEA] outline-none transition placeholder:text-[#596A60] focus:border-[#34D399] focus:ring-2 focus:ring-[#34D399]/15" />
                </span>
              </label>
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Farm / ranch name
                <span className="relative mt-2 block">
                  <Warehouse className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                  <input name="farmName" value={farmName} onChange={(e) => setFarmName(e.target.value)} placeholder="e.g. Olerai Ranch" className="h-11 w-full rounded-md border border-[#2A4033] bg-[#0B1511] pl-9 pr-3 text-sm font-normal text-[#E7EFEA] outline-none transition placeholder:text-[#596A60] focus:border-[#34D399] focus:ring-2 focus:ring-[#34D399]/15" />
                </span>
              </label>
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                County / location
                <span className="relative mt-2 block">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                  <input name="location" value={farmLocation} onChange={(e) => setFarmLocation(e.target.value)} placeholder="e.g. Kericho County" className="h-11 w-full rounded-md border border-[#2A4033] bg-[#0B1511] pl-9 pr-3 text-sm font-normal text-[#E7EFEA] outline-none transition placeholder:text-[#596A60] focus:border-[#34D399] focus:ring-2 focus:ring-[#34D399]/15" />
                </span>
              </label>
              <label className="block text-xs font-semibold text-[#C4D0C9] sm:col-span-2">
                Primary livestock
                <span className="relative mt-2 block">
                  <Beef className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                  <select name="primarySpecies" value={primarySpecies} onChange={(e) => setPrimarySpecies(e.target.value)} className="h-11 w-full appearance-none rounded-md border border-[#2A4033] bg-[#0B1511] pl-9 pr-9 text-sm font-normal text-[#E7EFEA] outline-none transition focus:border-[#34D399] focus:ring-2 focus:ring-[#34D399]/15">
                    {['Cattle', 'Goat', 'Sheep', 'Pig', 'Poultry', 'Mixed'].map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                </span>
              </label>
              <label className="block text-xs font-semibold text-[#C4D0C9] sm:col-span-2">
                About your farm
                <textarea name="bio" rows={3} value={profileBio} onChange={(e) => setProfileBio(e.target.value)} placeholder="A short note buyers and vets will see — e.g. a family-run dairy farm focused on healthy, well-kept herds." className="mt-2 w-full resize-none rounded-md border border-[#2A4033] bg-[#0B1511] px-3 py-2 text-sm font-normal text-[#E7EFEA] outline-none transition placeholder:text-[#596A60] focus:border-[#34D399] focus:ring-2 focus:ring-[#34D399]/15" />
              </label>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#C4D0C9]">
                  Email address
                  <span className="relative mt-2 block">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                    <input name="email" type="email" value={email} readOnly className="h-11 w-full rounded-md border border-[#2A4033] bg-[#0B1511] pl-9 pr-3 text-sm font-normal text-[#E7EFEA] outline-none read-only:opacity-60" />
                  </span>
                  <span className="mt-1.5 block text-[10px] font-normal text-[#718178]">Managed through your secure sign-in and cannot be changed here.</span>
                </label>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#24372D] pt-4">
              <p className="inline-flex items-center gap-1.5 text-[10px] text-[#718178]"><Info className="size-3.5" /> Synced with your Supabase account.</p>
              <button type="submit" disabled={profileSaving} className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#34D399] px-5 text-sm font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7] disabled:cursor-wait disabled:opacity-60">
                <Check className="size-4" /> {profileSaving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </Panel>

          <div className="grid gap-4">
            <Panel title="Account & security" icon={ShieldCheck}>
              <ul className="space-y-3">
                <li className="flex items-start gap-3 rounded-md border border-[#24372D] bg-[#0B1511] p-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-[#34D399]/25 bg-[#34D399]/10 text-[#6EE7B7]"><ShieldCheck className="size-4" /></span>
                  <span className="min-w-0"><span className="block text-xs font-bold text-[#E7EFEA]">Secure sign-in</span><span className="mt-0.5 block text-[10px] leading-relaxed text-[#829189]">Your session is protected with cookie-backed authentication.</span></span>
                </li>
                <li className="flex items-start gap-3 rounded-md border border-[#24372D] bg-[#0B1511] p-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-[#22D3EE]/25 bg-[#22D3EE]/10 text-[#67E8F9]"><Leaf className="size-4" /></span>
                  <span className="min-w-0"><span className="block text-xs font-bold text-[#E7EFEA]">Your data stays yours</span><span className="mt-0.5 block text-[10px] leading-relaxed text-[#829189]">Animal, milk and treatment records are private to your account.</span></span>
                </li>
              </ul>
            </Panel>

            <Panel title="Workspace access" icon={Users}>
              <div className="rounded-md border border-[#34D399]/20 bg-[#34D399]/[0.06] p-4">
                <p className="text-sm font-bold text-[#E7EFEA]">Farmer workspace</p>
                <p className="mt-1 text-xs leading-relaxed text-[#9AA9A0]">Role switching lets you move between your enabled workspaces from the member portal.</p>
              </div>
              <Link href="/portal?choose=1#workspaces" className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-md border border-[#2A4033] px-3 text-xs font-semibold text-[#D3DED7] transition-colors hover:border-[#34D399] hover:text-[#6EE7B7]">Manage roles <ArrowRight className="size-3" /></Link>
            </Panel>
          </div>
        </form>
      </>
    );
  };

  const handleSaveSettings = async () => {
    setSettingsSaving(true);
    try {
      await saveFarmerSettingsToSupabase({
        notifications,
        language,
        currency,
        units,
        appearance,
        privacy,
        dataSharing,
        milkChartPeriod: milkPeriod,
      });
      setAccountSyncError('');
      notify('Settings saved to your account.');
    } catch (cause) {
      const msg = cause instanceof FarmerAccountError ? cause.message : 'We could not save your settings. Try again.';
      setAccountSyncError(msg);
      notify(msg);
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleResetSettings = async () => {
    setNotifications(DEFAULT_FARMER_SETTINGS.notifications);
    setLanguage(DEFAULT_FARMER_SETTINGS.language);
    setCurrency(DEFAULT_FARMER_SETTINGS.currency);
    setUnits(DEFAULT_FARMER_SETTINGS.units);
    setAppearance(DEFAULT_FARMER_SETTINGS.appearance);
    setPrivacy(DEFAULT_FARMER_SETTINGS.privacy);
    setDataSharing(DEFAULT_FARMER_SETTINGS.dataSharing);
    setMilkPeriod(DEFAULT_FARMER_SETTINGS.milkChartPeriod);

    setSettingsSaving(true);
    try {
      await saveFarmerSettingsToSupabase(DEFAULT_FARMER_SETTINGS);
      setAccountSyncError('');
      notify('Preferences reset to defaults and synced to your account.');
    } catch (cause) {
      const msg = cause instanceof FarmerAccountError ? cause.message : 'Defaults restored locally, but could not sync to Supabase.';
      setAccountSyncError(msg);
      notify(msg);
    } finally {
      setSettingsSaving(false);
    }
  };

  const renderSettings = () => {
    const activeAlerts = Object.values(notifications).filter(Boolean).length;
    return (
      <>
        <SectionHeading
          eyebrow="ACCOUNT / PREFERENCES"
          title="Settings"
          description="Control alerts, regional formats, units, and how your workspace looks and behaves."
          action={
            <span className="inline-flex items-center gap-2 rounded-full border border-[#34D399]/30 bg-[#34D399]/[0.07] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#6EE7B7]">
              <Sparkles className="size-3.5" /> {accountLoading ? 'Syncing…' : `${activeAlerts}/4 alerts on`}
            </span>
          }
        />

        {accountSyncError && (
          <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FBBF24]/40 bg-[#FBBF24]/10 p-3.5 text-xs text-[#FDE68A]">
            <span className="inline-flex items-center gap-2"><AlertTriangle className="size-4 shrink-0 text-[#FBBF24]" /> {accountSyncError}</span>
            <button type="button" onClick={() => setAccountLoadAttempt((n) => n + 1)} className="rounded-md border border-[#FBBF24]/40 bg-[#0B1511] px-3 py-1.5 font-bold text-[#FCD34D] hover:bg-[#111D18]">Retry</button>
          </div>
        )}

        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title="Notifications" icon={Bell}>
            <p className="mb-4 text-xs leading-relaxed text-[#829189]">Choose what you want to be alerted about across your ranch.</p>
            {([
              ['vaccination', 'Vaccination reminders', 'Get a reminder when herd care is due.'],
              ['market', 'Marketplace inquiries', 'Be notified about buyer activity.'],
              ['report', 'Weekly farm summary', 'Receive a weekly productivity recap.'],
              ['weather', 'Weather alerts', 'See local forecast notices.'],
            ] as const).map(([key, title, note]) => <ToggleRow key={key} title={title} note={note} checked={notifications[key]} onChange={checked => setNotifications(current => ({ ...current, [key]: checked }))} />)}
          </Panel>

          <Panel title="Language & region" icon={Globe}>
            <p className="mb-4 text-xs leading-relaxed text-[#829189]">Set how dates, currency, and text appear across the app.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Language
                <span className="relative mt-2 block">
                  <Globe className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                  <select value={language} onChange={(e) => setLanguage(e.target.value)} className="h-11 w-full appearance-none rounded-md border border-[#2A4033] bg-[#0B1511] pl-9 pr-9 text-sm font-normal text-[#E7EFEA] outline-none transition focus:border-[#34D399] focus:ring-2 focus:ring-[#34D399]/15">
                    <option>English</option>
                    <option>Kiswahili</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                </span>
              </label>
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Currency
                <span className="relative mt-2 block">
                  <Coins className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                  <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="h-11 w-full appearance-none rounded-md border border-[#2A4033] bg-[#0B1511] pl-9 pr-9 text-sm font-normal text-[#E7EFEA] outline-none transition focus:border-[#34D399] focus:ring-2 focus:ring-[#34D399]/15">
                    <option value="KSh">Kenyan Shilling (KSh)</option>
                    <option value="USD">US Dollar (USD)</option>
                    <option value="EUR">Euro (EUR)</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                </span>
              </label>
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-md border border-[#24372D] bg-[#0B1511] p-3 text-[10px] text-[#829189]">
              <MapPin className="size-3.5 shrink-0 text-[#718178]" /> Region defaults to Kenya · East Africa Time (EAT).
            </div>
          </Panel>

          <Panel title="Units & measurements" icon={Ruler}>
            <p className="mb-4 text-xs leading-relaxed text-[#829189]">Choose how milk and animal weights are displayed.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Milk volume
                <span className="relative mt-2 block">
                  <Milk className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                  <select value={units.milk} onChange={(e) => setUnits(current => ({ ...current, milk: e.target.value }))} className="h-11 w-full appearance-none rounded-md border border-[#2A4033] bg-[#0B1511] pl-9 pr-9 text-sm font-normal text-[#E7EFEA] outline-none transition focus:border-[#34D399] focus:ring-2 focus:ring-[#34D399]/15">
                    <option>Litres</option>
                    <option>Gallons</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                </span>
              </label>
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Weight
                <span className="relative mt-2 block">
                  <Ruler className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                  <select value={units.weight} onChange={(e) => setUnits(current => ({ ...current, weight: e.target.value }))} className="h-11 w-full appearance-none rounded-md border border-[#2A4033] bg-[#0B1511] pl-9 pr-9 text-sm font-normal text-[#E7EFEA] outline-none transition focus:border-[#34D399] focus:ring-2 focus:ring-[#34D399]/15">
                    <option>Kilograms (kg)</option>
                    <option>Pounds (lb)</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#596A60]" />
                </span>
              </label>
            </div>
          </Panel>

          <Panel title="Appearance" icon={Palette}>
            <div className="space-y-4">
              <div>
                <span className="text-xs font-semibold text-[#C4D0C9]">Layout density</span>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(['Comfortable', 'Compact'] as const).map((option) => (
                    <button key={option} type="button" onClick={() => setAppearance(current => ({ ...current, density: option }))} className={`min-h-11 rounded-md border px-3 text-xs font-semibold transition-colors ${appearance.density === option ? 'border-[#34D399]/60 bg-[#34D399]/15 text-[#6EE7B7]' : 'border-[#2A4033] bg-[#0B1511] text-[#9AA9A0] hover:text-white'}`}>
                      {option}
                    </button>
                  ))}
                </div>
              </div>
              <ToggleRow title="Reduce motion" note="Minimise animations and transitions across the dashboard." checked={appearance.reduceMotion} onChange={checked => setAppearance(current => ({ ...current, reduceMotion: checked }))} />
            </div>
          </Panel>

          <Panel title="Privacy & data" icon={Eye}>
            <ToggleRow title="Public farm profile" note="Allow buyers and vets to see your farm name and location." checked={privacy.publicProfile} onChange={checked => setPrivacy(current => ({ ...current, publicProfile: checked }))} />
            <ToggleRow title="Share anonymised insights" note="Help improve Olerai with aggregated, non-identifying usage data." checked={privacy.shareAggregate} onChange={checked => setPrivacy(current => ({ ...current, shareAggregate: checked }))} />
            <ToggleRow title="Personalised suggestions" note="Use your records to tailor tips and marketplace recommendations." checked={dataSharing} onChange={setDataSharing} />
            <div className="mt-4 flex items-start gap-2.5 rounded-md border border-[#22D3EE]/25 bg-[#22D3EE]/[0.06] p-3 text-[10px] leading-relaxed text-[#67E8F9]">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" /> Your animal, milk, and treatment records always stay private to your account.
            </div>
            <div className="mt-4 rounded-md border border-[#FB7185]/25 bg-[#FB7185]/[0.05] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#FDA4AF]">Account &amp; data deletion</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#9AA9A0]">
                    Permanently erase your OleraiRanchly account, herd records, photos, and community posts.
                  </p>
                </div>
                <Link
                  href="/account-deletion"
                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md border border-[#FB7185]/40 bg-[#FB7185]/10 px-3 text-xs font-bold text-[#FDA4AF] transition-colors hover:bg-[#FB7185]/20"
                >
                  <Trash2 className="size-3.5" /> Delete account
                </Link>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#FB7185]/15 pt-2.5 text-[11px] text-[#9AA9A0]">
                <Link href="/privacy" className="underline decoration-[#2A4033] underline-offset-4 hover:text-[#6EE7B7]">
                  Privacy Policy
                </Link>
                <Link href="/terms" className="underline decoration-[#2A4033] underline-offset-4 hover:text-[#6EE7B7]">
                  Terms of Service
                </Link>
                <Link href="/account/update-password" className="underline decoration-[#2A4033] underline-offset-4 hover:text-[#6EE7B7]">
                  Update password
                </Link>
              </div>
            </div>
          </Panel>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#24372D] bg-[#111D18] p-4">
          <p className="inline-flex items-center gap-2 text-xs text-[#829189]"><Info className="size-4 shrink-0" /> Preferences sync with your Supabase account.</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={settingsSaving} onClick={() => void handleResetSettings()} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[#2A4033] px-4 text-xs font-semibold text-[#C4D0C9] transition-colors hover:border-[#FB7185]/50 hover:text-[#FDA4AF] disabled:opacity-60">
              <RotateCcw className="size-4" /> Reset
            </button>
            <button type="button" disabled={settingsSaving} onClick={() => void handleSaveSettings()} className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#34D399] px-5 text-sm font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7] disabled:cursor-wait disabled:opacity-60">
              <Check className="size-4" /> {settingsSaving ? 'Saving…' : 'Save settings'}
            </button>
          </div>
        </div>
      </>
    );
  };

  const renderDialog = () => {
    if (!dialog) return null;
    const close = () => setDialog(null);

    // Delete confirmation modal
    if (dialog.kind === 'delete-confirm') {
      const animal = dialog.animal;
      return (
        <div
          className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isDeleting) close();
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-animal-title"
            className="w-full max-w-md rounded-lg border border-[#FB7185]/30 bg-[#161214] p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start gap-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#FB7185]/15 text-[#FDA4AF]">
                <AlertTriangle className="size-6" />
              </span>
              <div>
                <h2 id="delete-animal-title" className="text-lg font-bold text-[#F0F5F2]">
                  Delete {animal.name} ({animal.tagNumber})?
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[#AEBBB3]">
                  This action will permanently delete this animal record and any uploaded photos from your account. This cannot be undone.
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                disabled={isDeleting}
                onClick={close}
                className="min-h-10 rounded-md border border-[#2A4033] px-4 text-xs font-semibold text-[#C4D0C9] hover:border-zinc-500 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete(animal)}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-[#E11D48] px-4 text-xs font-bold text-white transition-colors hover:bg-[#BE123C] disabled:cursor-wait disabled:opacity-60"
              >
                {isDeleting ? 'Deleting animal…' : 'Delete animal'}
                <Trash2 className="size-4" />
              </button>
            </div>
          </section>
    </div>
  );
}

    // Add milk dialog (3x daily + auto price calculation, synced to Supabase with offline fallback)
    if (dialog.kind === 'add-milk') {
      return (
        <AddMilkDialog
          animals={animals}
          existingMilkRecords={mergedMilkRecords}
          defaultAnimalId={dialog.animalId}
          defaultPricePerLitreKsh={localLedger.pricing.defaultPricePerLitreKsh}
          defaultBuyerChannel={localLedger.pricing.defaultBuyerChannel}
          dateToday={dateToday}
          syncStatus={ledgerSyncStatus}
          onClose={close}
          onSaved={handleMilkEntriesSaved}
        />
      );
    }

    // Add medicine dialog
    if (dialog.kind === 'add-medicine') {
      return (
        <AddMedicineDialog
          animals={animals}
          defaultAnimalId={dialog.animalId}
          onClose={close}
          onSaved={handleMedicineSaved}
        />
      );
    }

    // Post or edit a listing dialog
    if (dialog.kind === 'post-listing') {
      return (
        <PostListingDialog
          defaultCounty={
            gpsWeather.data?.location.county.replace(/\s+county$/i, '').trim() ||
            (farmLocation && farmLocation !== 'Location not set' ? farmLocation : '')
          }
          initialImageFile={dialog.initialImageFile}
          listingToEdit={dialog.listingToEdit}
          existingListings={[...myListings, ...marketListings]}
          onClose={close}
          onCreated={handleListingCreated}
          onUpdated={handleListingUpdated}
        />
      );
    }

    // Listing details modal
    if (dialog.kind === 'listing-details') {
      if (!activeListing) return null;
      const canManage = myListings.some((item) => item.id === activeListing.id);
      return (
        <ListingDetailsModal
          listing={activeListing}
          canManage={canManage}
          onClose={close}
          onEdit={canManage ? () => setDialog({ kind: 'post-listing', listingToEdit: activeListing }) : undefined}
          onDelete={canManage ? () => void handleListingDeleted(activeListing) : undefined}
          onBlockSeller={!canManage ? async (identifier, label) => {
            const next = await blockUserIdentifier(identifier, label);
            setBlockedIdentifiers(next);
            close();
            notify(`Blocked ${label || 'seller'}. Their listings are now hidden.`);
          } : undefined}
          onNotify={notify}
        />
      );
    }

    // Animal details modal with comprehensive tabs
    if (dialog.kind === 'animal-details') {
      if (!activeAnimal) return null;
      return (
        <AnimalDetailsModal
          animal={activeAnimal}
          onClose={close}
          onEdit={() => handleStartEdit(activeAnimal)}
          onDelete={() => handleStartDelete(activeAnimal)}
          onAddMilk={() => handleOpenAddMilk(activeAnimal.id)}
          onAddMedicine={() => handleOpenAddMedicine(activeAnimal.id)}
          onChangeStatus={(status) => { void handleAnimalStatusChange(activeAnimal.id, status); }}
          milkRecords={mergedMilkRecords}
          medicineRecords={medicineRecords}
        />
      );
    }

    return null;
  };

  return (
    <div className="min-h-dvh overflow-x-clip bg-[#0A1410] text-[#F0F5F2]">
      <aside id="farmer-dashboard-navigation" className="fixed inset-y-0 left-0 z-50 hidden w-[264px] flex-col overflow-y-auto border-r border-[#1F3429] bg-[#09140F] lg:flex">
        <Link href="/dashboard/farmer" className="flex items-center border-b border-white/[0.07] px-4 py-4">
          <BrandLogo theme="farmer" size={44} subtitle="FARMER WORKSPACE" />
        </Link>
        <RoleSwitcher activeRole="farmer" />
        <nav aria-label="Farmer dashboard" className="flex-1 px-3 py-4">{navigation.map(group => <div key={group.group} className="mb-4"><p className="px-3 pb-2 text-[9px] font-bold uppercase tracking-[0.18em] text-[#596A60]">{group.group}</p><div className="space-y-1">{group.items.map(item => { const isSignout = item.id === 'signout'; return (<button key={item.id} type="button" onClick={isSignout ? () => handleLogout() : () => selectSection(item.id)} aria-current={isSignout ? undefined : activeSection === item.id ? 'page' : undefined} className={`group flex min-h-10 w-full items-center gap-3 border-l-2 px-3 text-left text-xs font-semibold transition-colors ${isSignout ? 'border-transparent text-[#B8CDD8] hover:bg-[#FB7185]/10 hover:text-[#FDA4AF] hover:border-[#FB7185]/30' : activeSection === item.id ? 'border-[#34D399] bg-[#34D399]/10 text-white' : 'border-transparent text-[#9AA9A0] hover:bg-white/[0.04] hover:text-white'}`}><item.icon aria-hidden="true" className={`size-4 ${isSignout ? 'text-[#B8CDD8] group-hover:text-[#FDA4AF]' : activeSection === item.id ? 'text-[#34D399]' : 'text-[#7A8A82] group-hover:text-white'}`} /><span className="flex-1">{item.label}</span>{item.id === 'livestock' && <span className="rounded-full bg-[#34D399]/15 px-2 py-0.5 text-[9px] font-bold text-[#6EE7B7]">{animals.length}</span>}</button>); })}</div></div>)}</nav>
        <div className="border-t border-white/[0.07] p-3"><div className="mb-2 flex items-center gap-2 rounded-md border border-[#34D399]/20 bg-[#34D399]/[0.06] px-3 py-2 text-[10px] font-bold text-[#6EE7B7]"><ShieldCheck className="size-3.5" /> Secure account</div><div className="truncate px-2 pb-2 text-[10px] text-[#829189]">{email}</div><button type="button" onClick={handleLogout} className="flex min-h-10 w-full items-center gap-3 rounded-md border border-[#2A4033] px-3 text-xs font-semibold text-[#C4D0C9] hover:border-[#FB7185]/40 hover:text-[#FDA4AF]"><LogOut className="size-4" /> Sign out</button></div>
      </aside>

      <div className="min-h-dvh min-w-0 overflow-x-clip lg:pl-[264px]">
        <header className="sticky top-0 z-30 flex min-h-14 items-center gap-3 border-b border-[#1F3429] bg-[#0D1913]/95 px-3 backdrop-blur sm:min-h-[64px] sm:px-5 lg:px-7">
          <div className={`${mobileSearchOpen ? 'flex' : 'hidden'} relative min-w-0 flex-1 md:flex`}><Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#718178]" /><input value={search} onChange={event => setSearch(event.target.value)} onKeyDown={handleSearchKeyDown} placeholder="Search herd, listings, services…" className="h-10 w-full min-w-0 rounded-md border border-[#24372D] bg-[#111D18] pl-9 pr-3 text-xs text-[#E7EFEA] outline-none placeholder:text-[#718178] focus:border-[#34D399]" /></div>
          <button type="button" aria-label={mobileSearchOpen ? 'Close search' : 'Toggle search'} onClick={() => setMobileSearchOpen(value => !value)} className="flex size-9 shrink-0 items-center justify-center rounded-md border border-[#24372D] text-[#C4D0C9] hover:text-white md:hidden">{mobileSearchOpen ? <X className="size-4" /> : <Search className="size-4" />}</button>
          <LiveWeatherWidget
            weather={gpsWeather}
            theme="farmer"
            variant="header"
            savedProfileLocation={farmLocation}
            onSaveAreaToProfile={handleSaveGpsAreaToProfile}
          />
          <div className={`${mobileSearchOpen ? 'hidden md:flex' : 'flex'} ml-auto shrink-0 items-center gap-2`}>
            <button
              type="button"
              onClick={() => {
                acknowledgeFarmerNotifs(farmerNotifications.map((n) => n.id));
                setNotificationsOpen((open) => !open);
              }}
              aria-label="Notifications"
              className="relative flex size-9 items-center justify-center rounded-md border border-[#24372D] bg-[#111D18] text-[#9AA9A0] hover:text-white"
            >
              <Bell className="size-4" />
              {unreadFarmerNotifCount > 0 && (
                <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-[#F97362] px-1 text-center text-[9px] font-bold text-white">
                  {unreadFarmerNotifCount}
                </span>
              )}
            </button>
            <label
                htmlFor="header-photo-input"
                className="group relative flex size-9 cursor-pointer items-center justify-center overflow-hidden rounded-md bg-gradient-to-br from-[#34D399] to-[#F3C96A] text-xs font-black text-[#0A1410]"
                title="Change profile photo"
                onClick={() => selectSection('profile')}
              >
                {profilePhoto
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={profilePhoto} alt="Profile" className="size-full object-cover" />
                  : displayName.slice(0, 2).toUpperCase()}
                <span className="absolute inset-0 flex items-center justify-center rounded-md bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                  <Camera className="size-3.5 text-white" />
                </span>
                <input
                  id="header-photo-input"
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    void handleProfilePhotoUpload(file);
                    e.target.value = '';
                  }}
                />
              </label></div>
        </header>

        <div className="flex min-w-0 items-start">
          <nav aria-label="Farmer dashboard pages" className="mt-2 w-14 shrink-0 border-r border-[#1F3429] px-1 py-2 lg:hidden">
            <div className="mb-1">
              <RoleSwitcher activeRole="farmer" compact />
            </div>
            <div className="flex flex-col gap-1">
              {navigation.flatMap(group => group.items).map(item => { const isSignout = item.id === 'signout'; return (<button key={item.id} type="button" onClick={isSignout ? () => handleLogout() : () => selectSection(item.id)} aria-label={item.label} aria-current={isSignout ? undefined : activeSection === item.id ? 'page' : undefined} title={item.label} className={`flex min-h-11 w-full flex-col items-center justify-center gap-0.5 rounded-md border px-0 py-1 text-center text-[8.5px] font-semibold leading-none tracking-tight transition-colors ${isSignout ? 'border-transparent text-[#B8CDD8] hover:bg-[#FB7185]/10 hover:text-[#FDA4AF] hover:border-[#FB7185]/30' : activeSection === item.id ? 'border-[#34D399]/35 bg-[#34D399]/10 text-white' : 'border-transparent text-[#9AA9A0] hover:border-[#24372D] hover:bg-white/[0.04] hover:text-white'}`}><item.icon aria-hidden="true" className={`size-4 shrink-0 ${isSignout ? 'text-[#B8CDD8]' : activeSection === item.id ? 'text-[#34D399]' : 'text-[#7A8A82]'}`} /><span className="max-w-full truncate px-0.5">{item.mobileLabel}</span></button>); })}
            </div>
          </nav>

          <main className="my-2 ml-1 mr-1 min-w-0 flex-1">
          <div className="mb-4 hidden items-center justify-between gap-3 rounded-md border border-[#34D399]/20 bg-[#34D399]/[0.06] px-3 py-2 text-[10px] text-[#C4D0C9] sm:flex"><span className="flex items-center gap-2"><Sparkles className="size-3.5 text-[#34D399]" /> Account dashboard</span><span className="hidden sm:inline">Live herd, health, marketplace, and booking records sync to your account.</span></div>
          {activeSection === 'overview' && renderOverview()}
          {activeSection === 'livestock' && renderLivestock()}
          {activeSection === 'expenses' && renderExpenses()}
          {activeSection === 'marketplace' && renderMarketplace()}
          {activeSection === 'vet' && renderVet()}
          {activeSection === 'finance' && renderFinance()}
          {activeSection === 'analytics' && renderAnalytics()}
          {activeSection === 'community' && renderCommunity()}
          {activeSection === 'profile' && renderProfile()}
          {activeSection === 'settings' && renderSettings()}
          <DashboardFooter theme="farmer" />
          </main>
        </div>
      </div>

      {addAnimalOpen && (
        <AddAnimalDialog
          animalToEdit={animalToEdit}
          onClose={() => {
            setAddAnimalOpen(false);
            setAnimalToEdit(null);
          }}
          onSaved={handleAnimalSaved}
        />
      )}
      {renderDialog()}
      {notificationsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-4"
          onClick={() => setNotificationsOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Notifications"
            className="my-auto flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-[#24372D] bg-[#101C18] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#24372D] px-4 py-3.5 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <Bell className="size-4 shrink-0 text-[#34D399]" aria-hidden="true" />
                <h2 className="truncate text-sm font-bold text-[#F0F5F2]">
                  Notifications ({farmerNotifications.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                aria-label="Close notifications"
                className="flex size-8 shrink-0 items-center justify-center rounded-md border border-[#2A4033] text-[#9AA9A0] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              {farmerNotifications.length > 0 ? (
                <div className="space-y-2.5">
                  {farmerNotifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false);
                        selectSection(item.section);
                      }}
                      className="w-full rounded-lg border border-[#24372D] bg-[#0B1511] p-3 text-left transition-colors hover:border-[#34D399]/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 break-words text-xs font-bold text-[#F0F5F2]">{item.title}</span>
                        <span className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[9px] font-bold ${item.tone}`}>
                          {item.time}
                        </span>
                      </div>
                      <p className="mt-1 break-words text-[11px] text-[#9AA9A0]">{item.detail}</p>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No recorded activity"
                  note="No notifications recorded yet. Alerts appear here automatically from real herd health updates, due medicines, vet bookings, and shop orders."
                />
              )}
            </div>
          </section>
        </div>
      )}
      {checkoutOpen && (
        <AgroOnlineCheckoutModal
          products={agroProducts}
          cart={agroCart}
          farmerName={displayName}
          farmerEmail={email}
          farmerPhone={profilePhone}
          defaultCounty={farmLocation.replace(' County', '') || 'Other'}
          defaultAddress={`${farmName || 'Farm'}, ${farmLocation}`}
          onChangeQty={(productId, qty, maxStock) => setAgroCartQty(productId, qty, maxStock)}
          onClose={() => setCheckoutOpen(false)}
          onOrderPlaced={handleOnlineOrderPlaced}
        />
      )}
      {activeOrderReceipt && (
        <OnlineOrderReceiptModal
          order={activeOrderReceipt}
          onClose={() => setActiveOrderReceipt(null)}
          onLogMedicine={() => {
            setActiveOrderReceipt(null);
            handleOpenAddMedicine();
          }}
        />
      )}
      {marketplaceLightbox && (
        <MarketplaceImageLightbox
          items={marketplaceLightbox.items}
          activeIndex={marketplaceLightbox.index}
          onSelectIndex={(index) =>
            setMarketplaceLightbox((current) => (current ? { ...current, index } : null))
          }
          onClose={() => setMarketplaceLightbox(null)}
          onViewCommunityListing={(listingId) =>
            setDialog({ kind: 'listing-details', listingId })
          }
          onReportItem={async (item) => {
            const res = await submitContentReport({
              targetType: 'marketplace_listing',
              targetId: item.id,
              reportedUserIdentifier: item.sellerIdentifier || item.sellerName,
              reason: UGC_REPORT_REASONS[0],
              details: `Reported Agro-Vet storefront listing: ${item.title}`,
            });
            notify(
              res.ok
                ? 'Storefront listing reported for moderation review. Thank you.'
                : 'Could not submit report right now. Check your connection and try again.',
            );
          }}
          onBlockSeller={async (identifier, label) => {
            const next = await blockUserIdentifier(identifier, label);
            setBlockedIdentifiers(next);
            notify(`Blocked ${label || 'seller'}. Their products are now hidden from your marketplace.`);
          }}
        />
      )}
      {toast && <div role="status" aria-live="polite" className="fixed inset-x-3 bottom-5 z-[100] mx-auto flex w-fit max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-md border border-[#34D399]/30 bg-[#10231A] px-4 py-3 text-xs font-semibold text-[#E7EFEA] shadow-2xl"><Check className="size-4 shrink-0 text-[#34D399]" /><span className="min-w-0 break-words">{toast}</span></div>}
    </div>
  );
}

function MetricCard({ label, value, detail, icon: Icon, tone }: { label: string; value: string; detail: string; icon: LucideIcon; tone: 'green' | 'amber' | 'cyan' | 'blue' }) {
  const colors = { green: 'text-[#6EE7B7] bg-[#34D399]/10 border-[#34D399]/20', amber: 'text-[#FCD34D] bg-[#FBBF24]/10 border-[#FBBF24]/20', cyan: 'text-[#67E8F9] bg-[#22D3EE]/10 border-[#22D3EE]/20', blue: 'text-[#93C5FD] bg-[#60A5FA]/10 border-[#60A5FA]/20' };
  return <article className="relative min-w-0 overflow-hidden rounded-lg border border-[#24372D] bg-[#111D18] p-3 sm:p-5"><span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-[#34D399]/70 to-transparent" /><div className="mb-3 flex items-start justify-between gap-2 sm:mb-4"><p className="min-w-0 break-words text-[9px] font-bold uppercase tracking-[0.08em] text-[#829189] sm:text-[10px] sm:tracking-[0.12em]">{label}</p><span className={`flex size-7 shrink-0 items-center justify-center rounded-md border sm:size-8 ${colors[tone]}`}><Icon aria-hidden="true" className="size-3.5 sm:size-4" /></span></div><p className="break-words text-lg font-black leading-none tracking-tight text-[#F0F5F2] sm:text-[1.7rem]">{value}</p><p className="mt-2 text-[10px] leading-snug text-[#829189]">{detail}</p></article>;
}

function QuickAction({
  icon: Icon,
  title,
  note,
  highlights,
  actionLabel,
  mobileActionLabel,
  tone,
  onClick,
  compactOnMobile = false,
}: {
  icon: LucideIcon;
  title: string;
  note: string;
  highlights?: string[];
  actionLabel: string;
  mobileActionLabel?: string;
  tone: 'green' | 'amber' | 'cyan' | 'blue' | 'gold';
  onClick: () => void;
  compactOnMobile?: boolean;
}) {
  const color = {
    green: 'bg-[#34D399]/10 text-[#6EE7B7] border-[#34D399]/25 group-hover:bg-[#34D399]/20 group-hover:border-[#34D399]/50',
    amber: 'bg-[#FBBF24]/10 text-[#FCD34D] border-[#FBBF24]/25 group-hover:bg-[#FBBF24]/20 group-hover:border-[#FBBF24]/50',
    cyan: 'bg-[#22D3EE]/10 text-[#67E8F9] border-[#22D3EE]/25 group-hover:bg-[#22D3EE]/20 group-hover:border-[#22D3EE]/50',
    blue: 'bg-[#60A5FA]/10 text-[#93C5FD] border-[#60A5FA]/25 group-hover:bg-[#60A5FA]/20 group-hover:border-[#60A5FA]/50',
    gold: 'bg-[#F3C96A]/10 text-[#F3C96A] border-[#F3C96A]/25 group-hover:bg-[#F3C96A]/20 group-hover:border-[#F3C96A]/50',
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex w-full min-w-0 border border-[#24372D] bg-[#111D18] text-left transition-all duration-200 hover:-translate-y-1.5 hover:border-[#3B5546] hover:bg-[#14231C] hover:shadow-2xl ${compactOnMobile ? 'min-h-[88px] min-[375px]:min-h-[120px] max-[374px]:min-h-[80px] flex-row items-center justify-start gap-2 rounded-xl px-2 py-2 max-[374px]:px-1 max-[374px]:py-1 md:min-h-[400px] md:flex-col md:items-stretch md:justify-between md:gap-3 md:rounded-2xl md:p-8 lg:min-h-[440px] lg:p-9' : 'min-h-[360px] flex-col justify-between rounded-2xl p-6 sm:min-h-[400px] sm:p-8 lg:min-h-[440px] lg:p-9'}`}
    >
      <div className={compactOnMobile ? 'shrink-0 md:w-full' : ''}>
        <div className={`flex items-start justify-between gap-4 ${compactOnMobile ? 'w-auto md:w-full' : 'w-full'}`}>
          <span className={`flex items-center justify-center border transition-all duration-200 group-hover:scale-105 ${compactOnMobile ? `size-9 rounded-lg max-[374px]:size-8 md:size-[4.5rem] md:rounded-xl ${color[tone]}` : `size-16 rounded-xl sm:size-[4.5rem] ${color[tone]}`}`}>
            <Icon className={compactOnMobile ? 'size-4 md:size-9' : 'size-8 sm:size-9'} />
          </span>
          <span className={`items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[#829189] transition-all group-hover:border-[#34D399]/40 group-hover:bg-[#34D399]/15 group-hover:text-[#34D399] ${compactOnMobile ? 'hidden size-9 md:flex' : 'flex size-9'}`}>
            <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>
      </div>

      <div className={compactOnMobile ? 'min-w-0 flex-1 md:mt-6' : 'mt-5 sm:mt-6'}>
        <span className={`block text-lg font-bold text-[#F0F5F2] transition-colors group-hover:text-white ${compactOnMobile ? 'text-xs leading-tight max-[374px]:text-[11px] md:text-xl lg:text-2xl' : 'sm:text-xl lg:text-2xl'}`}>
          {title}
        </span>
        <p className={`mt-2.5 text-sm leading-relaxed text-[#9AA9A0] sm:text-base ${compactOnMobile ? 'hidden md:block' : ''}`}>
          {note}
        </p>
        {compactOnMobile && <span className="mt-0.5 inline-flex items-center gap-1 text-[9px] font-bold text-[#34D399] md:hidden">{mobileActionLabel ?? actionLabel}<ArrowRight className="size-3" /></span>}
        {highlights && highlights.length > 0 && (
          <div className={`mt-4 flex flex-wrap gap-1.5 ${compactOnMobile ? 'hidden md:flex' : ''}`}>
            {highlights.map((item) => (
              <span key={item} className="rounded-md border border-[#24372D] bg-[#0B1511] px-2.5 py-1 text-[10px] font-semibold text-[#AEBBB3] sm:text-[11px]">
                {item}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className={compactOnMobile ? 'mt-6 hidden border-t border-[#24372D]/80 pt-4 md:block' : 'mt-6 border-t border-[#24372D]/80 pt-4'}>
        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#34D399] transition-all group-hover:gap-2.5 group-hover:text-[#6EE7B7] sm:text-base">
          {actionLabel} <ArrowRight className="size-4" />
        </span>
      </div>
    </button>
  );
}

function AnimalPhotoThumb({ photoPath, species, className = '' }: { photoPath: string | null; species: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const icons: Record<string, string> = { Cow: '🐄', Cattle: '🐄', Goat: '🐐', Sheep: '🐑', Pig: '🐖' };

  useEffect(() => {
    let active = true;
    if (photoPath) {
      void getAnimalPhotoSignedUrl(photoPath).then((signed) => {
        if (active && signed) setUrl(signed);
      });
    }
    return () => {
      active = false;
    };
  }, [photoPath]);

  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt="" className={`size-full object-cover rounded-md ${className}`} />
    );
  }

  return <span>{icons[species] ?? '🐾'}</span>;
}

function AnimalCard({
  animal,
  milkLitres,
  medicineCount,
  onDetails,
  onEdit,
  onDelete,
  onAddMilk,
  onAddMedicine,
  onStatusChange,
}: {
  animal: Animal;
  milkLitres: number;
  medicineCount: number;
  onDetails: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddMilk: () => void;
  onAddMedicine: () => void;
  onStatusChange?: (status: AnimalStatus) => void;
}) {
  return (
    <article className="flex flex-col overflow-hidden rounded-lg border border-[#24372D] bg-[#111D18]">
      <div className="flex items-start justify-between gap-2 border-b border-[#24372D] bg-gradient-to-br from-[#10261B] to-[#111D18] p-2.5 sm:gap-3 sm:p-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#34D399]/20 bg-[#34D399]/[0.07] text-lg sm:size-12 sm:text-2xl">
            <AnimalPhotoThumb photoPath={animal.photoPath} species={animal.species} />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-xs font-bold text-[#E7EFEA] sm:text-sm">{animal.name}</h2>
            <p className="mt-0.5 truncate text-[9.5px] text-[#829189] sm:mt-1 sm:text-[10px]">
              <span className="font-mono text-[#6EE7B7]">{animal.tagNumber}</span> · {animal.breed}
            </p>
          </div>
        </div>
        <span className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[8px] font-bold sm:px-2 sm:py-1 sm:text-[9px] ${getStatusStyle(animal.status)}`}>
          {animal.status}
        </span>
      </div>

      {onStatusChange && (
        <div className="flex items-center justify-between gap-1.5 border-b border-[#24372D] bg-[#0B1511]/50 px-2.5 py-1.5 sm:px-4 sm:py-2.5">
          <p className="text-[7.5px] font-bold uppercase tracking-wide text-[#718178] sm:text-[8px]">Status</p>
          <div className="flex gap-1">
            {[
              { value: 'Healthy' as AnimalStatus, label: 'Healthy', icon: Check },
              { value: 'Due soon' as AnimalStatus, label: 'Due soon', icon: Clock },
              { value: 'Needs attention' as AnimalStatus, label: 'Needs attention', icon: AlertTriangle },
            ].map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => onStatusChange(value)}
                className={`flex size-6 items-center justify-center rounded-md border text-[9px] font-bold transition-colors ${
                  animal.status === value
                    ? getStatusStyle(value)
                    : 'border-[#24372D] bg-[#0B1511] text-[#6B7A70] hover:border-[#3B5546] hover:text-white'
                }`}
                title={`Set to ${label}`}
              >
                <Icon className="size-3" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5 p-2 sm:gap-2 sm:p-4">
        {[
          { label: 'Tag', value: animal.tagNumber, mobileHide: false },
          { label: 'Milk', value: milkLitres ? `${milkLitres.toLocaleString('en-KE')} L` : '—', mobileHide: false },
          { label: 'Age', value: animal.age, mobileHide: false },
          { label: 'Meds', value: medicineCount ? `${medicineCount}` : '0', mobileHide: false },
          { label: 'Weight', value: animal.weight, mobileHide: true },
          { label: 'Purpose', value: animal.purpose || 'Not set', mobileHide: true },
        ].map(({ label, value, mobileHide }) => (
          <div key={label} className={`${mobileHide ? 'hidden sm:block' : ''} rounded-md bg-[#0B1511] p-1.5 sm:p-2`}>
            <p className="text-[7.5px] font-bold uppercase tracking-wide text-[#718178] sm:text-[8px]">{label}</p>
            <p className="mt-0.5 truncate text-[10px] font-semibold text-[#D4DED8] sm:mt-1 sm:text-[11px]">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-auto flex flex-col gap-1.5 border-t border-[#24372D] p-2 sm:flex-row sm:items-center sm:p-3">
        <button
          type="button"
          onClick={onDetails}
          className="min-h-8 w-full rounded-md bg-[#34D399] px-2.5 text-[10px] font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7] sm:min-h-9 sm:flex-1 sm:px-3"
        >
          Details
        </button>
        <div className="grid grid-cols-4 gap-1 sm:flex sm:items-center sm:gap-1.5">
          <button
            type="button"
            onClick={onEdit}
            className="flex h-8 w-full items-center justify-center rounded-md border border-[#2A4033] text-[#C4D0C9] transition-colors hover:border-[#34D399] hover:text-[#6EE7B7] sm:size-9"
            title="Edit animal"
          >
            <Pencil className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="flex h-8 w-full items-center justify-center rounded-md border border-[#2A4033] text-[#C4D0C9] transition-colors hover:border-[#FB7185]/40 hover:text-[#FDA4AF] sm:size-9"
            title="Delete animal"
          >
            <Trash2 className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={onAddMilk}
            className="flex h-8 w-full items-center justify-center rounded-md border border-[#22D3EE]/25 text-[#67E8F9] transition-colors hover:border-[#22D3EE]/60 hover:bg-[#22D3EE]/10 sm:size-9"
            title="Add milk record"
          >
            <Milk className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={onAddMedicine}
            className="flex h-8 w-full items-center justify-center rounded-md border border-[#FB7185]/25 text-[#FDA4AF] transition-colors hover:border-[#FB7185]/60 hover:bg-[#FB7185]/10 sm:size-9"
            title="Add medicine record"
          >
            <Pill className="size-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
}

function AnimalDetailsModal({
  animal,
  onClose,
  onEdit,
  onDelete,
  onAddMilk,
  onAddMedicine,
  onChangeStatus,
  milkRecords,
  medicineRecords,
}: {
  animal: Animal;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddMilk: () => void;
  onAddMedicine: () => void;
  onChangeStatus: (status: AnimalStatus) => void;
  milkRecords: MilkRecord[];
  medicineRecords: MedicineRecord[];
}) {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  const animalMilk = milkRecords
    .filter((record) => record.animalId === animal.id)
    .sort((a, b) => b.recordedOn.localeCompare(a.recordedOn))
    .slice(0, 12);
  const animalMeds = medicineRecords
    .filter((record) => record.animalId === animal.id)
    .sort((a, b) => b.givenOn.localeCompare(a.givenOn))
    .slice(0, 12);
  const milkTotal = milkRecords
    .filter((record) => record.animalId === animal.id)
    .reduce((sum, record) => sum + record.amountLitres, 0);
  const medTotal = medicineRecords
    .filter((record) => record.animalId === animal.id)
    .reduce((sum, record) => sum + (record.costKsh ?? 0), 0);
  const hasMilk = animalMilk.length > 0;
  const hasMeds = animalMeds.length > 0;

  useEffect(() => {
    let active = true;
    if (animal.photoPath) {
      void getAnimalPhotoSignedUrl(animal.photoPath).then((url) => {
        if (active && url) setPhotoUrl(url);
      });
    }
    return () => {
      active = false;
    };
  }, [animal.photoPath]);

  return (
    <div
      className="fixed inset-0 z-[80] grid place-items-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="details-title"
        className="my-auto w-full max-w-2xl rounded-lg border border-[#2A4033] bg-[#111D18] shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 rounded-t-lg border-b border-[#24372D] bg-[#111D18]/95 px-5 py-4 backdrop-blur sm:px-7">
          <div className="flex items-center gap-3">
            <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#34D399]/20 bg-[#0B1511] text-3xl">
              <AnimalPhotoThumb photoPath={animal.photoPath} species={animal.species} />
            </div>
            <div>
              <p className="text-[10px] font-bold tracking-[0.16em] text-[#34D399]">
                TAG: <span className="font-mono text-white">{animal.tagNumber}</span>
              </p>
              <h2 id="details-title" className="mt-0.5 text-xl font-bold text-[#F0F5F2]">
                {animal.name}
              </h2>
              <p className="text-xs text-[#829189]">
                {animal.breed} · {animal.species} ({animal.sex})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            type="button"
            aria-label="Close details"
            className="flex size-9 items-center justify-center rounded-md border border-[#2A4033] text-[#9AA9A0] hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="max-h-[calc(85dvh-120px)] space-y-5 overflow-y-auto p-5 sm:p-7">
          {/* Photo banner if available */}
          {photoUrl && (
            <div className="overflow-hidden rounded-md border border-[#24372D]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoUrl} alt={animal.name} className="h-56 w-full object-cover" />
            </div>
          )}

          {/* Quick Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <DetailMetric label="Status" value={animal.status} highlight />
            <DetailMetric label="Ownership" value={animal.ownershipType || 'Owned'} />
            <DetailMetric label="Age" value={animal.age} />
            <DetailMetric label="Purpose" value={animal.purpose || 'Not set'} />
          </div>

          {/* Identity details */}
          <section className="rounded-md border border-[#24372D] bg-[#0B1511] p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#34D399]">Animal Identity</h3>
            <div className="grid gap-2 text-xs sm:grid-cols-2">
              <DetailRow label="Tag Number" value={animal.tagNumber} />
              <DetailRow label="Name" value={animal.name} />
              <DetailRow label="Type / Species" value={`${animal.animalType || animal.species}${animal.otherAnimalType ? ` (${animal.otherAnimalType})` : ''}`} />
              <DetailRow label="Breed" value={animal.breed} />
              <DetailRow label="Sex" value={animal.sex} />
              <DetailRow label="Color / Markings" value={animal.colorMarkings || animal.color || 'Not recorded'} />
              <DetailRow label="Lifecycle Status" value={animal.animalStatus || 'Active'} />
              <DetailRow label="Milk Records" value={hasMilk ? `${animalMilk.length} logged · ${milkTotal.toLocaleString('en-KE')} L total` : 'None logged'} />
            </div>
          </section>

          {/* Acquisition details */}
          <section className="rounded-md border border-[#24372D] bg-[#0B1511] p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#34D399]">
              Acquisition ({animal.acquisitionMethod})
            </h3>
            <div className="grid gap-2 text-xs sm:grid-cols-2">
              {animal.acquisitionMethod === 'Born on Farm' && (
                <>
                  <DetailRow label="Date of Birth" value={animal.dateOfBirth || 'Not recorded'} />
                  <DetailRow label="Birth Type" value={animal.birthType || 'Single'} />
                  <DetailRow label="Birth Weight" value={animal.birthWeightKg !== null ? `${animal.birthWeightKg} kg` : 'Not recorded'} />
                  <DetailRow label="Mother / Dam Tag" value={animal.motherDamTag || 'Not recorded'} />
                  <DetailRow label="Father / Sire Tag" value={animal.fatherSireTag || 'Not recorded'} />
                </>
              )}
              {animal.acquisitionMethod === 'Bought' && (
                <>
                  <DetailRow label="Purchase Date" value={animal.purchaseDate || 'Not recorded'} />
                  <DetailRow label="Purchase Price" value={animal.purchasePriceKsh ? `KSh ${animal.purchasePriceKsh.toLocaleString('en-KE')}` : 'Not recorded'} />
                  <DetailRow label="Age at Purchase" value={animal.ageAtPurchase || 'Not recorded'} />
                  <DetailRow label="Seller Name" value={animal.sellerName || 'Not recorded'} />
                  <DetailRow label="Seller Phone" value={animal.sellerPhone || 'Not recorded'} />
                  <DetailRow label="Location" value={animal.purchaseLocation || 'Not recorded'} />
                </>
              )}
              {animal.acquisitionMethod === 'Consigned/Received' && (
                <>
                  <DetailRow label="Consignment Owner" value={animal.consignmentOwnerName || 'Not recorded'} />
                  <DetailRow label="Owner Phone" value={animal.consignmentOwnerPhone || 'Not recorded'} />
                  <DetailRow label="Date Received" value={animal.dateReceived || 'Not recorded'} />
                  <DetailRow label="Expected Return" value={animal.expectedReturnDate || 'Not set'} />
                  <DetailRow label="Reason" value={animal.consignmentReason || 'Not recorded'} />
                </>
              )}
            </div>
          </section>

          {/* Breeding details (if female) */}
          {animal.sex === 'Female' && (
            <section className="rounded-md border border-[#24372D] bg-[#0B1511] p-4">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#34D399]">Breeding Record</h3>
              <div className="grid gap-2 text-xs sm:grid-cols-2">
                <DetailRow label="Breeding Status" value={animal.breedingStatus || 'Unknown'} />
                <DetailRow label="First Breeding Date" value={animal.firstBreedingDate || 'Not recorded'} />
                <DetailRow label="Last Mating / AI Date" value={animal.lastMatingDate || 'Not recorded'} />
                <DetailRow label="Expected Delivery" value={animal.expectedDeliveryDate || 'Not set'} />
                <div className="sm:col-span-2">
                  <DetailRow label="Breeding Notes" value={animal.breedingNotes || 'None'} />
                </div>
              </div>
            </section>
          )}

          {/* Health details */}
          <section className="rounded-md border border-[#24372D] bg-[#0B1511] p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#34D399]">Health & Preventative Care</h3>
            <div className="grid gap-2 text-xs sm:grid-cols-2">
              <DetailRow label="Health Status" value={animal.healthStatus || animal.status} />
              <div className="sm:col-span-2">
                <h4 className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#34D399] mb-2">Quick status update</h4>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { value: 'Healthy' as AnimalStatus, label: 'Healthy', icon: Check, tone: 'border-[#34D399]/25 bg-[#34D399]/10 text-[#6EE7B7]' },
                    { value: 'Due soon' as AnimalStatus, label: 'Due soon', icon: Clock, tone: 'border-[#FBBF24]/25 bg-[#FBBF24]/10 text-[#FCD34D]' },
                    { value: 'Needs attention' as AnimalStatus, label: 'Needs attention', icon: AlertTriangle, tone: 'border-[#FB7185]/25 bg-[#FB7185]/10 text-[#FDA4AF]' },
                  ].map(({ value, label, icon: Icon, tone }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => onChangeStatus(value)}
                      className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-[9px] font-bold transition-colors ${
                        animal.status === value
                          ? tone
                          : 'border-[#24372D] bg-[#0B1511] text-[#6B7A70] hover:border-[#3B5546] hover:text-white'
                      }`}
                      title={`Set to ${label}`}
                    >
                      <Icon className="size-3" aria-hidden="true" />
                      {label.split(' ').map((w) => w[0]).join('')}
                    </button>
                  ))}
                </div>
              </div>
              <DetailRow label="Last Vaccination" value={animal.vaccinationDate || 'Not recorded'} />
              <DetailRow label="Next Vaccination" value={animal.nextVaccinationDate || 'Not scheduled'} />
              <DetailRow label="Last Deworming" value={animal.dewormingDate || 'Not recorded'} />
              <DetailRow label="Next Deworming" value={animal.nextDewormingDate || 'Not scheduled'} />
              <div className="sm:col-span-2">
                <DetailRow label="Health Notes" value={animal.healthNotes || 'None'} />
              </div>
            </div>
          </section>

          {/* Additional notes */}
          {animal.additionalNotes && (
            <section className="rounded-md border border-[#24372D] bg-[#0B1511] p-4">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#34D399]">Additional Notes</h3>
              <p className="text-xs leading-relaxed text-[#C4D0C9]">{animal.additionalNotes}</p>
            </section>
          )}

          {/* Milk production history */}
          <section className="rounded-md border border-[#24372D] bg-[#0B1511] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#67E8F9]">
                <Milk className="size-4 shrink-0" /> Milk production
                {milkTotal > 0 && (
                  <span className="rounded-full border border-[#22D3EE]/25 bg-[#22D3EE]/10 px-2 py-0.5 text-[9px] font-bold text-[#67E8F9]">
                    {milkTotal.toLocaleString('en-KE')} L total
                  </span>
                )}
              </h3>
              <button
                type="button"
                onClick={onAddMilk}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#22D3EE]/30 px-2 py-1 text-[9px] font-bold text-[#67E8F9] transition-colors hover:bg-[#22D3EE]/10"
              >
                <Plus className="size-3" /> Add milk
              </button>
            </div>
            {hasMilk ? (
              <div className="divide-y divide-white/[0.04]">
                {animalMilk.map((record) => (
                  <div key={record.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-[#E7EFEA]">
                        {record.recordedOn} · {record.session}
                        {typeof record.pricePerLitreKsh === 'number' && record.pricePerLitreKsh > 0 && (
                          <span className="ml-1.5 text-[10px] font-normal text-[#829189]">
                            @ {formatLedgerKsh(record.pricePerLitreKsh)}/L
                          </span>
                        )}
                      </span>
                      {record.notes && (
                        <span className="mt-0.5 block text-[10px] text-[#829189]">{record.notes}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-mono text-sm font-bold text-[#6EE7B7]">
                        {record.amountLitres} L
                      </span>
                      {typeof record.totalRevenueKsh === 'number' && record.totalRevenueKsh > 0 && (
                        <span className="block font-mono text-[10px] font-semibold text-[#67E8F9]">
                          {formatLedgerKsh(record.totalRevenueKsh)}
                        </span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#829189]">No milk records yet for this animal.</p>
            )}
          </section>

          {/* Medicine & treatment history */}
          <section className="rounded-md border border-[#24372D] bg-[#0B1511] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FDA4AF]">
                <Pill className="size-4 shrink-0" /> Medicine & treatment
                {medTotal > 0 && (
                  <span className="rounded-full border border-[#FB7185]/25 bg-[#FB7185]/10 px-2 py-0.5 text-[9px] font-bold text-[#FDA4AF]">
                    KSh {medTotal.toLocaleString('en-KE')}
                  </span>
                )}
              </h3>
              <button
                type="button"
                onClick={onAddMedicine}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#FB7185]/30 px-2 py-1 text-[9px] font-bold text-[#FDA4AF] transition-colors hover:bg-[#FB7185]/10"
              >
                <Plus className="size-3" /> Add medicine
              </button>
            </div>
            {hasMeds ? (
              <div className="divide-y divide-white/[0.04]">
                {animalMeds.map((record) => (
                  <div key={record.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-semibold text-[#E7EFEA]">
                          {record.medicineName}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-[#829189]">
                          {record.givenOn} · {record.category}
                          {record.dosage ? ` · ${record.dosage}${record.dosageUnit ? ` ${record.dosageUnit}` : ''}` : ''}
                        </span>
                        {record.administeredBy && (
                          <span className="mt-0.5 block text-[10px] text-[#829189]">
                            Administered by {record.administeredBy}
                          </span>
                        )}
                      </span>
                      {record.costKsh !== null && record.costKsh > 0 && (
                        <span className="shrink-0 font-mono text-xs font-bold text-[#FDA4AF]">
                          KSh {record.costKsh.toLocaleString('en-KE')}
                        </span>
                      )}
                    </div>
                    {record.nextDueDate && (
                      <span className="mt-1.5 inline-flex rounded border border-[#F3C96A]/25 bg-[#F3C96A]/10 px-2 py-0.5 text-[9px] font-semibold text-[#F3C96A]">
                        Next due: {record.nextDueDate}
                      </span>
                    )}
                    {record.notes && <p className="mt-1.5 text-[10px] text-[#9AA9A0]">{record.notes}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#829189]">No medicine or treatment records yet for this animal.</p>
            )}
          </section>
        </div>

        {/* Modal footer actions */}
        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-[#24372D] bg-[#111D18]/95 px-5 py-3 backdrop-blur sm:px-7">
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#FB7185]/30 px-3 text-xs font-semibold text-[#FDA4AF] transition-colors hover:bg-[#FB7185]/10"
          >
            <Trash2 className="size-3.5" /> Delete
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 rounded-md border border-[#2A4033] px-4 text-xs font-semibold text-[#C4D0C9] hover:border-zinc-500"
            >
              Close
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-[#34D399] px-4 text-xs font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7]"
            >
              <Pencil className="size-3.5" /> Edit animal
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function DetailMetric({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="rounded-md border border-[#24372D] bg-[#0B1511] p-2.5">
      <p className="text-[9px] font-bold uppercase tracking-wider text-[#718178]">{label}</p>
      <p className={`mt-1 truncate text-xs font-bold ${highlight ? 'text-[#34D399]' : 'text-[#E7EFEA]'}`}>{value}</p>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-white/[0.04] py-1.5 last:border-0">
      <span className="shrink-0 text-[#829189]">{label}:</span>
      <span className="min-w-0 break-words text-right font-semibold text-[#E7EFEA]">{value}</span>
    </div>
  );
}

function ListingCard({
  listing,
  onView,
  onInspectImage,
  onEdit,
  onDelete,
}: {
  listing: MarketplaceListing;
  onView: () => void;
  onInspectImage: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const imageUrl = sanitizeImageUrl(listing.attributes?.image_url);
  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-lg border border-[#24372D] bg-[#111D18] transition-colors hover:border-[#34D399]/50">
      <button
        type="button"
        onClick={imageUrl ? onInspectImage : onView}
        aria-label={imageUrl ? `Zoom photo of ${listing.title}` : `View details for ${listing.title}`}
        className="group/img relative aspect-[4/3] w-full overflow-hidden border-b border-[#24372D] bg-[#0B1511] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#34D399]"
      >
        {imageUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt={listing.title}
              className="size-full object-cover transition-transform duration-300 group-hover/img:scale-105"
            />
            <span className="pointer-events-none absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/65 px-1.5 py-0.5 text-[9px] font-semibold text-white backdrop-blur-xs">
              <ZoomIn aria-hidden="true" className="size-2.5 text-[#6EE7B7]" />
              <span className="hidden sm:inline">Zoom</span>
            </span>
          </>
        ) : (
          <div className="flex size-full flex-col items-center justify-center bg-gradient-to-br from-[#10261B] to-[#0B1511] p-2 text-center">
            <span className="text-2xl opacity-80">{listingCategoryIcon(listing.category)}</span>
            <span className="mt-1 text-[9px] font-semibold text-[#829189]">{listing.category}</span>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-1.5 top-1.5 flex items-start justify-between gap-1">
          <span
            className={`inline-flex max-w-[66%] items-center gap-1 truncate rounded border px-1.5 py-0.5 text-[8px] font-bold backdrop-blur-xs sm:text-[9px] ${listingCategoryTone(listing.category)} bg-[#07150F]/85`}
          >
            <span className="truncate">{listing.category}</span>
          </span>
          <span
            className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[8px] font-bold backdrop-blur-xs sm:text-[9px] ${
              listing.negotiable
                ? 'border-[#F59E0B]/40 bg-[#0B1511]/90 text-[#FCD34D]'
                : 'border-[#24372D] bg-[#0B1511]/90 text-[#9AA9A0]'
            }`}
          >
            {listing.negotiable ? 'Neg.' : 'Fixed'}
          </span>
        </div>
      </button>

      <div className="flex flex-1 flex-col p-2 sm:p-2.5">
        <button
          type="button"
          onClick={onView}
          className="line-clamp-2 min-h-[2rem] text-left text-[11px] font-bold leading-4 text-[#E7EFEA] transition-colors hover:text-[#6EE7B7] sm:text-xs"
        >
          {listing.title}
        </button>

        <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-[#9AA9A0]">
          <MapPin aria-hidden="true" className="size-2.5 shrink-0 text-[#67E8F9]" />
          <span className="truncate">
            {listing.locationCounty}
            {listing.contactName ? ` · ${listing.contactName}` : ''}
          </span>
        </p>

        <p className="mt-1.5 truncate font-mono text-xs font-black text-[#6EE7B7] sm:text-sm">
          {formatKsh(listing.priceKsh)}
        </p>

        <div className="mt-auto flex items-center gap-1 pt-2">
          <button
            type="button"
            onClick={onView}
            className="flex min-h-8 flex-1 items-center justify-center rounded-md bg-[#34D399] px-2 py-1 text-[10px] font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7] sm:text-[11px]"
          >
            View
          </button>
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Edit ${listing.title}`}
              title="Edit your listing"
              className="flex size-8 shrink-0 items-center justify-center rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/12 text-[#FCD34D] transition-colors hover:bg-[#F59E0B]/20"
            >
              <Pencil aria-hidden="true" className="size-3.5" />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              aria-label={`Delete ${listing.title}`}
              title="Delete your listing"
              className="flex size-8 shrink-0 items-center justify-center rounded-md border border-[#FB7185]/35 bg-[#FB7185]/10 text-[#FDA4AF] transition-colors hover:bg-[#FB7185]/20"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
            </button>
          )}
          {imageUrl && !onEdit && (
            <button
              type="button"
              onClick={onInspectImage}
              aria-label={`Zoom image for ${listing.title}`}
              className="flex size-8 shrink-0 items-center justify-center rounded-md border border-[#2A4033] bg-[#0B1511] text-[#C4D0C9] transition-colors hover:border-[#34D399]/60 hover:text-[#6EE7B7]"
            >
              <ZoomIn aria-hidden="true" className="size-3.5" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function ListingDetailsModal({ listing, canManage, onClose, onEdit, onDelete, onBlockSeller, onNotify }: {
  listing: MarketplaceListing;
  canManage: boolean;
  onClose: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onBlockSeller?: (identifier: string, label?: string) => Promise<void>;
  onNotify?: (message: string) => void;
}) {
  const imageUrl = sanitizeImageUrl(listing.attributes?.image_url);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(UGC_REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportSubmitted, setReportSubmitted] = useState(false);

  const sellerIdentifier = listing.ownerId || listing.contactPhone || listing.contactName || listing.id;
  const sellerLabel = listing.contactName || listing.contactPhone || 'Seller';

  async function handleSubmitListingReport(e: FormEvent) {
    e.preventDefault();
    setReportBusy(true);
    try {
      const res = await submitContentReport({
        targetType: 'marketplace_listing',
        targetId: listing.id,
        reportedUserIdentifier: sellerIdentifier,
        reason: reportReason,
        details: reportDetails,
      });
      if (!res.ok) {
        onNotify?.('Could not submit report right now. Check your connection and try again.');
        return;
      }
      setReportSubmitted(true);
      setReportOpen(false);
      setReportDetails('');
      onNotify?.('Report submitted for moderation review. Thank you for keeping OleraiRanchly safe.');
    } finally {
      setReportBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={listing.title}
        className="my-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-lg border border-[#2A4033] bg-[#111D18] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#24372D] px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md border border-[#2A4033] text-[#6EE7B7] sm:size-12">
              {listingCategoryIcon(listing.category)}
            </span>
            <div className="min-w-0">
              <p className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[9px] font-bold ${listingCategoryTone(listing.category)}`}>
                {listing.category}
              </p>
              <h2 className="mt-1.5 break-words text-base font-bold text-[#F0F5F2] sm:text-lg">{listing.title}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close listing details"
            className="flex size-9 shrink-0 items-center justify-center rounded-md border border-[#2A4033] text-[#9AA9A0] hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-5 px-5 py-5 sm:px-6">
          {imageUrl && (
            <div className="h-48 w-full overflow-hidden rounded-lg border border-[#24372D] bg-[#0B1511]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl} alt={listing.title} className="size-full object-cover" />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <DetailMetric label="Price" value={formatKsh(listing.priceKsh)} highlight />
            <DetailMetric label="Posted" value={formatRelativeTime(new Date(listing.createdAt).getTime())} />
            <DetailMetric label="County" value={listing.locationCounty} />
            <DetailMetric label="Price type" value={listing.negotiable ? 'Negotiable' : 'Fixed'} />
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#34D399]">Description</h3>
            <p className="text-sm leading-relaxed text-[#C4D0C9]">{listing.description || 'No description added.'}</p>
          </div>

          {(LISTING_ATTR_FIELDS[listing.category] ?? []).some((field) => listing.attributes?.[field.key]) && (
            <div className="rounded-md border border-[#24372D] bg-[#0B1511] p-4">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#34D399]">Specifications</h3>
              <div className="grid gap-2 text-xs sm:grid-cols-2">
                {(LISTING_ATTR_FIELDS[listing.category] ?? []).map((field) => {
                  const value = listing.attributes?.[field.key];
                  if (!value) return null;
                  const label = field.label.replace(/\s*\(.*\)\s*$/, '');
                  return <DetailRow key={field.key} label={label} value={value} />;
                })}
              </div>
            </div>
          )}

          <div className="rounded-md border border-[#24372D] bg-[#0B1511] p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#34D399]">Seller details</h3>
            <div className="grid gap-2 text-xs sm:grid-cols-2">
              <DetailRow label="Contact person" value={listing.contactName || 'Farmer'} />
              <DetailRow label="Phone" value={listing.contactPhone || 'Contact via marketplace'} />
              <DetailRow label="Location" value={listing.locationCounty} />
              <DetailRow label="Posted" value={formatRelativeTime(new Date(listing.createdAt).getTime())} />
            </div>
            {listing.contactPhone && (
              <a
                href={`tel:${listing.contactPhone.replace(/[^+0-9]/g, '')}`}
                className="mt-4 inline-flex min-h-9 items-center gap-2 rounded-md bg-[#34D399] px-4 text-xs font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7]"
              >
                <Phone className="size-3.5" /> Call seller
              </a>
            )}
          </div>

          {!canManage && reportOpen && (
            <form onSubmit={(e) => void handleSubmitListingReport(e)} className="space-y-3 rounded-md border border-[#F59E0B]/30 bg-[#0B1511] p-4">
              <p className="text-xs font-bold text-[#FCD34D]">Report this listing</p>
              <label className="block text-[11px] font-semibold text-[#C4D0C9]">
                Reason
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-[#2A4033] bg-[#111D18] px-2.5 text-xs text-[#F0F5F2] outline-none focus:border-[#34D399]"
                >
                  {UGC_REPORT_REASONS.map((reason) => (
                    <option key={reason} value={reason}>{reason}</option>
                  ))}
                </select>
              </label>
              <label className="block text-[11px] font-semibold text-[#C4D0C9]">
                Details (optional)
                <textarea
                  rows={2}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Describe why this listing violates marketplace guidelines..."
                  className="mt-1 w-full rounded-md border border-[#2A4033] bg-[#111D18] p-2.5 text-xs text-[#F0F5F2] placeholder:text-[#596A60] outline-none focus:border-[#34D399]"
                />
              </label>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="min-h-8 rounded-md border border-[#2A4033] px-3 text-[11px] font-semibold text-[#9AA9A0] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reportBusy}
                  className="min-h-8 rounded-md bg-[#F59E0B] px-3 text-[11px] font-bold text-[#07150F] hover:bg-[#FCD34D] disabled:opacity-60"
                >
                  {reportBusy ? 'Submitting…' : 'Submit report'}
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-[#24372D] bg-[#111D18]/95 px-5 py-3 backdrop-blur sm:px-6">
          {canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              {onEdit && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-3 text-xs font-bold text-[#FCD34D] transition-colors hover:bg-[#F59E0B]/20"
                >
                  <Pencil className="size-3.5" /> Edit listing
                </button>
              )}
              <button
                type="button"
                onClick={onDelete}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#FB7185]/30 px-3 text-xs font-semibold text-[#FDA4AF] transition-colors hover:bg-[#FB7185]/10"
              >
                <Trash2 className="size-3.5" /> Remove
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={reportSubmitted}
                onClick={() => setReportOpen((prev) => !prev)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-[#F59E0B]/30 px-2.5 text-[11px] font-semibold text-[#FCD34D] transition-colors hover:bg-[#F59E0B]/10 disabled:opacity-50"
              >
                <Flag className="size-3.5" /> {reportSubmitted ? 'Reported' : 'Report'}
              </button>
              {onBlockSeller && (
                <button
                  type="button"
                  onClick={() => void onBlockSeller(sellerIdentifier, sellerLabel)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-[#FB7185]/30 px-2.5 text-[11px] font-semibold text-[#FDA4AF] transition-colors hover:bg-[#FB7185]/10"
                >
                  <Ban className="size-3.5" /> Block seller
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-md border border-[#2A4033] px-4 text-xs font-semibold text-[#C4D0C9] hover:border-zinc-500"
          >
            Close
          </button>
        </div>
      </section>
    </div>
  );
}

const LISTING_CATEGORY_PLACEHOLDERS: Record<
  ListingCategory,
  { title: string; description: string; price: string }
> = {
  Livestock: {
    title: 'e.g. Friesian heifer, 18 months',
    description: 'Breed, age, milk yield or weight, vaccination & deworming status, viewing location…',
    price: 'e.g. 85000',
  },
  Feed: {
    title: 'e.g. Boma Rhodes hay bales or Dairy Meal 70kg',
    description: 'Feed type, bag or bale weight, moisture quality, minimum order, pickup or delivery…',
    price: 'e.g. 3200',
  },
  Supplements: {
    title: 'e.g. Maclik Super mineral lick, 10kg',
    description: 'Target animals, pack size, mineral/vitamin content, expiry date, bulk discount…',
    price: 'e.g. 1450',
  },
  Equipment: {
    title: 'e.g. Portable electric milking machine (single bucket)',
    description: 'Brand, condition (new/used), capacity, power source, warranty, delivery…',
    price: 'e.g. 48000',
  },
  Medicines: {
    title: 'e.g. Albendazole 10% oral dewormer, 1L',
    description: 'Active ingredient, target species, pack size, expiry date, storage & usage notes…',
    price: 'e.g. 1200',
  },
  Produce: {
    title: 'e.g. Fresh raw cow milk (20L) or Kienyeji eggs',
    description: 'Milking/harvest time, quantity available, packaging, chilling or delivery options…',
    price: 'e.g. 1300',
  },
  Transport: {
    title: 'e.g. Livestock pickup & Canter transport (Bomet – Nakuru)',
    description: 'Vehicle type, animal capacity, routes covered, availability, loading ramp…',
    price: 'e.g. 6500',
  },
  Services: {
    title: 'e.g. Silage chopping & bailing or AI breeding service',
    description: 'Service scope, experience/certification, counties covered, rate per acre/animal…',
    price: 'e.g. 2500',
  },
  Other: {
    title: 'e.g. Treated fencing posts or dairy farm lease',
    description: 'Describe the item, condition, quantity available, location, and terms…',
    price: 'e.g. 5000',
  },
};

function PostListingDialog({
  defaultCounty,
  initialImageFile,
  listingToEdit,
  existingListings,
  onClose,
  onCreated,
  onUpdated,
}: {
  defaultCounty: string;
  initialImageFile?: File;
  listingToEdit?: MarketplaceListing;
  existingListings?: MarketplaceListing[];
  onClose: () => void;
  onCreated: (listing: MarketplaceListing) => void;
  onUpdated?: (listing: MarketplaceListing) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [category, setCategory] = useState<ListingCategory>(listingToEdit?.category ?? 'Livestock');
  const [title, setTitle] = useState(listingToEdit?.title ?? '');
  const [description, setDescription] = useState(listingToEdit?.description ?? '');
  const [priceKsh, setPriceKsh] = useState(
    listingToEdit ? String(listingToEdit.priceKsh) : '',
  );
  const [negotiable, setNegotiable] = useState(Boolean(listingToEdit?.negotiable));
  const [attributes, setAttributes] = useState<Record<string, string>>(
    () => (listingToEdit?.attributes ? { ...listingToEdit.attributes } : {}),
  );
  const [imageUrl, setImageUrl] = useState(listingToEdit?.attributes?.image_url ?? '');
  const [detectingImage, setDetectingImage] = useState(Boolean(initialImageFile));
  const [detectedResult, setDetectedResult] = useState<SmartImageDetectionResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const priceInputRef = useRef<HTMLInputElement>(null);

  const setAttr = (key: string, value: string) => {
    setAttributes((current) => {
      const next = { ...current };
      if (value.trim()) next[key] = value.trim();
      else delete next[key];
      return next;
    });
  };

  const applyDetectedToListingForm = (res: SmartImageDetectionResult) => {
    setDetectedResult(res);
    setImageUrl(res.imageUrl);
    setCategory(res.farmerCategory);
    setTitle(res.name);
    setDescription(res.description);
    setAttributes({
      ...res.farmerAttributes,
      image_url: res.imageUrl,
    });
    if (res.negotiable !== undefined) setNegotiable(res.negotiable);

    if (res.rememberedPrice && res.rememberedSellPrice) {
      setPriceKsh(String(res.rememberedSellPrice));
    } else {
      // No previous price in memory for this item — pre-fill reference price and focus input so farmer can edit it easily
      setPriceKsh(String(res.referenceSellPrice));
      setTimeout(() => {
        priceInputRef.current?.focus();
        priceInputRef.current?.select();
      }, 80);
    }
  };

  const runSmartListingPhotoScan = async (file: File) => {
    setDetectingImage(true);
    try {
      const res = await analyzeProductImageFile(file, {
        existingListings,
        preferredRole: 'farmer',
      });
      applyDetectedToListingForm(res);
    } catch {
      // ignore
    } finally {
      setDetectingImage(false);
    }
  };

  useEffect(() => {
    if (!initialImageFile) return;
    let active = true;
    analyzeProductImageFile(initialImageFile, {
      existingListings,
      preferredRole: 'farmer',
    })
      .then((res) => {
        if (!active) return;
        applyDetectedToListingForm(res);
      })
      .catch(() => {
        // ignore
      })
      .finally(() => {
        if (active) setDetectingImage(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialImageFile]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void runSmartListingPhotoScan(file);
  };

  const handleSwitchTemplate = (tpl: SmartProductTemplate) => {
    if (!detectedResult) return;
    const nextRes = switchDetectedTemplate(tpl, detectedResult, undefined, existingListings);
    applyDetectedToListingForm(nextRes);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const formData = new FormData(event.currentTarget);
    const cleanTitle = title.trim();
    const cleanDesc = description.trim() || null;
    const price = Number(priceKsh.trim());
    const locationCounty = String(formData.get('location_county') ?? '') || 'Other';
    const contactName = String(formData.get('contact_name') ?? '').trim() || null;
    const contactPhone = String(formData.get('contact_phone') ?? '').trim() || null;

    if (!cleanTitle) {
      setError('Give your listing a short, clear title.');
      return;
    }
    if (!priceKsh.trim() || !Number.isFinite(price) || price < 0) {
      setError('Enter a valid asking price in KSh.');
      return;
    }

    // Save in Smart Price Memory so next time the farmer uploads this item, its price is remembered automatically
    rememberSmartProductPrice({
      imageHash: detectedResult?.imageHash,
      fileNameKey: detectedResult?.fileName,
      name: cleanTitle,
      agroCategory: detectedResult?.agroCategory ?? 'Feed',
      farmerCategory: category,
      emoji: detectedResult?.emoji ?? '🌾',
      description: cleanDesc ?? undefined,
      sellPrice: price,
      negotiable,
      farmerAttributes: attributes,
    });

    setSaving(true);
    try {
      const finalAttrs = { ...attributes };
      if (imageUrl) {
        finalAttrs.image_url = imageUrl;
      } else {
        delete finalAttrs.image_url;
      }
      const payload = {
        category,
        title: cleanTitle,
        description: cleanDesc,
        price_ksh: price,
        negotiable,
        attributes: finalAttrs,
        location_county: locationCounty,
        contact_name: contactName,
        contact_phone: contactPhone,
      };
      if (listingToEdit) {
        const updated = await updateMarketplaceListing(listingToEdit.id, payload);
        if (onUpdated) onUpdated(updated);
        else onCreated(updated);
      } else {
        const listing = await createMarketplaceListing(payload);
        onCreated(listing);
      }
    } catch (cause) {
      setError(cause instanceof MarketplaceDataError ? cause.message : 'We could not save your listing. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Post a listing"
        className="my-auto max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-lg border border-[#2A4033] bg-[#111D18] p-4 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#F59E0B]/15 text-[#FCD34D] sm:size-11">
              <ShoppingBag className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold tracking-[0.16em] text-[#F59E0B]">MARKETPLACE · SMART PHOTO VISION</p>
              <h2 className="mt-0.5 text-lg font-bold text-[#F0F5F2] sm:text-xl">Post or Update a Listing</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex size-9 shrink-0 items-center justify-center rounded-md border border-[#2A4033] text-[#9AA9A0] hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* SMART PHOTO UPLOAD & AUTO-DETECTION PANEL */}
          <div
            className={`rounded-xl border p-3.5 transition-all ${
              detectedResult
                ? 'border-[#34D399]/60 bg-gradient-to-br from-[#0F291E]/90 to-[#0B1511]'
                : 'border-dashed border-[#22D3EE]/45 bg-[#0D2025]/50'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imageUrl}
                    alt="Uploaded item"
                    className="size-14 shrink-0 rounded-lg border-2 border-[#34D399] object-cover"
                  />
                ) : (
                  <div className="flex size-14 shrink-0 items-center justify-center rounded-lg border border-[#22D3EE]/35 bg-[#22D3EE]/10 text-2xl">
                    📸
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-[#6EE7B7]">
                      ✨ Upload Item Photo · Auto-Detect Details &amp; Price Memory
                    </span>
                    {detectingImage && (
                      <span className="rounded-full bg-[#22D3EE]/20 px-2 py-0.5 text-[10px] font-bold text-[#67E8F9]">
                        🔍 Detecting item details…
                      </span>
                    )}
                    {detectedResult && !detectingImage && (
                      <span className="rounded-full bg-[#34D399]/20 px-2 py-0.5 text-[10px] font-bold text-[#6EE7B7]">
                        ✅ {detectedResult.confidencePct}% Match · {detectedResult.farmerCategory} Cluster
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-[#9AA9A0]">
                    {detectedResult
                      ? `Detected "${detectedResult.name}" — category, specifications & description updated automatically.`
                      : 'Upload a photo of your livestock, produce, feed, or equipment to auto-fill all details!'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-md bg-[#34D399] px-3 py-1.5 text-xs font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7]"
                >
                  <Camera className="size-3.5" /> {imageUrl ? 'Change Photo' : 'Upload Photo'}
                </button>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl('');
                      setDetectedResult(null);
                    }}
                    className="min-h-9 rounded-md border border-[#2A4033] px-2.5 py-1.5 text-xs font-semibold text-[#9AA9A0] hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {detectedResult && (
              <div className="mt-3 space-y-2 border-t border-[#24372D] pt-2.5">
                <div
                  className={`rounded-md border px-3 py-2 text-[11px] font-semibold ${
                    detectedResult.rememberedPrice
                      ? 'border-[#34D399]/40 bg-[#34D399]/15 text-[#6EE7B7]'
                      : 'border-[#F59E0B]/45 bg-[#F59E0B]/15 text-[#FCD34D]'
                  }`}
                >
                  {detectedResult.rememberedPrice ? (
                    <>
                      🧠 <strong>Remembered Previous Price ({formatKsh(detectedResult.rememberedSellPrice ?? Number(priceKsh))}):</strong>{' '}
                      Your previous price and item details were restored automatically — ready to post!
                    </>
                  ) : (
                    <>
                      ✏️ <strong>Details Auto-Detected!</strong> We didn&apos;t find a previous price for this item in your memory — confirm or edit the{' '}
                      <strong>Asking Price</strong> below (it will be remembered next time).
                    </>
                  )}
                </div>

                {/* Quick 1-click item switcher for generic filenames */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold text-[#829189]">🎯 Detected Item (click to switch):</span>
                  {SMART_PRODUCT_TEMPLATES.map((tpl) => {
                    const isSelected = detectedResult.templateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleSwitchTemplate(tpl)}
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition-colors ${
                          isSelected
                            ? 'border-[#34D399] bg-[#34D399]/20 text-[#6EE7B7]'
                            : 'border-[#24372D] bg-[#0B1511] text-[#9AA9A0] hover:text-white'
                        }`}
                      >
                        {tpl.emoji} {tpl.name.split(' (')[0]}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div>
            <span className="text-xs font-semibold text-[#C4D0C9]">Category Cluster</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {LISTING_CATEGORIES.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setCategory(option)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${category === option
                    ? 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-[#FCD34D]'
                    : 'border-[#2A4033] bg-[#0B1511] text-[#9AA9A0] hover:text-white'}`}
                >
                  <span className="text-[#718178]">{listingCategoryIcon(option)}</span>
                  {option}
                </button>
              ))}
            </div>
          </div>

          <label className="block text-xs font-semibold text-[#C4D0C9]">
            Title {detectedResult && <span className="ml-1 text-[10px] font-bold text-[#34D399]">· ✨ Auto-filled from photo</span>}
            <input
              name="title"
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={LISTING_CATEGORY_PLACEHOLDERS[category].title}
              className="mt-2 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#F59E0B]"
            />
          </label>

          <div className="rounded-md border border-[#F59E0B]/15 bg-[#F59E0B]/[0.04] p-3.5">
            <span className="text-[10px] font-bold tracking-[0.14em] text-[#F59E0B]">KEY DETAILS · {category.toUpperCase()}</span>
            {category === 'Other' ? (
              <p className="mt-2 text-xs text-[#829189]">Describe everything about your item freely in the description below.</p>
            ) : (
              <>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {(LISTING_ATTR_FIELDS[category] ?? []).map((field) => (
                    <label key={field.key} className="block text-xs font-semibold text-[#C4D0C9]">
                      {field.label}
                      {field.options ? (
                        <select
                          value={attributes[field.key] ?? ''}
                          onChange={(event) => setAttr(field.key, event.target.value)}
                          className="mt-2 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none focus:border-[#F59E0B]"
                        >
                          <option value="">Choose {field.label.toLowerCase()}…</option>
                          {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={attributes[field.key] ?? ''}
                          onChange={(event) => setAttr(field.key, event.target.value)}
                          placeholder={field.placeholder}
                          className="mt-2 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#F59E0B]"
                        />
                      )}
                    </label>
                  ))}
                </div>
                <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[#829189]">
                  <Sparkles className="size-3.5 text-[#F59E0B]" />
                  <span key={category}>Preview: <span className="font-semibold text-[#FCD34D]">{(LISTING_ATTR_FIELDS[category] ?? []).map((field) => attributes[field.key]).filter(Boolean).join(' · ') || 'Fill in the details above…'}</span></span>
                </p>
              </>
            )}
          </div>

          <label className="block text-xs font-semibold text-[#C4D0C9]">
            Description {detectedResult && <span className="ml-1 text-[10px] font-bold text-[#34D399]">· ✨ Auto-filled from photo</span>}
            <textarea
              name="description"
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-2 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 py-2 text-sm text-white outline-none focus:border-[#F59E0B]"
              placeholder={LISTING_CATEGORY_PLACEHOLDERS[category].description}
            />
          </label>

          <label className="block text-xs font-semibold text-[#C4D0C9]">
            Asking price (KSh){' '}
            {detectedResult && (
              <span className={`ml-1 text-[10px] font-bold ${detectedResult.rememberedPrice ? 'text-[#34D399]' : 'text-[#FCD34D]'}`}>
                {detectedResult.rememberedPrice
                  ? '· 🧠 Remembered from your previous price'
                  : '· ✏️ Edit if needed (will be remembered next time)'}
              </span>
            )}
            <input
              ref={priceInputRef}
              name="price_ksh"
              type="number"
              min="0"
              step="0.01"
              required
              value={priceKsh}
              onChange={(e) => setPriceKsh(e.target.value)}
              placeholder={LISTING_CATEGORY_PLACEHOLDERS[category].price}
              className={`mt-2 h-10 w-full rounded-md border bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#F59E0B] ${
                detectedResult && !detectedResult.rememberedPrice
                  ? 'border-[#F59E0B] ring-2 ring-[#F59E0B]/25'
                  : 'border-[#2A4033]'
              }`}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              County
              <select name="location_county" defaultValue={listingToEdit?.locationCounty || defaultCounty} className="mt-2 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none focus:border-[#F59E0B]">
                {KENYA_COUNTIES.map((county) => <option key={county}>{county}</option>)}
              </select>
            </label>
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Contact person (optional)
              <input
                name="contact_name"
                type="text"
                maxLength={120}
                defaultValue={listingToEdit?.contactName ?? ''}
                placeholder="e.g. John Kamau"
                className="mt-2 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#F59E0B]"
              />
            </label>
          </div>

          <label className="block text-xs font-semibold text-[#C4D0C9]">
            Contact phone (optional)
            <input
              name="contact_phone"
              type="tel"
              maxLength={20}
              defaultValue={listingToEdit?.contactPhone ?? ''}
              placeholder="e.g. 07XX XXX XXX"
              className="mt-2 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#F59E0B]"
            />
          </label>

          <ToggleRow title="Price is negotiable" note="Allow buyers to bargain on this price." checked={negotiable} onChange={setNegotiable} />

          {error && (
            <p role="alert" className="rounded-md border border-[#FB7185]/25 bg-[#FB7185]/[0.07] px-3 py-2 text-xs text-[#FDA4AF]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#24372D] pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-10 rounded-md border border-[#2A4033] px-4 text-xs font-semibold text-[#C4D0C9] hover:border-zinc-500 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#F59E0B] px-4 text-xs font-bold text-[#241505] transition-colors hover:bg-[#FBBF24] disabled:cursor-wait disabled:opacity-60"
            >
              {saving ? 'Posting…' : 'Post listing'} <Check className="size-4" />
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function ProviderCard({ provider }: { provider: VeterinarianProfile }) {
  return (
    <article className="rounded-lg border border-[#24372D] bg-[#111D18] p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md border border-[#67E8F9]/20 bg-[#67E8F9]/10 text-[#67E8F9]">
          <Stethoscope className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-sm font-bold text-[#E7EFEA]">{provider.fullName}</h2>
          <p className="mt-1 text-[10px] text-[#829189]">{provider.professionalTitle} · {provider.specialty}</p>
        </div>
      </div>
      <div className="mt-4 space-y-2 text-xs">
        <p className="text-[#C4D0C9]">{provider.county} · {provider.serviceArea}</p>
        <p className="text-[#9AA9A0]"><span className="font-semibold text-[#C4D0C9]">Availability:</span> {provider.availability}</p>
        <p className="text-[#9AA9A0]"><span className="font-semibold text-[#C4D0C9]">Phone:</span> {provider.phone}</p>
      </div>
      <a
        href={`tel:${provider.phone.replace(/[^\d+]/g, '')}`}
        className="mt-4 flex min-h-9 w-full items-center justify-center rounded-md bg-[#67E8F9]/10 text-xs font-bold text-[#67E8F9] hover:bg-[#67E8F9]/15"
      >
        Call veterinarian
      </a>
    </article>
  );
}

function DistributionRow({ label, value, total, color }: { label: string; value: number; total: number; color: string }) {
  return <div className="mb-4 last:mb-0"><div className="mb-2 flex justify-between text-xs"><span className="text-[#C4D0C9]">{label}</span><span className="font-mono text-[#9AA9A0]">{value}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-[#24372D]"><div className="h-full rounded-full" style={{ width: `${total ? Math.max(8, value / total * 100) : 0}%`, backgroundColor: color }} /></div></div>;
}

function ToggleRow({ title, note, checked, onChange }: { title: string; note: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <div className="flex items-center justify-between gap-4 border-b border-[#24372D] py-3 last:border-0"><span className="min-w-0"><span className="block text-xs font-semibold text-[#E7EFEA]">{title}</span><span className="mt-1 block text-[10px] text-[#829189]">{note}</span></span><button type="button" role="switch" aria-checked={checked} aria-label={title} onClick={() => onChange(!checked)} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-[#34D399]' : 'bg-[#2A4033]'}`}><span className={`absolute top-1 size-4 rounded-full bg-white transition-all ${checked ? 'left-6' : 'left-1'}`} /></button></div>;
}

function EmptyState({ title, note }: { title: string; note: string }) {
  return <div className="rounded-lg border border-dashed border-[#2A4033] bg-[#111D18]/60 px-5 py-12 text-center"><Search className="mx-auto size-6 text-[#596A60]" /><h2 className="mt-3 text-sm font-bold text-[#D4DED8]">{title}</h2><p className="mt-1 text-xs text-[#829189]">{note}</p></div>;
}

function AddMedicineDialog({ animals, defaultAnimalId, onClose, onSaved }: {
  animals: Animal[];
  defaultAnimalId?: string;
  onClose: () => void;
  onSaved: (record: MedicineRecord) => void;
}) {
  const [animalId, setAnimalId] = useState(defaultAnimalId ?? '');
  const [category, setCategory] = useState<MedicineCategory>('Vaccine');
  const [givenOn, setGivenOn] = useState(dateToday);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const formData = new FormData(event.currentTarget);
    const medicineName = String(formData.get('medicine_name') ?? '').trim();
    const dosage = String(formData.get('dosage') ?? '').trim() || null;
    const dosageUnit = String(formData.get('dosage_unit') ?? '').trim() || null;
    const givenOn = String(formData.get('given_on') ?? '');
    const nextDueDate = String(formData.get('next_due_date') ?? '').trim() || null;
    const costRaw = String(formData.get('cost_ksh') ?? '').trim();
    const costKsh = costRaw ? Number(costRaw) : null;
    const administeredBy = String(formData.get('administered_by') ?? '').trim() || null;
    const notes = String(formData.get('notes') ?? '').trim() || null;
    if (!animalId) {
      setError('Choose which animal received treatment.');
      return;
    }
    if (!medicineName) {
      setError('Enter the medicine or treatment name.');
      return;
    }
    if (!givenOn) {
      setError('Pick the date it was given.');
      return;
    }
    if (costRaw && (!Number.isFinite(costKsh) || (costKsh ?? 0) < 0)) {
      setError('Enter a valid cost in KSh (0 or more).');
      return;
    }
    setSaving(true);
    try {
      const record = await createMyMedicineRecord(animalId, {
        medicine_name: medicineName,
        category,
        dosage,
        dosage_unit: dosageUnit,
        given_on: givenOn,
        next_due_date: nextDueDate,
        cost_ksh: costKsh,
        administered_by: administeredBy,
        notes,
      });
      onSaved(record);
    } catch (cause) {
      setError(cause instanceof RecordDataError ? cause.message : 'We could not save this medicine record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Add medicine record"
        className="my-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-lg border border-[#2A4033] bg-[#111D18] p-4 shadow-2xl sm:p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#FB7185]/15 text-[#FDA4AF] sm:size-11">
              <Pill className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold tracking-[0.16em] text-[#FB7185]">HEALTH LOG</p>
              <h2 className="mt-0.5 text-lg font-bold text-[#F0F5F2] sm:text-xl">Add medicine record</h2>
            </div>
          </div>
          <button
            onClick={onClose}
            type="button"
            aria-label="Close dialog"
            className="flex size-9 shrink-0 items-center justify-center rounded-md border border-[#2A4033] text-[#9AA9A0] hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-semibold text-[#C4D0C9]">
            Animal
            <select
              value={animalId}
              onChange={(event) => setAnimalId(event.target.value)}
              required
              className="mt-2 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none focus:border-[#FB7185]"
            >
              <option value="">Choose an animal…</option>
              {animals.map((animal) => (
                <option key={animal.id} value={animal.id}>
                  {animal.tagNumber} · {animal.name} · {animal.breed}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-semibold text-[#C4D0C9]">
            Medicine / treatment name
            <input
              name="medicine_name"
              type="text"
              required
              maxLength={120}
              placeholder="e.g. Oxytetracycline 200 LA"
              className="mt-2 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#FB7185]"
            />
          </label>

          <div>
            <span className="text-xs font-semibold text-[#C4D0C9]">Category</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {MEDICINE_CATEGORIES.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setCategory(option)}
                  className={`min-h-9 rounded-full border px-3 text-xs font-semibold transition-colors ${category === option
                    ? 'border-[#FB7185]/60 bg-[#FB7185]/15 text-[#FDA4AF]'
                    : 'border-[#2A4033] bg-[#0B1511] text-[#9AA9A0] hover:text-white'}`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Dosage
              <input
                name="dosage"
                type="text"
                placeholder="e.g. 10"
                className="mt-2 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#FB7185]"
              />
            </label>
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Unit
              <select
                name="dosage_unit"
                className="mt-2 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none focus:border-[#FB7185]"
              >
                {['mL', 'g', 'mg', 'tablets', 'sachet', 'bolus', 'dose'].map((unit) => (
                  <option key={unit}>{unit}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Date given
              <input
                name="given_on"
                type="date"
                required
                value={givenOn}
                onChange={(event) => setGivenOn(event.target.value)}
                max={dateToday}
                className="mt-2 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none focus:border-[#FB7185]"
              />
            </label>
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Next due (optional)
              <input
                name="next_due_date"
                type="date"
                min={givenOn}
                defaultValue=""
                className="mt-2 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none focus:border-[#FB7185]"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Cost (KSh, optional)
              <input
                name="cost_ksh"
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 450"
                className="mt-2 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#FB7185]"
              />
            </label>
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Administered by (optional)
              <input
                name="administered_by"
                type="text"
                maxLength={120}
                placeholder="e.g. Vet John Kamau"
                className="mt-2 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-normal text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#FB7185]"
              />
            </label>
          </div>

          <label className="block text-xs font-semibold text-[#C4D0C9]">
            Notes
            <textarea
              name="notes"
              rows={3}
              className="mt-2 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 py-2 text-sm text-white outline-none focus:border-[#FB7185]"
              placeholder="e.g. observe withdrawal period before milking"
            />
          </label>

          {error && (
            <p role="alert" className="rounded-md border border-[#FB7185]/25 bg-[#FB7185]/[0.07] px-3 py-2 text-xs text-[#FDA4AF]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#24372D] pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-10 rounded-md border border-[#2A4033] px-4 text-xs font-semibold text-[#C4D0C9] hover:border-zinc-500 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#FB7185] px-4 text-xs font-bold text-[#1A0B0F] transition-colors hover:bg-[#FDA4AF] disabled:cursor-wait disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save medicine record'} <Check className="size-4" />
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function AgroStoreProductCard({
  product,
  onInspect,
}: {
  product: AgroStoreProduct;
  onInspect: () => void;
}) {
  const outOfStock = product.stock <= 0;
  const phoneHref = product.shopPhone?.trim().replace(/[^+0-9]/g, '');
  const displayShopName =
    product.shopName && product.shopName.trim().toLowerCase() === 'your agro-chemist shop'
      ? 'Your Agro-Vet Shop'
      : product.shopName || 'Agro-Vet shop';
  const mappedCategory: ListingCategory =
    product.category === 'Drugs'
      ? 'Medicines'
      : product.category === 'Feed'
        ? 'Feed'
        : product.category === 'Supplements'
          ? 'Supplements'
          : 'Equipment';

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-lg border border-[#2C4739] bg-[#111D18] transition-colors hover:border-[#34D399]/60">
      <button
        type="button"
        onClick={onInspect}
        aria-label={`View larger photo and details for ${product.name}`}
        className="group/img relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden border-b border-[#24372D] bg-[#0B1511] p-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#34D399] sm:p-2.5"
      >
        {sanitizeImageUrl(product.imageUrl) ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={sanitizeImageUrl(product.imageUrl) ?? ''}
              alt={product.name}
              className="size-full object-contain transition-transform duration-300 group-hover/img:scale-105"
            />
            <span className="pointer-events-none absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold text-white backdrop-blur-xs">
              <ZoomIn aria-hidden="true" className="size-2.5 text-[#6EE7B7]" />
              <span className="hidden sm:inline">Zoom</span>
            </span>
          </>
        ) : (
          <div className="flex size-full flex-col items-center justify-center">
            <span className="text-3xl sm:text-4xl">{product.emoji || '🧪'}</span>
            <span className="mt-1 text-[9px] font-semibold text-[#829189]">No photo</span>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-1.5 top-1.5 flex items-start justify-between gap-1">
          <span
            className={`inline-flex max-w-[66%] items-center gap-1 truncate rounded border px-1.5 py-0.5 text-[8px] font-bold backdrop-blur-xs sm:text-[9px] ${listingCategoryTone(mappedCategory)} bg-[#07150F]/85`}
          >
            <span className="truncate">{mappedCategory}</span>
          </span>
          <span
            className={`shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[8px] font-bold backdrop-blur-xs sm:text-[9px] ${
              outOfStock
                ? 'border-[#FB7185]/40 bg-[#0B1511]/90 text-[#FDA4AF]'
                : 'border-[#34D399]/35 bg-[#0B1511]/90 text-[#6EE7B7]'
            }`}
          >
            {outOfStock ? 'Out' : `${product.stock} left`}
          </span>
        </div>
      </button>

      <div className="flex flex-1 flex-col p-2 sm:p-2.5">
        <button
          type="button"
          onClick={onInspect}
          className="line-clamp-2 min-h-[2rem] text-left text-[11px] font-bold leading-4 text-[#F0F5F2] transition-colors hover:text-[#6EE7B7] sm:text-xs"
        >
          {product.name}
        </button>

        <p className="mt-0.5 truncate text-[10px] text-[#9AA9A0]">
          {displayShopName} · {product.shopCounty || 'Other'}
        </p>

        <div className="mt-1.5 flex items-baseline gap-1 overflow-hidden">
          <span className="shrink-0 font-mono text-xs font-black text-[#6EE7B7] sm:text-sm">
            {formatKsh(product.sellPrice)}
          </span>
          <span className="truncate text-[9px] text-[#829189]">
            / {product.packSize || 'unit'}
          </span>
        </div>

        <div className="mt-auto flex items-center gap-1.5 pt-2">
          {phoneHref ? (
            <a
              href={`tel:${phoneHref}`}
              aria-label={`Call ${displayShopName} at ${product.shopPhone}`}
              className="inline-flex min-h-8 flex-1 items-center justify-center gap-1 rounded-md bg-[#34D399] px-2 py-1 text-[10px] font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7] sm:text-[11px]"
            >
              <Phone aria-hidden="true" className="size-3 shrink-0" />
              <span className="truncate sm:hidden">Call shop</span>
              <span className="hidden truncate sm:inline">Call {product.shopPhone}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={onInspect}
              className="inline-flex min-h-8 flex-1 items-center justify-center rounded-md border border-[#2A4033] px-2 py-1 text-[10px] font-semibold text-[#C4D0C9] hover:border-[#34D399]/60"
            >
              Details
            </button>
          )}
          <button
            type="button"
            onClick={onInspect}
            aria-label={`Inspect and zoom ${product.name}`}
            className="flex size-8 shrink-0 items-center justify-center rounded-md border border-[#2A4033] bg-[#0B1511] text-[#C4D0C9] transition-colors hover:border-[#34D399]/60 hover:text-[#6EE7B7]"
          >
            <ZoomIn aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
}

function AgroOnlineCheckoutModal({
  products,
  cart,
  farmerName,
  farmerEmail,
  farmerPhone,
  defaultCounty,
  defaultAddress,
  onChangeQty,
  onClose,
  onOrderPlaced,
}: {
  products: AgroStoreProduct[];
  cart: Record<string, number>;
  farmerName: string;
  farmerEmail: string;
  farmerPhone: string;
  defaultCounty: string;
  defaultAddress: string;
  onChangeQty: (productId: string, qty: number, maxStock: number) => void;
  onClose: () => void;
  onOrderPlaced: (order: OnlineAgroOrder) => Promise<void>;
}) {
  const [fulfilment, setFulfilment] = useState<'delivery' | 'pickup'>('delivery');
  const [paymentMethod, setPaymentMethod] = useState<'M-Pesa' | 'Credit' | 'Bank/Card'>('M-Pesa');
  const [phone, setPhone] = useState(farmerPhone);
  const [county, setCounty] = useState(defaultCounty);
  const [deliveryAddress, setDeliveryAddress] = useState(defaultAddress);
  const [consultationNote, setConsultationNote] = useState('');
  const [mpesaCode, setMpesaCode] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // Negotiated unit price offers per productId
  const [offeredPrices, setOfferedPrices] = useState<Record<string, string>>({});

  const items: OnlineOrderItem[] = Object.entries(cart)
    .map(([productId, qty]) => {
      const p = products.find((prod) => prod.id === productId);
      if (!p || qty <= 0 || p.stock <= 0) return null;
      const safeQty = Math.min(qty, p.stock);
      const minFloor = p.minNegotiablePrice
        ? Math.max(p.buyPrice, p.minNegotiablePrice)
        : Math.max(p.buyPrice, Math.round(p.sellPrice * 0.85));
      const rawOffer = Number(offeredPrices[p.id]);
      const validNegotiatedUnit =
        p.negotiable && Number.isFinite(rawOffer) && rawOffer >= minFloor && rawOffer < p.sellPrice
          ? Math.round(rawOffer)
          : null;

      const qualifiesBulk =
        !validNegotiatedUnit &&
        (p.bulkMinQty ?? 0) > 0 &&
        (p.bulkDiscountPct ?? 0) > 0 &&
        safeQty >= (p.bulkMinQty ?? 0);
      const discountPct = qualifiesBulk ? (p.bulkDiscountPct ?? 0) : 0;
      const effectiveUnit = validNegotiatedUnit ?? Math.round(p.sellPrice * (1 - discountPct / 100));

      return {
        productId: p.id,
        productName: p.name,
        category: p.category,
        emoji: p.emoji || '🧪',
        imageUrl: p.imageUrl,
        packSize: p.packSize,
        qty: safeQty,
        unitPrice: p.sellPrice,
        offeredUnitPrice: validNegotiatedUnit ?? undefined,
        negotiable: Boolean(p.negotiable),
        buyPrice: p.buyPrice,
        discountPct,
        lineTotal: effectiveUnit * safeQty,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const rawSubtotal = items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
  const discountedSubtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const discountTotal = rawSubtotal - discountedSubtotal;
  const deliveryFee =
    fulfilment === 'delivery' && items.length > 0
      ? Math.max(
          ...items.map((it) => {
            const prod = products.find((p) => p.id === it.productId);
            return prod?.deliveryFeeKsh ?? 250;
          }),
        )
      : 0;
  const grandTotal = discountedSubtotal + deliveryFee;

  const firstShop = products.find((p) => cart[p.id] > 0) ?? products[0];

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (items.length === 0 || submitting) return;
    const sellers = new Set(
      items
        .map(item => products.find(product => product.id === item.productId)?.shopOwnerId)
        .filter((sellerId): sellerId is string => Boolean(sellerId)),
    );
    if (sellers.size !== 1 || items.some(item => !products.find(product => product.id === item.productId)?.shopOwnerId)) {
      setCheckoutError('Choose products from one shop at a time. Refresh the marketplace if the shop details are missing.');
      return;
    }
    const now = new Date();
    const orderId = `ORD-${now.getFullYear()}-${crypto.randomUUID()}`;

    const selectedShop = products.find(product => cart[product.id] > 0);
    const sellerId = [...sellers][0];
    if (
      !selectedShop?.shopName?.trim() ||
      !selectedShop.shopPermit?.trim() ||
      !selectedShop.shopPhone?.trim()
    ) {
      setCheckoutError('Shop details are incomplete. Refresh the marketplace or contact the shop owner.');
      return;
    }

    const order: OnlineAgroOrder = {
      id: orderId,
      sellerId,
      createdAt: now.toISOString(),
      dateIso: now.toISOString().split('T')[0],
      farmerName,
      farmerEmail,
      farmerPhone: phone.trim(),
      farmerCounty: county,
      deliveryAddress: fulfilment === 'delivery' ? deliveryAddress.trim() || county : 'Shop Pickup',
      fulfilment,
      paymentMethod,
      mpesaCode: paymentMethod === 'M-Pesa' ? mpesaCode.trim().toUpperCase() : undefined,
      consultationNote: consultationNote.trim() || undefined,
      items,
      subtotal: rawSubtotal,
      discountTotal,
      deliveryFee,
      total: grandTotal,
      status: 'Pending',
      shopName: selectedShop.shopName,
      shopPermit: selectedShop.shopPermit,
      shopPhone: selectedShop.shopPhone,
    };

    setCheckoutError('');
    setSubmitting(true);
    try {
      await onOrderPlaced(order);
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : 'We could not place the order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] grid place-items-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Online Agro-Vet Checkout"
        className="my-auto max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#34D399]/40 bg-[#111D18] p-4 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-[#24372D] pb-4">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#34D399]">
              MARKETPLACE ORDER · PAYMENT NOT PROCESSED · TAX INVOICE PENDING
            </p>
            <h2 className="mt-1 break-words text-lg font-black text-[#F0F5F2] sm:text-xl">
              🛒 Complete Your Online Agro-Vet Order
            </h2>
            <p className="mt-0.5 break-words text-xs text-[#9AA9A0]">
              {firstShop?.shopName || 'Agro-Vet Shop'} · Permit {firstShop?.shopPermit || 'Not provided'} · Stock reserved on confirmation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="flex size-9 shrink-0 items-center justify-center rounded-md border border-[#2A4033] text-[#9AA9A0] hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-base font-bold text-[#F0F5F2]">Your Agro-Vet cart is empty</p>
            <p className="mt-1 text-xs text-[#829189]">
              Browse the Marketplace &amp; click &ldquo;+ Add to Cart&rdquo; or &ldquo;⚡ Buy Online&rdquo; on any Agro-Vet product.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-lg bg-[#34D399] px-4 py-2 text-xs font-extrabold text-[#07150F]"
            >
              Back to Marketplace
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {checkoutError && (
              <p role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                {checkoutError}
              </p>
            )}
            {/* Cart Items List */}
            <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border border-[#24372D] bg-[#0B1511] p-3">
              {items.map((item) => {
                const prod = products.find((p) => p.id === item.productId);
                const maxStock = prod?.stock ?? item.qty;
                const minFloor = prod?.minNegotiablePrice
                  ? Math.max(prod.buyPrice, prod.minNegotiablePrice)
                  : prod
                    ? Math.max(prod.buyPrice, Math.round(prod.sellPrice * 0.85))
                    : item.unitPrice;
                const offerInput = offeredPrices[item.productId] ?? '';
                const rawOfferNum = Number(offerInput);
                const offerTooLow =
                  offerInput.trim() !== '' && Number.isFinite(rawOfferNum) && rawOfferNum < minFloor;

                return (
                  <div
                    key={item.productId}
                    className="space-y-2 rounded-md border border-[#1F3429] bg-[#111D18] px-3 py-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl">{item.emoji}</span>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-xs font-bold text-[#F0F5F2]">
                              {item.productName}{' '}
                              {item.packSize && <span className="text-[10px] text-[#829189]">({item.packSize})</span>}
                            </p>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                                item.negotiable
                                  ? 'bg-[#FBBF24]/15 text-[#FCD34D]'
                                  : 'bg-[#1F3429] text-[#829189]'
                              }`}
                            >
                              {item.negotiable ? '🤝 Negotiable' : '🔒 Fixed'}
                            </span>
                          </div>
                          <p className="text-[10px] text-[#829189]">
                            Listed: {formatKsh(item.unitPrice)} each
                            {item.offeredUnitPrice && (
                              <span className="ml-1.5 rounded bg-[#34D399]/20 px-1.5 py-0.5 font-bold text-[#6EE7B7]">
                                ✓ Agreed Offer: {formatKsh(item.offeredUnitPrice)}/unit
                              </span>
                            )}
                            {item.discountPct > 0 && (
                              <span className="ml-1.5 rounded bg-[#F59E0B]/20 px-1.5 py-0.5 font-bold text-[#FCD34D]">
                                −{item.discountPct}% Bulk Discount
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5 rounded border border-[#2A4033] bg-[#0B1511] px-1.5 py-0.5">
                          <button
                            type="button"
                            onClick={() => onChangeQty(item.productId, item.qty - 1, maxStock)}
                            className="px-1.5 text-xs font-black text-[#6EE7B7]"
                          >
                            −
                          </button>
                          <span className="font-mono text-xs font-bold text-white">{item.qty}</span>
                          <button
                            type="button"
                            disabled={item.qty >= maxStock}
                            onClick={() => onChangeQty(item.productId, item.qty + 1, maxStock)}
                            className="px-1.5 text-xs font-black text-[#6EE7B7] disabled:opacity-40"
                          >
                            +
                          </button>
                        </div>
                        <span className="min-w-[82px] text-right font-mono text-xs font-black text-[#6EE7B7]">
                          {formatKsh(item.lineTotal)}
                        </span>
                      </div>
                    </div>

                    {item.negotiable && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#FBBF24]/25 bg-[#0B1511] px-2.5 py-1.5 text-[11px]">
                        <span className="text-[#FCD34D]">
                          🤝 Negotiate unit price (Shop min: <strong>{formatKsh(minFloor)}</strong>):
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={minFloor}
                            max={item.unitPrice}
                            step="1"
                            value={offerInput}
                            onChange={(e) =>
                              setOfferedPrices((prev) => ({
                                ...prev,
                                [item.productId]: e.target.value,
                              }))
                            }
                            placeholder={`Offer (${minFloor}–${item.unitPrice})`}
                            className="h-7 w-36 rounded border border-[#2A4033] bg-[#111D18] px-2 font-mono text-xs text-white outline-none focus:border-[#FBBF24]"
                          />
                          {offerTooLow && (
                            <span className="text-[10px] font-bold text-[#FDA4AF]">
                              Min {formatKsh(minFloor)}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Fulfilment Mode */}
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setFulfilment('delivery')}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  fulfilment === 'delivery'
                    ? 'border-[#34D399] bg-[#34D399]/12 text-[#F0F5F2]'
                    : 'border-[#24372D] bg-[#0B1511] text-[#9AA9A0]'
                }`}
              >
                <p className="text-xs font-extrabold">🚚 Express Farm Gate Delivery</p>
                <p className="mt-0.5 text-[11px] text-[#829189]">
                  Boda / Pickup dispatch direct to your ranch ({formatKsh(deliveryFee)})
                </p>
              </button>
              <button
                type="button"
                onClick={() => setFulfilment('pickup')}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  fulfilment === 'pickup'
                    ? 'border-[#34D399] bg-[#34D399]/12 text-[#F0F5F2]'
                    : 'border-[#24372D] bg-[#0B1511] text-[#9AA9A0]'
                }`}
              >
                <p className="text-xs font-extrabold">🏪 Click &amp; Collect at Agro-Vet</p>
                <p className="mt-0.5 text-[11px] text-[#829189]">
                  Reserved on confirmation · Free pickup at {firstShop?.shopLocation || 'Shop location not provided'}
                </p>
              </button>
            </div>

            {/* Delivery & Contact Fields */}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Farmer Phone (shop / delivery contact)
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-white outline-none focus:border-[#34D399]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                County
                <select
                  value={county}
                  onChange={(e) => setCounty(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-white outline-none focus:border-[#34D399]"
                >
                  {KENYA_COUNTIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>

            {fulfilment === 'delivery' && (
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Farm Gate / Drop-Off Directions
                <input
                  type="text"
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="e.g. Olerai Ranch Gate B, 2km off Sotik Highway"
                  className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm text-white outline-none focus:border-[#34D399]"
                />
              </label>
            )}

            {/* Payment Method */}
            <div>
              <span className="text-xs font-semibold text-[#C4D0C9]">Payment Method</span>
              <div className="mt-1.5 grid gap-2.5 sm:grid-cols-3">
                {([
                  { id: 'M-Pesa', label: '📱 M-Pesa (manual)', sub: 'Payment is not processed here' },
                  { id: 'Credit', label: '🤝 Shop credit', sub: 'Recorded as a shop debt' },
                  { id: 'Bank/Card', label: '💳 Bank / card (manual)', sub: 'Payment is not processed here' },
                ] as const).map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      paymentMethod === pm.id
                        ? 'border-[#34D399] bg-[#34D399]/15 text-white'
                        : 'border-[#24372D] bg-[#0B1511] text-[#9AA9A0]'
                    }`}
                  >
                    <p className="text-xs font-bold">{pm.label}</p>
                    <p className="text-[10px] text-[#829189]">{pm.sub}</p>
                  </button>
                ))}
              </div>
            </div>

            {paymentMethod === 'M-Pesa' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FCD34D]/30 bg-[#0B1511] p-3">
                <div>
                  <p className="text-xs font-bold text-[#FCD34D]">M-Pesa is not connected; no payment request will be sent.</p>
                  <p className="text-[10px] text-[#829189]">You can enter a payment reference after arranging payment directly with the shop.</p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={mpesaCode}
                    onChange={(e) => setMpesaCode(e.target.value)}
                    aria-label="M-Pesa reference code"
                    placeholder="Optional reference"
                    className="h-8 w-32 rounded border border-[#2A4033] bg-[#111D18] px-2 font-mono text-xs font-bold text-[#6EE7B7]"
                  />
                </div>
              </div>
            )}

            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Optional Vet / Pharmacist Consultation Note
              <input
                type="text"
                value={consultationNote}
                onChange={(e) => setConsultationNote(e.target.value)}
                placeholder="e.g. For 3 lactating Friesians (450kg) — please include withdrawal instructions"
                className="mt-1.5 h-9 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-white outline-none focus:border-[#34D399]"
              />
            </label>

            {/* Financial Breakdown */}
            <div className="space-y-1.5 rounded-lg border border-[#24372D] bg-[#0B1511] p-3.5 text-xs">
              <div className="flex items-start justify-between gap-3 text-[#9AA9A0]">
                <span>Items Subtotal ({items.reduce((s, i) => s + i.qty, 0)} units)</span>
                <span className="shrink-0 font-mono">{formatKsh(rawSubtotal)}</span>
              </div>
              {discountTotal > 0 && (
                <div className="flex items-start justify-between gap-3 text-[#FCD34D]">
                  <span>Bulk Tier Savings</span>
                  <span className="shrink-0 font-mono">−{formatKsh(discountTotal)}</span>
                </div>
              )}
              <div className="flex items-start justify-between gap-3 text-[#9AA9A0]">
                <span>{fulfilment === 'delivery' ? 'Express Farm Delivery' : 'Shop Pickup'}</span>
                <span className="shrink-0 font-mono">{deliveryFee > 0 ? formatKsh(deliveryFee) : 'FREE'}</span>
              </div>
              <div className="flex items-start justify-between gap-3 border-t border-[#24372D] pt-2 text-sm font-black text-[#F0F5F2]">
                <span>Order total (payment not processed)</span>
                <span className="shrink-0 font-mono text-[#6EE7B7]">{formatKsh(grandTotal)}</span>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-10 rounded-lg border border-[#2A4033] px-4 text-xs font-semibold text-[#C4D0C9]"
              >
                Continue Shopping
              </button>
              <button
                type="submit"
                disabled={submitting || items.length === 0}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#34D399] px-5 text-xs font-black text-[#07150F] shadow-lg transition-transform hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ShieldCheck className="size-4 shrink-0" /> {submitting ? 'Submitting…' : `Confirm Order · ${formatKsh(grandTotal)}`}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}

function OnlineOrderReceiptModal({
  order,
  onClose,
  onLogMedicine,
}: {
  order: OnlineAgroOrder;
  onClose: () => void;
  onLogMedicine: () => void;
}) {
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
        aria-label="Agro-Vet Order Receipt"
        className="my-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#34D399]/50 bg-[#111D18] p-4 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#24372D] pb-4">
          <div className="min-w-0">
            <span className="inline-block rounded-full border border-[#FCD34D]/40 bg-[#FCD34D]/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[#FCD34D]">
            ORDER RECEIPT · TAX INVOICE PENDING
            </span>
            <h2 className="mt-1.5 break-words text-lg font-black text-[#F0F5F2]">{order.shopName}</h2>
            <p className="break-words text-[11px] text-[#829189]">
              Permit: {order.shopPermit} · Tel: {order.shopPhone} · Tax invoice: <strong className="font-mono text-[#FCD34D]">{order.etimsRef || 'Pending KRA setup'}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-8 shrink-0 items-center justify-center rounded-md border border-[#2A4033] text-[#9AA9A0] hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="my-4 space-y-2 rounded-lg border border-[#24372D] bg-[#0B1511] p-3.5 text-xs">
          <div className="flex items-start justify-between gap-3">
            <span className="shrink-0 text-[#829189]">Order ID:</span>
            <span className="min-w-0 break-all text-right font-mono font-bold text-[#6EE7B7]">{order.id}</span>
          </div>
          <div className="flex items-start justify-between gap-3">
            <span className="shrink-0 text-[#829189]">Buyer / Ranch:</span>
            <span className="min-w-0 break-words text-right font-bold text-white">{order.farmerName} ({order.farmerPhone})</span>
          </div>
          <div className="flex items-start justify-between gap-3">
            <span className="shrink-0 text-[#829189]">Fulfilment:</span>
            <span className="min-w-0 break-words text-right font-semibold text-[#E7EFEA]">
              {order.fulfilment === 'delivery' ? `🚚 Delivery to ${order.deliveryAddress}` : '🏪 Shop Pickup'} ({order.status})
            </span>
          </div>
          <div className="flex items-start justify-between gap-3">
            <span className="shrink-0 text-[#829189]">Payment:</span>
            <span className="min-w-0 break-words text-right font-semibold text-[#6EE7B7]">
              {order.paymentMethod} {order.mpesaCode ? `(${order.mpesaCode})` : ''}
            </span>
          </div>
        </div>

        <div className="divide-y divide-[#24372D] rounded-lg border border-[#24372D] bg-[#0B1511] px-3.5">
          {order.items.map((item) => (
            <div key={item.productId} className="flex items-start justify-between gap-3 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="break-words font-bold text-[#F0F5F2]">
                  {item.emoji} {item.qty}× {item.productName}
                </p>
                <p className="text-[10px] text-[#829189]">
                  @ {formatKsh(item.unitPrice)} {item.discountPct > 0 ? `(−${item.discountPct}% bulk)` : ''}
                </p>
              </div>
              <span className="shrink-0 font-mono font-bold text-[#E7EFEA]">{formatKsh(item.lineTotal)}</span>
            </div>
          ))}
        </div>

        <div className="mt-3 space-y-1 text-xs">
          {order.discountTotal > 0 && (
            <div className="flex items-start justify-between gap-3 text-[#FCD34D]">
              <span>Bulk Discount Saved</span>
              <span className="shrink-0 font-mono">−{formatKsh(order.discountTotal)}</span>
            </div>
          )}
          <div className="flex items-start justify-between gap-3 text-[#9AA9A0]">
            <span>Delivery Fee</span>
            <span className="shrink-0 font-mono">{order.deliveryFee > 0 ? formatKsh(order.deliveryFee) : 'FREE'}</span>
          </div>
          <div className="flex items-start justify-between gap-3 border-t border-[#24372D] pt-2 text-sm font-black text-white">
            <span>Order total (payment not processed)</span>
            <span className="shrink-0 font-mono text-[#6EE7B7]">{formatKsh(order.total)}</span>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-[#24372D] pt-4">
          <button
            type="button"
            onClick={onLogMedicine}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#FB7185]/40 bg-[#FB7185]/15 px-3 py-1.5 text-xs font-bold text-[#FDA4AF]"
          >
            💉 Log Purchased Medicine to Herd
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-9 rounded-lg border border-[#2A4033] px-3 py-1.5 text-xs font-semibold text-[#C4D0C9] hover:text-white"
            >
              🖨️ Print Order Receipt
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-9 rounded-lg bg-[#34D399] px-4 py-1.5 text-xs font-black text-[#07150F]"
            >
              Done
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}


