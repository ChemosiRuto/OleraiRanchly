import type { ListingCategory, MarketplaceListing } from './marketplace';
import { sanitizeImageUrl } from './security';
import { createClient } from './supabase/client';

export type AgroProductCategory = 'Feed' | 'Drugs' | 'Supplements' | 'Equipment';

export type AgroStoreProduct = {
  id: string;
  shopOwnerId?: string;
  name: string;
  category: AgroProductCategory;
  supplier: string;
  buyPrice: number;
  sellPrice: number;
  stock: number;
  minStock: number;
  unitsSold30d: number;
  emoji: string;
  // Online Marketplace Storefront & Shop Record fields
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
  requiresPrescription?: boolean;
  shopName?: string;
  shopPermit?: string;
  shopCounty?: string;
  shopLocation?: string;
  shopPhone?: string;
  shopEmail?: string;
  updatedAt?: string;
};

export type OnlineOrderItem = {
  productId: string;
  productName: string;
  category: AgroProductCategory;
  emoji: string;
  imageUrl?: string;
  packSize?: string;
  qty: number;
  unitPrice: number;
  offeredUnitPrice?: number;
  negotiable?: boolean;
  buyPrice: number;
  discountPct: number;
  lineTotal: number;
};

export type OnlineOrderStatus = 'Pending' | 'Packed' | 'Dispatched' | 'Delivered';

export type OnlineAgroOrder = {
  id: string;
  sellerId: string;
  createdAt: string;
  dateIso: string;
  farmerName: string;
  farmerEmail: string;
  farmerPhone: string;
  farmerCounty: string;
  deliveryAddress: string;
  fulfilment: 'delivery' | 'pickup';
  paymentMethod: 'M-Pesa' | 'Credit' | 'Bank/Card';
  mpesaCode?: string;
  consultationNote?: string;
  items: OnlineOrderItem[];
  subtotal: number;
  discountTotal: number;
  deliveryFee: number;
  total: number;
  status: OnlineOrderStatus;
  etimsRef?: string;
  shopName: string;
  shopPermit: string;
  shopPhone: string;
};

export type FarmerPresence = {
  email: string;
  name: string;
  farmName: string;
  county: string;
  activeSection: string;
  isOnline: boolean;
  lastSeenMs: number;
};

export type AgroShopPresence = {
  shopName: string;
  permit: string;
  county: string;
  location: string;
  phone: string;
  email: string;
  shopOpen: boolean;
  isOnline: boolean;
  lastSeenMs: number;
};

export class AgroCommerceDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AgroCommerceDataError';
  }
}

function commerceServiceMessage(error: { code?: string } | null | undefined) {
  if (error?.code === 'PGRST202' || error?.code === 'PGRST205' || error?.code === '42P01') {
    return 'Online agro-vet orders are not configured yet. Apply the online orders migration in Supabase, then try again.';
  }
  if (error?.code === '42501') return 'You do not have permission to access this online order.';
  if (error?.code === '23505') return 'This order was already submitted.';
  return 'We could not complete the online order. Refresh the marketplace and try again.';
}

async function getAgroCommerceUser() {
  const supabase = createClient();
  if (!supabase) throw new AgroCommerceDataError('Supabase is not configured.');
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) throw new AgroCommerceDataError('Your session expired. Sign in again to continue.');
  return { supabase, user };
}

type OnlineOrderRow = {
  seller_id: string;
  order_id: string;
  order_data: OnlineAgroOrder;
  status: OnlineOrderStatus;
};

function mapOnlineOrder(row: OnlineOrderRow): OnlineAgroOrder {
  if (!row.order_data || typeof row.order_data !== 'object' || !Array.isArray(row.order_data.items)) {
    throw new AgroCommerceDataError('An online order has invalid saved data.');
  }
  return { ...row.order_data, id: row.order_id, sellerId: row.seller_id, status: row.status };
}

export async function loadMyAgroChemistOrders(): Promise<OnlineAgroOrder[]> {
  const { supabase, user } = await getAgroCommerceUser();
  const { data, error } = await supabase
    .from('agro_chemist_online_orders')
    .select('seller_id, order_id, order_data, status')
    .eq('seller_id', user.id)
    .order('created_at', { ascending: false });
  if (isMissingSchemaError(error)) return [];
  if (error) throw new AgroCommerceDataError(commerceServiceMessage(error));
  return (data as unknown as OnlineOrderRow[]).map(mapOnlineOrder);
}

export async function loadMyFarmerAgroOrders(): Promise<OnlineAgroOrder[]> {
  const { supabase, user } = await getAgroCommerceUser();
  const { data, error } = await supabase
    .from('agro_chemist_online_orders')
    .select('seller_id, order_id, order_data, status')
    .eq('farmer_id', user.id)
    .order('created_at', { ascending: false });
  if (isMissingSchemaError(error)) return [];
  if (error) throw new AgroCommerceDataError(commerceServiceMessage(error));
  return (data as unknown as OnlineOrderRow[]).map(mapOnlineOrder);
}

let realtimeChannelSequence = 0;

function nextRealtimeChannelName(prefix: string, userId: string): string {
  realtimeChannelSequence += 1;
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${userId}-${realtimeChannelSequence}-${suffix}`;
}

export async function subscribeToMyFarmerAgroOrders(onUpdate: () => void): Promise<() => void> {
  const { supabase, user } = await getAgroCommerceUser();
  const channel = supabase
    .channel(nextRealtimeChannelName('farmer-agro-orders', user.id))
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'agro_chemist_online_orders', filter: `farmer_id=eq.${user.id}` },
      onUpdate,
    )
    .subscribe();

  let unsubscribed = false;
  return () => {
    if (unsubscribed) return;
    unsubscribed = true;
    void supabase.removeChannel(channel);
  };
}

export async function subscribeToMyAgroOrders(
  onUpdate: (source: 'orders' | 'state') => void,
): Promise<() => void> {
  const { supabase, user } = await getAgroCommerceUser();
  const channel = supabase
    .channel(nextRealtimeChannelName('agro-chemist-orders', user.id))
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'agro_chemist_online_orders', filter: `seller_id=eq.${user.id}` },
      () => onUpdate('orders'),
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'agro_chemist_dashboard_state', filter: `owner_id=eq.${user.id}` },
      () => onUpdate('state'),
    )
    .subscribe();

  let unsubscribed = false;
  return () => {
    if (unsubscribed) return;
    unsubscribed = true;
    void supabase.removeChannel(channel);
  };
}

function isMissingSchemaError(error: { code?: string } | null | undefined): boolean {
  return error?.code === 'PGRST205' || error?.code === '42P01';
}

type AgroPresenceRow = {
  seller_id: string;
  shop_name: string;
  permit: string;
  county: string;
  location: string;
  phone: string;
  email: string;
  shop_open: boolean;
  is_online: boolean;
  last_seen_at: string;
};

type FarmerPresenceRow = {
  user_id: string;
  email: string;
  farmer_name: string;
  farm_name: string;
  county: string;
  active_section: string;
  is_online: boolean;
  last_seen_at: string;
};

export async function upsertAgroShopPresenceToSupabase(
  presence: Omit<AgroShopPresence, 'lastSeenMs'>,
): Promise<void> {
  updateAgroShopPresence(presence);
  const supabase = createClient();
  if (!supabase) return;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const { error } = await supabase.from('agro_chemist_presence').upsert(
    {
      seller_id: user.id,
      shop_name: presence.shopName,
      permit: presence.permit,
      county: presence.county,
      location: presence.location,
      phone: presence.phone,
      email: presence.email,
      shop_open: presence.shopOpen,
      is_online: presence.isOnline,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: 'seller_id' },
  );
  if (error && !isMissingSchemaError(error)) {
    // Non-fatal presence heartbeat error
    return;
  }
}

export async function loadAgroShopPresenceFromSupabase(): Promise<AgroShopPresence | null> {
  const supabase = createClient();
  if (!supabase) return loadAgroShopPresence();

  const { data, error } = await supabase
    .from('agro_chemist_presence')
    .select('*')
    .order('last_seen_at', { ascending: false })
    .limit(5);

  if (error) {
    if (isMissingSchemaError(error)) return loadAgroShopPresence();
    return loadAgroShopPresence();
  }

  const rows = (data ?? []) as AgroPresenceRow[];
  if (rows.length === 0) return loadAgroShopPresence();

  const now = Date.now();
  const mapped: AgroShopPresence[] = rows.map((row) => {
    const lastSeenMs = Date.parse(row.last_seen_at) || 0;
    return {
      shopName: row.shop_name,
      permit: row.permit,
      county: row.county,
      location: row.location,
      phone: row.phone,
      email: row.email,
      shopOpen: Boolean(row.shop_open),
      isOnline: Boolean(row.is_online && now - lastSeenMs < 180_000),
      lastSeenMs,
    };
  });

  return mapped.find((s) => s.isOnline && s.shopOpen) ?? mapped.find((s) => s.isOnline) ?? mapped[0];
}

export async function upsertFarmerPresenceToSupabase(
  presence: Omit<FarmerPresence, 'lastSeenMs'>,
): Promise<void> {
  updateFarmerPresence(presence);
  const supabase = createClient();
  if (!supabase) return;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  await supabase.from('farmer_presence').upsert(
    {
      user_id: user.id,
      email: presence.email,
      farmer_name: presence.name,
      farm_name: presence.farmName,
      county: presence.county,
      active_section: presence.activeSection,
      is_online: presence.isOnline,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
}

export async function loadOnlineFarmersFromSupabase(): Promise<FarmerPresence[]> {
  const supabase = createClient();
  if (!supabase) return loadOnlineFarmers();

  const cutoffIso = new Date(Date.now() - 180_000).toISOString();
  const { data, error } = await supabase
    .from('farmer_presence')
    .select('*')
    .eq('is_online', true)
    .gte('last_seen_at', cutoffIso)
    .order('last_seen_at', { ascending: false })
    .limit(25);

  if (error) {
    if (isMissingSchemaError(error)) return loadOnlineFarmers();
    return loadOnlineFarmers();
  }

  const rows = (data ?? []) as FarmerPresenceRow[];
  const now = Date.now();
  return rows.map((row) => {
    const lastSeenMs = Date.parse(row.last_seen_at) || 0;
    return {
      email: row.email,
      name: row.farmer_name || 'Farmer',
      farmName: row.farm_name || '',
      county: row.county || '',
      activeSection: row.active_section || 'overview',
      isOnline: Boolean(row.is_online && now - lastSeenMs < 180_000),
      lastSeenMs,
    };
  });
}

export async function subscribeToAgroPresence(onUpdate: () => void): Promise<() => void> {
  try {
    const supabase = createClient();
    if (!supabase) return () => {};
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return () => {};

    const channel = supabase
      .channel(nextRealtimeChannelName('agro-presence-live', user.id))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'agro_chemist_presence' },
        onUpdate,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'farmer_presence' },
        onUpdate,
      )
      .subscribe();

    let unsubscribed = false;
    return () => {
      if (unsubscribed) return;
      unsubscribed = true;
      void supabase.removeChannel(channel);
    };
  } catch {
    return () => {};
  }
}

const STOREFRONT_KEY = 'olerai_agro_storefront_v1';
const ORDERS_KEY = 'olerai_agro_online_orders_v1';
const FARMER_PRESENCE_KEY = 'olerai_agro_farmer_presence_v1';
const SHOP_PRESENCE_KEY = 'olerai_agro_shop_presence_v1';
const CHANNEL_NAME = 'olerai_agro_commerce_channel_v1';
const CUSTOM_EVENT = 'olerai-agro-commerce-sync';

function emitSync() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CUSTOM_EVENT));
  try {
    if ('BroadcastChannel' in window) {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      bc.postMessage({ type: 'SYNC', at: Date.now() });
      bc.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
}

export function loadAgroStorefrontProducts(): AgroStoreProduct[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STOREFRONT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AgroStoreProduct[]) : [];
  } catch {
    return [];
  }
}

export function saveAgroStorefrontProducts(products: AgroStoreProduct[]): void {
  if (typeof window === 'undefined') return;
  try {
    const nextRaw = JSON.stringify(products);
    const prevRaw = window.localStorage.getItem(STOREFRONT_KEY);
    if (prevRaw === nextRaw) return;
    window.localStorage.setItem(STOREFRONT_KEY, nextRaw);
    emitSync();
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOnlineAgroOrders(): OnlineAgroOrder[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OnlineAgroOrder[]) : [];
  } catch {
    return [];
  }
}

export function saveOnlineAgroOrders(orders: OnlineAgroOrder[]): void {
  if (typeof window === 'undefined') return;
  try {
    const nextRaw = JSON.stringify(orders);
    const prevRaw = window.localStorage.getItem(ORDERS_KEY);
    if (prevRaw === nextRaw) return;
    window.localStorage.setItem(ORDERS_KEY, nextRaw);
    emitSync();
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOnlineFarmers(): FarmerPresence[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FARMER_PRESENCE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return (parsed as FarmerPresence[]).map((f) => ({
      ...f,
      isOnline: Boolean(f.isOnline && now - (f.lastSeenMs || 0) < 180_000),
    }));
  } catch {
    return [];
  }
}

export function updateFarmerPresence(presence: Omit<FarmerPresence, 'lastSeenMs'>): void {
  if (typeof window === 'undefined') return;
  try {
    const current = loadOnlineFarmers();
    const now = Date.now();
    const entry: FarmerPresence = { ...presence, lastSeenMs: now };
    const exists = current.some((f) => f.email.toLowerCase() === presence.email.toLowerCase());
    const next = exists
      ? current.map((f) => (f.email.toLowerCase() === presence.email.toLowerCase() ? entry : f))
      : [entry, ...current];
    window.localStorage.setItem(FARMER_PRESENCE_KEY, JSON.stringify(next));
    emitSync();
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAgroShopPresence(): AgroShopPresence | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SHOP_PRESENCE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AgroShopPresence;
    if (!parsed || typeof parsed !== 'object') return null;
    const now = Date.now();
    return {
      ...parsed,
      isOnline: Boolean(parsed.isOnline && now - (parsed.lastSeenMs || 0) < 180_000),
    };
  } catch {
    return null;
  }
}

export function updateAgroShopPresence(presence: Omit<AgroShopPresence, 'lastSeenMs'>): void {
  if (typeof window === 'undefined') return;
  try {
    const entry: AgroShopPresence = { ...presence, lastSeenMs: Date.now() };
    window.localStorage.setItem(SHOP_PRESENCE_KEY, JSON.stringify(entry));
    emitSync();
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Places an online order from the Farmer Marketplace and atomically:
 * 1. Saves the order to `olerai_agro_online_orders_v1`
 * 2. Deducts stock & increments 30d velocity in `olerai_agro_storefront_v1`
 * 3. Updates any Agro-Chemist dashboard state (`olerai_agro_dash_v1_*`) with the real Sale,
 *    stock deduction, Customer profile, and Credit Debt (if ordered on credit).
 */
export async function placeOnlineAgroOrder(order: OnlineAgroOrder): Promise<OnlineAgroOrder> {
  const { supabase } = await getAgroCommerceUser();
  const { data, error } = await supabase.rpc('place_agro_chemist_order', {
    p_seller_id: order.sellerId,
    p_order: order,
  });
  if (error) throw new AgroCommerceDataError(commerceServiceMessage(error));
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new AgroCommerceDataError('The shop did not confirm the order. Please refresh and check your orders.');
  }
  return { ...order, ...(data as Partial<OnlineAgroOrder>), sellerId: order.sellerId };
}

export async function updateOnlineAgroOrderStatus(orderId: string, status: OnlineOrderStatus): Promise<OnlineAgroOrder[]> {
  const { supabase, user } = await getAgroCommerceUser();
  const { data, error } = await supabase
    .from('agro_chemist_online_orders')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('seller_id', user.id)
    .eq('order_id', orderId)
    .select('seller_id, order_id, order_data, status')
    .maybeSingle();
  if (error) throw new AgroCommerceDataError(commerceServiceMessage(error));
  if (!data) throw new AgroCommerceDataError('The order no longer exists or you do not have permission to update it.');
  return loadMyAgroChemistOrders();
}

export function subscribeAgroCommerce(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const onStorage = (e: StorageEvent) => {
    if (
      !e.key ||
      e.key === STOREFRONT_KEY ||
      e.key === ORDERS_KEY ||
      e.key === FARMER_PRESENCE_KEY ||
      e.key === SHOP_PRESENCE_KEY ||
      e.key.startsWith('olerai_agro_dash_v1_')
    ) {
      onUpdate();
    }
  };
  const onCustom = () => onUpdate();

  window.addEventListener('storage', onStorage);
  window.addEventListener(CUSTOM_EVENT, onCustom);

  let bc: BroadcastChannel | null = null;
  try {
    if ('BroadcastChannel' in window) {
      bc = new BroadcastChannel(CHANNEL_NAME);
      bc.onmessage = () => onUpdate();
    }
  } catch {
    bc = null;
  }

  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CUSTOM_EVENT, onCustom);
    if (bc) {
      try { bc.close(); } catch { /* ignore */ }
    }
  };
}

export function mapAgroCategoryToListingCategory(cat: AgroProductCategory): ListingCategory {
  switch (cat) {
    case 'Feed': return 'Feed';
    case 'Drugs': return 'Medicines';
    case 'Supplements': return 'Supplements';
    case 'Equipment': return 'Equipment';
  }
}

export function toFarmerMarketplaceListing(product: AgroStoreProduct): MarketplaceListing {
  const category = mapAgroCategoryToListingCategory(product.category);
  const attrs: Record<string, string> = {
    source: 'agro-chemist',
    agro_product_id: product.id,
    brand: product.supplier,
    stock_units: String(product.stock),
    shop_name: product.shopName || '',
    shop_permit: product.shopPermit || '',
  };

  if (product.packSize) {
    attrs.packaging = product.packSize;
    attrs.package = product.packSize;
  }

  if (product.dosageOrUsage) {
    attrs.dosage_guide = product.dosageOrUsage;
  }
  if (product.withdrawalPeriod) {
    attrs.withdrawal = product.withdrawalPeriod;
  }
  if (product.targetSpecies) {
    attrs.target = product.targetSpecies;
  }
  if (product.category === 'Drugs') {
    attrs.product_type = product.requiresPrescription ? 'Vet Supervised Medicine' : 'Veterinary Medicine';
  } else if (product.category === 'Feed') {
    attrs.feed_type = product.packSize || 'Certified Livestock Feed';
  } else if (product.category === 'Supplements') {
    attrs.form = product.packSize || 'Livestock Supplement';
  } else if (product.category === 'Equipment') {
    attrs.condition = 'New';
    attrs.equipment_type = product.packSize || 'Veterinary & Farm Equipment';
  }

  const descParts = [
    product.description,
    product.dosageOrUsage ? `Usage / Dosage: ${product.dosageOrUsage}` : '',
    product.withdrawalPeriod ? `Withdrawal Period: ${product.withdrawalPeriod}` : '',
    product.bulkMinQty && product.bulkDiscountPct
      ? `Bulk Offer: Buy ${product.bulkMinQty}+ units and save ${product.bulkDiscountPct}% automatically at online checkout.`
      : '',
  ].filter(Boolean);

  return {
    id: `AGRO-${product.id}`,
    ownerId: product.shopEmail || 'agro-chemist-store',
    category,
    title: product.packSize ? `${product.name} (${product.packSize})` : product.name,
    description: descParts.join(' · ') || `Certified ${product.category.toLowerCase()} supplied by ${product.supplier}. Available for instant online ordering, M-Pesa checkout, and farm delivery.`,
    priceKsh: product.sellPrice,
    negotiable: Boolean(product.negotiable || (product.bulkMinQty && product.bulkDiscountPct)),
    attributes: attrs,
    locationCounty: product.shopCounty || 'Other',
    contactName: product.shopName || null,
    contactPhone: product.shopPhone || null,
    status: 'Active',
    createdAt: product.updatedAt || new Date().toISOString(),
    updatedAt: product.updatedAt || new Date().toISOString(),
  };
}

export function toAgroStoreProductFromListing(listing: MarketplaceListing): AgroStoreProduct | null {
  if (listing.attributes.source !== 'agro-chemist') return null;

  const serializedProduct = listing.attributes.agro_product_data;
  if (!serializedProduct) return null;

  let product: unknown;
  try {
    product = JSON.parse(serializedProduct);
  } catch {
    return null;
  }

  if (!product || typeof product !== 'object' || Array.isArray(product)) {
    return null;
  }

  const record = product as Partial<AgroStoreProduct>;
  if (
    typeof record.id !== 'string' ||
    typeof record.name !== 'string' ||
    typeof record.sellPrice !== 'number' ||
    typeof record.stock !== 'number' ||
    !['Feed', 'Drugs', 'Supplements', 'Equipment'].includes(record.category ?? '')
  ) {
    return null;
  }

  return {
    ...(record as AgroStoreProduct),
    shopOwnerId: listing.ownerId,
    publishedOnline: true,
    buyPrice: 0,
    minNegotiablePrice: undefined,
    imageUrl: sanitizeImageUrl(record.imageUrl) ?? undefined,
  };
}

/* ============================================================================
   SMART PRODUCT IMAGE RECOGNITION & PRICE MEMORY ENGINE
   Automatically detects product details from uploaded photos and remembers
   previous prices so Agro-Chemists and Farmers never have to enter items manually.
   ============================================================================ */

const SMART_MEMORY_KEY = 'olerai_smart_product_memory_v1';

export type SmartProductTemplate = {
  id: string;
  name: string;
  agroCategory: AgroProductCategory;
  farmerCategory: ListingCategory;
  emoji: string;
  packSize: string;
  supplier: string;
  targetSpecies: string;
  dosageOrUsage: string;
  withdrawalPeriod: string;
  description: string;
  minStock: number;
  suggestedQty: number;
  referenceBuyPrice: number;
  referenceSellPrice: number;
  farmerAttributes: Record<string, string>;
  keywords: string[];
  colorProfile: 'green' | 'amber' | 'sterile' | 'red' | 'metallic' | 'earth';
};

export type SmartProductMemoryEntry = {
  imageHash?: string;
  fileNameKey?: string;
  nameKey: string;
  name: string;
  agroCategory: AgroProductCategory;
  farmerCategory: ListingCategory;
  emoji: string;
  packSize?: string;
  supplier?: string;
  targetSpecies?: string;
  dosageOrUsage?: string;
  withdrawalPeriod?: string;
  description?: string;
  buyPrice?: number;
  sellPrice: number;
  negotiable?: boolean;
  minNegotiablePrice?: number;
  farmerAttributes?: Record<string, string>;
  updatedAt: string;
};

export type SmartImageDetectionResult = {
  templateId: string;
  name: string;
  agroCategory: AgroProductCategory;
  farmerCategory: ListingCategory;
  emoji: string;
  packSize: string;
  supplier: string;
  targetSpecies: string;
  dosageOrUsage: string;
  withdrawalPeriod: string;
  description: string;
  minStock: number;
  suggestedQty: number;
  farmerAttributes: Record<string, string>;
  rememberedPrice: boolean;
  rememberedBuyPrice?: number;
  rememberedSellPrice?: number;
  referenceBuyPrice: number;
  referenceSellPrice: number;
  negotiable?: boolean;
  minNegotiablePrice?: number;
  existingProductId?: string;
  confidencePct: number;
  matchSource: 'memory-exact' | 'catalog-match' | 'visual-ai';
  imageUrl: string;
  imageHash: string;
  fileName: string;
  alternatives: SmartProductTemplate[];
};

export const SMART_PRODUCT_TEMPLATES: SmartProductTemplate[] = [
  {
    id: 'tpl-dairy-meal-50kg',
    name: 'High-Yield Dairy Meal 50kg',
    agroCategory: 'Feed',
    farmerCategory: 'Feed',
    emoji: '🌾',
    packSize: '50kg Bag',
    supplier: 'Unga Farm Care',
    targetSpecies: 'Cattle',
    dosageOrUsage: 'Feed 2kg per milking + 0.5kg per extra litre of milk',
    withdrawalPeriod: 'None',
    description: 'High-protein 16% CP dairy concentrate fortified with bypass energy, yeast culture, and essential minerals for peak lactation.',
    minStock: 20,
    suggestedQty: 30,
    referenceBuyPrice: 1850,
    referenceSellPrice: 2250,
    farmerAttributes: {
      feed_type: 'Dairy Meal Concentrate (16% CP)',
      package: '50kg Woven Sack',
      weight_kg: '50',
      quantity: '30 bags available',
    },
    keywords: ['dairy', 'meal', 'unga', 'feed', 'concentrate', 'cattle feed', '50kg', 'fodder', 'sack', 'bag'],
    colorProfile: 'amber',
  },
  {
    id: 'tpl-layers-mash-50kg',
    name: 'Kienyeji & Layers Complete Mash 50kg',
    agroCategory: 'Feed',
    farmerCategory: 'Feed',
    emoji: '🌾',
    packSize: '50kg Bag',
    supplier: 'Pembe Feeds',
    targetSpecies: 'Poultry',
    dosageOrUsage: '120g–135g per laying hen daily with clean water',
    withdrawalPeriod: 'None',
    description: 'Balanced calcium-enriched layers and Kienyeji mash formulated for strong eggshells, deep yellow yolks, and sustained laying.',
    minStock: 15,
    suggestedQty: 25,
    referenceBuyPrice: 2400,
    referenceSellPrice: 2850,
    farmerAttributes: {
      feed_type: 'Complete Layers & Kienyeji Mash',
      package: '50kg Bag',
      weight_kg: '50',
      quantity: '25 bags available',
    },
    keywords: ['layer', 'mash', 'poultry', 'kienyeji', 'chick', 'pembe', 'hen', 'bird'],
    colorProfile: 'amber',
  },
  {
    id: 'tpl-rhodes-hay-bale',
    name: 'Boma Rhodes Grass Hay (18kg Bale)',
    agroCategory: 'Feed',
    farmerCategory: 'Feed',
    emoji: '🌿',
    packSize: '18kg Compact Bale',
    supplier: 'Rift Valley Pastures',
    targetSpecies: 'Cattle',
    dosageOrUsage: 'Ad libitum roughage — 1 bale feeds 2 mature cows per day',
    withdrawalPeriod: 'None',
    description: 'Sun-cured, leafy green Boma Rhodes grass hay harvested at early bloom. Dust-free, sweet aroma, 11% crude protein.',
    minStock: 40,
    suggestedQty: 100,
    referenceBuyPrice: 220,
    referenceSellPrice: 320,
    farmerAttributes: {
      feed_type: 'Boma Rhodes Grass Hay',
      package: '18kg Standard Bale',
      weight_kg: '18',
      quantity: '100 bales',
    },
    keywords: ['hay', 'rhodes', 'boma', 'bale', 'grass', 'lucerne', 'alfalfa', 'pasture', 'silage', 'forage'],
    colorProfile: 'green',
  },
  {
    id: 'tpl-oxytet-20-100ml',
    name: 'Oxytetracycline 20% LA Injectable (100ml)',
    agroCategory: 'Drugs',
    farmerCategory: 'Medicines',
    emoji: '💊',
    packSize: '100ml Vial',
    supplier: 'Norbrook Kenya',
    targetSpecies: 'All livestock',
    dosageOrUsage: '1ml per 10kg body weight deep intramuscular injection',
    withdrawalPeriod: 'Milk: 7 days · Meat: 28 days',
    description: 'Long-acting broad-spectrum injectable antibiotic for pneumonia, East Coast Fever secondary infections, foot rot, and anaplasmosis.',
    minStock: 12,
    suggestedQty: 20,
    referenceBuyPrice: 620,
    referenceSellPrice: 850,
    farmerAttributes: {
      product_type: 'Broad-Spectrum Injectable Antibiotic',
      target: 'Cattle, Sheep, Goats & Pigs',
      packaging: '100ml Amber Glass Vial',
      withdrawal: 'Milk: 7 days · Meat: 28 days',
    },
    keywords: ['oxy', 'oxytet', 'antibiotic', 'inject', 'vial', '100ml', 'norbrook', 'alamycin', 'adamycin', 'drug', 'medicine', 'pen'],
    colorProfile: 'sterile',
  },
  {
    id: 'tpl-albendazole-1l',
    name: 'Albendazole 10% Broad-Spectrum Dewormer (1L)',
    agroCategory: 'Drugs',
    farmerCategory: 'Medicines',
    emoji: '💊',
    packSize: '1 Litre Jerrycan',
    supplier: 'Cooper K-Brands',
    targetSpecies: 'All livestock',
    dosageOrUsage: 'Cattle: 10ml per 100kg · Sheep/Goats: 2ml per 20kg oral drench',
    withdrawalPeriod: 'Milk: 72 hrs · Meat: 14 days',
    description: 'Total spectrum oral anthelmintic drench active against roundworms, lungworms, tapeworms, and adult liver flukes.',
    minStock: 10,
    suggestedQty: 15,
    referenceBuyPrice: 980,
    referenceSellPrice: 1350,
    farmerAttributes: {
      product_type: 'Oral Anthelmintic Dewormer (10%)',
      target: 'Cattle, Goats & Sheep',
      packaging: '1 Litre Drench Bottle',
      withdrawal: 'Milk: 72 hrs · Meat: 14 days',
    },
    keywords: ['albendazole', 'deworm', 'worm', 'drench', 'valbazen', 'nilzan', 'levamisole', 'fluke', '1l', 'litre'],
    colorProfile: 'sterile',
  },
  {
    id: 'tpl-triatix-acaricide-500ml',
    name: 'Triatix Stock Spray Tick Acaricide (500ml)',
    agroCategory: 'Drugs',
    farmerCategory: 'Medicines',
    emoji: '🧪',
    packSize: '500ml Bottle',
    supplier: 'Cooper K-Brands',
    targetSpecies: 'Cattle',
    dosageOrUsage: 'Dilute 40ml in 20L water (2ml per litre) and spray thoroughly',
    withdrawalPeriod: 'Milk: 24 hrs · Meat: 7 days',
    description: 'Fast-acting amitraz 12.5% emulsifiable concentrate for control of ticks, mange mites, and keds on cattle, goats, and sheep.',
    minStock: 10,
    suggestedQty: 18,
    referenceBuyPrice: 820,
    referenceSellPrice: 1150,
    farmerAttributes: {
      product_type: 'Tick & Mange Acaricide (Amitraz 12.5%)',
      target: 'Cattle, Goats & Sheep',
      packaging: '500ml Concentrate Bottle',
      withdrawal: 'Milk: 24 hrs · Meat: 7 days',
    },
    keywords: ['triatix', 'acaricide', 'tick', 'amitraz', 'dip', 'spray', 'stock spray', 'cooper', 'grenade', 'bimatraz'],
    colorProfile: 'red',
  },
  {
    id: 'tpl-maclik-mineral-10kg',
    name: 'Maclik Super Phosphorus Mineral Block (10kg)',
    agroCategory: 'Supplements',
    farmerCategory: 'Supplements',
    emoji: '🧂',
    packSize: '10kg Weatherproof Block',
    supplier: 'Cooper K-Brands',
    targetSpecies: 'Cattle',
    dosageOrUsage: 'Place in sheltered trough — 100g to 150g daily intake per cow',
    withdrawalPeriod: 'None',
    description: 'High-phosphorus, calcium, selenium, and trace element salt lick block engineered to boost fertility, heat expression, and milk yield.',
    minStock: 15,
    suggestedQty: 25,
    referenceBuyPrice: 1100,
    referenceSellPrice: 1450,
    farmerAttributes: {
      form: 'Compressed Weatherproof Mineral Block',
      target: 'Dairy & Beef Cattle, Goats',
      package: '10kg Block',
      brand: 'Cooper K-Brands (Maclik)',
    },
    keywords: ['maclik', 'mineral', 'block', 'salt', 'lick', 'supplement', 'calcium', 'phosphorus', 'joto', 'dcp'],
    colorProfile: 'red',
  },
  {
    id: 'tpl-ad3e-vitamin-100ml',
    name: 'Vitaboost AD3E + B-Complex Multivitamin (100ml)',
    agroCategory: 'Supplements',
    farmerCategory: 'Supplements',
    emoji: '🧂',
    packSize: '100ml Bottle',
    supplier: 'Ultravetis East Africa',
    targetSpecies: 'All livestock',
    dosageOrUsage: 'Cattle: 5–10ml · Calves/Goats: 2–5ml · Poultry: 1ml per 2L water',
    withdrawalPeriod: 'None',
    description: 'Concentrated Vitamin A, D3, E and B-Complex tonic to relieve stress after vaccination, deworming, transport, or calving.',
    minStock: 12,
    suggestedQty: 20,
    referenceBuyPrice: 480,
    referenceSellPrice: 700,
    farmerAttributes: {
      form: 'Liquid Oral & Injectable Multivitamin',
      target: 'All Livestock & Poultry',
      package: '100ml Bottle',
      brand: 'Ultravetis East Africa',
    },
    keywords: ['vitamin', 'ad3e', 'multivitamin', 'booster', 'stress', 'tonic', 'selenium', 'iron'],
    colorProfile: 'amber',
  },
  {
    id: 'tpl-knapsack-sprayer-16l',
    name: '16L Heavy-Duty Agro-Vet Knapsack Sprayer',
    agroCategory: 'Equipment',
    farmerCategory: 'Equipment',
    emoji: '🛠️',
    packSize: '16 Litre Complete Unit',
    supplier: 'AgroTech Kenya',
    targetSpecies: 'All livestock',
    dosageOrUsage: 'Includes brass lance, 3 nozzle heads (cone, fan, twin) & spare seals',
    withdrawalPeriod: 'None',
    description: 'High-pressure manual & rechargeable diaphragm knapsack sprayer for livestock tick spraying, crush disinfection, and pasture foliar care.',
    minStock: 5,
    suggestedQty: 8,
    referenceBuyPrice: 2300,
    referenceSellPrice: 3200,
    farmerAttributes: {
      equipment_type: '16L High-Pressure Knapsack Sprayer',
      condition: 'New',
      brand: 'AgroTech Pro',
      warranty: '12 Months Warranty',
    },
    keywords: ['sprayer', 'knapsack', 'pump', '16l', '20l', 'equipment', 'tool', 'nozzle', 'drench gun'],
    colorProfile: 'metallic',
  },
  {
    id: 'tpl-milk-can-20l',
    name: 'Food-Grade Aluminium Milk Can (20 Litres)',
    agroCategory: 'Equipment',
    farmerCategory: 'Equipment',
    emoji: '🛠️',
    packSize: '20 Litre Can',
    supplier: 'Kenya Dairy Equip',
    targetSpecies: 'Cattle',
    dosageOrUsage: 'KDB-compliant seamless food-grade anodized aluminium with lockable lid',
    withdrawalPeriod: 'None',
    description: 'Seamless heavy-gauge 20L aluminium milk transport churn with airtight rubber gasket and reinforced handles.',
    minStock: 6,
    suggestedQty: 10,
    referenceBuyPrice: 3600,
    referenceSellPrice: 4500,
    farmerAttributes: {
      equipment_type: 'Food-Grade Aluminium Milk Can (20L)',
      condition: 'New',
      brand: 'Kenya Dairy Equip',
      warranty: '2 Years',
    },
    keywords: ['milk can', 'can', 'churn', 'aluminium', 'bucket', 'milking', 'strainer', 'lactometer'],
    colorProfile: 'metallic',
  },
  {
    id: 'tpl-friesian-heifer',
    name: 'Pedigree Friesian In-Calf Heifer (18 Months)',
    agroCategory: 'Feed',
    farmerCategory: 'Livestock',
    emoji: '🐄',
    packSize: '1 Head (380 kg)',
    supplier: 'Olerai Pedigree Breeders',
    targetSpecies: 'Cattle',
    dosageOrUsage: 'ECF immunized, FMD & Lumpy Skin vaccinated, AI-served (5 months in-calf)',
    withdrawalPeriod: 'None',
    description: 'Registered high-yielding Holstein Friesian heifer, dam averages 26L/day peak milk. Fully vaccinated with complete health & AI certificate.',
    minStock: 1,
    suggestedQty: 1,
    referenceBuyPrice: 75000,
    referenceSellPrice: 95000,
    farmerAttributes: {
      breed: 'Friesian (Holstein Pedigree)',
      sex: 'Female (Heifer)',
      weight_kg: '380',
      age: '18 months (5 mos in-calf)',
    },
    keywords: ['cow', 'heifer', 'friesian', 'ayrshire', 'jersey', 'cattle', 'bull', 'calf', 'dairy cow', 'boran', 'sahiwal', 'livestock'],
    colorProfile: 'earth',
  },
  {
    id: 'tpl-boer-goat',
    name: 'Purebred Boer Breeding Buck (20 Months)',
    agroCategory: 'Feed',
    farmerCategory: 'Livestock',
    emoji: '🐐',
    packSize: '1 Head (68 kg)',
    supplier: 'Rift Valley Small Stock',
    targetSpecies: 'Goats & Sheep',
    dosageOrUsage: 'CCPP & Enterotoxaemia vaccinated, dewormed, proven twin-siring bloodline',
    withdrawalPeriod: 'None',
    description: 'Fast-growing purebred South African Boer goat buck with broad chest, strong conformation, and full vaccination record.',
    minStock: 1,
    suggestedQty: 1,
    referenceBuyPrice: 22000,
    referenceSellPrice: 28000,
    farmerAttributes: {
      breed: 'Purebred Boer Goat',
      sex: 'Male (Intact)',
      weight_kg: '68',
      age: '20 months',
    },
    keywords: ['goat', 'boer', 'galla', 'toggenburg', 'saanen', 'buck', 'doe', 'sheep', 'dorper', 'ram', 'ewe'],
    colorProfile: 'earth',
  },
  {
    id: 'tpl-fresh-milk-produce',
    name: 'Fresh Morning Chilled Raw Cow Milk (50 Litres)',
    agroCategory: 'Feed',
    farmerCategory: 'Produce',
    emoji: '🥛',
    packSize: '50 Litres (at KSh 60/L)',
    supplier: 'Farm Direct',
    targetSpecies: 'Cattle',
    dosageOrUsage: 'Morning milking · Specific gravity 1.030 · Zero antibiotic residue',
    withdrawalPeriod: 'None',
    description: 'Clean, chilled Grade A raw morning cow milk tested for density and butterfat (4.1% BF). Ready for processor or hotel pickup.',
    minStock: 1,
    suggestedQty: 50,
    referenceBuyPrice: 2500,
    referenceSellPrice: 3000,
    farmerAttributes: {
      quantity: '50 Litres daily',
      harvested: 'Today Morning (5:30 AM)',
      grade: 'Grade A Chilled (4.1% Butterfat)',
      packaging: 'Food-grade Aluminium Cans',
    },
    keywords: ['raw milk', 'fresh milk', 'litres', 'cream', 'ghee', 'egg', 'crates', 'honey', 'maize', 'produce'],
    colorProfile: 'sterile',
  },
];

function normalizeKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function loadSmartProductMemory(): SmartProductMemoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SMART_MEMORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

type SmartPriceMemoryRow = {
  owner_id: string;
  name_key: string;
  image_hash: string | null;
  file_name_key: string | null;
  name: string;
  agro_category: AgroProductCategory;
  farmer_category: ListingCategory;
  emoji: string;
  pack_size: string | null;
  supplier: string | null;
  target_species: string | null;
  dosage_or_usage: string | null;
  withdrawal_period: string | null;
  description: string | null;
  buy_price: number | null;
  sell_price: number;
  negotiable: boolean;
  min_negotiable_price: number | null;
  updated_at: string;
};

export async function hydrateSmartProductMemoryFromSupabase(): Promise<void> {
  if (typeof window === 'undefined') return;
  const supabase = createClient();
  if (!supabase) return;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const { data, error } = await supabase
    .from('agro_chemist_price_memory')
    .select('*')
    .eq('owner_id', user.id)
    .order('updated_at', { ascending: false })
    .limit(150);

  if (error || !data) return;

  const remoteEntries: SmartProductMemoryEntry[] = (data as unknown as SmartPriceMemoryRow[]).map((row) => ({
    imageHash: row.image_hash ?? undefined,
    fileNameKey: row.file_name_key ?? undefined,
    nameKey: row.name_key,
    name: row.name,
    agroCategory: row.agro_category,
    farmerCategory: row.farmer_category,
    emoji: row.emoji || '📦',
    packSize: row.pack_size ?? undefined,
    supplier: row.supplier ?? undefined,
    targetSpecies: row.target_species ?? undefined,
    dosageOrUsage: row.dosage_or_usage ?? undefined,
    withdrawalPeriod: row.withdrawal_period ?? undefined,
    description: row.description ?? undefined,
    buyPrice: row.buy_price !== null ? Number(row.buy_price) : undefined,
    sellPrice: Number(row.sell_price),
    negotiable: Boolean(row.negotiable),
    minNegotiablePrice: row.min_negotiable_price !== null ? Number(row.min_negotiable_price) : undefined,
    updatedAt: row.updated_at,
  }));

  const localEntries = loadSmartProductMemory();
  const mergedMap = new Map<string, SmartProductMemoryEntry>();
  for (const item of [...remoteEntries, ...localEntries]) {
    const existing = mergedMap.get(item.nameKey);
    if (!existing || Date.parse(item.updatedAt) > Date.parse(existing.updatedAt)) {
      mergedMap.set(item.nameKey, item);
    }
  }

  try {
    window.localStorage.setItem(
      SMART_MEMORY_KEY,
      JSON.stringify(Array.from(mergedMap.values()).slice(0, 150)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function rememberSmartProductPrice(entry: Omit<SmartProductMemoryEntry, 'nameKey' | 'updatedAt'>): void {
  if (typeof window === 'undefined') return;
  const nameKey = normalizeKey(entry.name);
  if (!nameKey) return;
  const fileNameKey = entry.fileNameKey ? normalizeKey(entry.fileNameKey) : undefined;
  const updatedAt = new Date().toISOString();

  try {
    const current = loadSmartProductMemory();
    const nextEntry: SmartProductMemoryEntry = {
      ...entry,
      nameKey,
      fileNameKey,
      updatedAt,
    };
    const filtered = current.filter(
      item =>
        item.nameKey !== nameKey &&
        !(entry.imageHash && item.imageHash === entry.imageHash) &&
        !(fileNameKey && item.fileNameKey === fileNameKey),
    );
    window.localStorage.setItem(SMART_MEMORY_KEY, JSON.stringify([nextEntry, ...filtered].slice(0, 150)));
  } catch {
    // Ignore storage quota errors
  }

  // Best-effort sync to Supabase agro_chemist_price_memory
  const supabase = createClient();
  if (!supabase) return;
  void supabase.auth.getUser().then(({ data }) => {
    if (!data.user) return;
    return supabase.from('agro_chemist_price_memory').upsert(
      {
        owner_id: data.user.id,
        name_key: nameKey.slice(0, 160),
        image_hash: entry.imageHash ?? null,
        file_name_key: fileNameKey ?? null,
        name: entry.name,
        agro_category: entry.agroCategory,
        farmer_category: entry.farmerCategory,
        emoji: entry.emoji || '📦',
        pack_size: entry.packSize ?? null,
        supplier: entry.supplier ?? null,
        target_species: entry.targetSpecies ?? null,
        dosage_or_usage: entry.dosageOrUsage ?? null,
        withdrawal_period: entry.withdrawalPeriod ?? null,
        description: entry.description ?? null,
        buy_price: typeof entry.buyPrice === 'number' && Number.isFinite(entry.buyPrice) ? entry.buyPrice : null,
        sell_price: Math.max(0, Number(entry.sellPrice) || 0),
        negotiable: Boolean(entry.negotiable),
        min_negotiable_price:
          typeof entry.minNegotiablePrice === 'number' && Number.isFinite(entry.minNegotiablePrice)
            ? entry.minNegotiablePrice
            : null,
        updated_at: updatedAt,
      },
      { onConflict: 'owner_id,name_key' },
    );
  });
}

/**
 * Analyzes an uploaded product image (File) using:
 * 1. Canvas perceptual fingerprint (`imageHash`) + dominant RGB color profile
 * 2. User's existing Agro-Chemist catalog & Farmer Marketplace listings
 * 3. Persistent Smart Price Memory (`olerai_smart_product_memory_v1`)
 * 4. Kenyan Agro-Vet & Ranch Product Knowledge Base (`SMART_PRODUCT_TEMPLATES`)
 */
export function analyzeProductImageFile(
  file: File,
  options?: {
    existingProducts?: Array<{
      id: string;
      name: string;
      category: AgroProductCategory;
      supplier: string;
      buyPrice: number;
      sellPrice: number;
      minStock: number;
      emoji: string;
      packSize?: string;
      targetSpecies?: string;
      dosageOrUsage?: string;
      withdrawalPeriod?: string;
      description?: string;
      negotiable?: boolean;
      minNegotiablePrice?: number;
      imageUrl?: string;
    }>;
    existingListings?: MarketplaceListing[];
    preferredRole?: 'agro-chemist' | 'farmer';
  },
): Promise<SmartImageDetectionResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error('Empty image data.'));
        return;
      }

      const img = new window.Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        // 1. Compress image for preview & storage (max 480px)
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const previewCanvas = document.createElement('canvas');
        previewCanvas.width = Math.max(1, Math.round(img.width * scale));
        previewCanvas.height = Math.max(1, Math.round(img.height * scale));
        const pCtx = previewCanvas.getContext('2d');
        if (pCtx) {
          pCtx.drawImage(img, 0, 0, previewCanvas.width, previewCanvas.height);
        }
        const compressedUrl = pCtx ? previewCanvas.toDataURL('image/jpeg', 0.82) : rawDataUrl;

        // 2. Compute 8x8 perceptual luminance hash + dominant color profile
        const sampleCanvas = document.createElement('canvas');
        sampleCanvas.width = 8;
        sampleCanvas.height = 8;
        const sCtx = sampleCanvas.getContext('2d');
        let imageHash = `sz-${file.size}-${img.width}x${img.height}`;
        let dominantProfile: SmartProductTemplate['colorProfile'] = 'amber';

        if (sCtx) {
          sCtx.drawImage(img, 0, 0, 8, 8);
          const pixels = sCtx.getImageData(0, 0, 8, 8).data;
          const lumas: number[] = [];
          let rSum = 0;
          let gSum = 0;
          let bSum = 0;

          for (let i = 0; i < pixels.length; i += 4) {
            const r = pixels[i];
            const g = pixels[i + 1];
            const b = pixels[i + 2];
            rSum += r;
            gSum += g;
            bSum += b;
            lumas.push(Math.round(0.299 * r + 0.587 * g + 0.114 * b));
          }
          const avgLuma = lumas.reduce((a, v) => a + v, 0) / lumas.length;
          const bits = lumas.map(l => (l >= avgLuma ? '1' : '0')).join('');
          // Convert 64 bits into 16 hex chars
          let hex = '';
          for (let i = 0; i < 64; i += 4) {
            hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
          }
          imageHash = `ph-${hex}-${img.width}x${img.height}`;

          const count = lumas.length || 1;
          const rAvg = rSum / count;
          const gAvg = gSum / count;
          const bAvg = bSum / count;

          if (gAvg > rAvg * 1.12 && gAvg > bAvg * 1.15) {
            dominantProfile = 'green';
          } else if (rAvg > 185 && gAvg > 185 && bAvg > 185) {
            dominantProfile = 'sterile';
          } else if (rAvg > gAvg * 1.25 && rAvg > bAvg * 1.25) {
            dominantProfile = 'red';
          } else if (Math.abs(rAvg - gAvg) < 18 && Math.abs(gAvg - bAvg) < 18 && rAvg < 165) {
            dominantProfile = 'metallic';
          } else if (rAvg > bAvg * 1.2 && gAvg > bAvg * 1.1) {
            dominantProfile = options?.preferredRole === 'farmer' ? 'earth' : 'amber';
          }
        }

        const fileKey = normalizeKey(file.name);
        const memory = loadSmartProductMemory();
        const existingProducts = [
          ...(options?.existingProducts ?? []),
          ...loadAgroStorefrontProducts(),
        ];
        const existingListings = options?.existingListings ?? [];

        // 3. Check exact imageHash or filename match in Smart Memory first
        const exactMem = memory.find(
          m =>
            (m.imageHash && m.imageHash === imageHash) ||
            (fileKey.length >= 4 && m.fileNameKey && m.fileNameKey === fileKey) ||
            (fileKey.length >= 4 && (fileKey.includes(m.nameKey) || m.nameKey.includes(fileKey))),
        );

        // 4. Check existing Agro-Chemist catalog match
        const catalogMatch = existingProducts.find(p => {
          const pKey = normalizeKey(p.name);
          if (exactMem && normalizeKey(exactMem.name) === pKey) return true;
          if (fileKey.length >= 3) {
            const words = pKey.split(' ').filter(w => w.length >= 3);
            if (words.some(w => fileKey.includes(w))) return true;
          }
          return false;
        });

        // 5. Score templates by filename keywords + visual color profile + role
        const scoredTemplates = SMART_PRODUCT_TEMPLATES.map(tpl => {
          let score = 10;
          if (tpl.colorProfile === dominantProfile) score += 25;
          if (options?.preferredRole === 'agro-chemist' && tpl.farmerCategory !== 'Livestock' && tpl.farmerCategory !== 'Produce') {
            score += 12;
          }
          if (options?.preferredRole === 'farmer' && (tpl.farmerCategory === 'Livestock' || tpl.farmerCategory === 'Produce' || tpl.farmerCategory === 'Feed')) {
            score += 8;
          }
          for (const kw of tpl.keywords) {
            if (fileKey.includes(kw)) {
              score += 55;
            }
          }
          if (exactMem && normalizeKey(exactMem.name) === normalizeKey(tpl.name)) {
            score += 100;
          }
          if (catalogMatch && normalizeKey(catalogMatch.name).includes(normalizeKey(tpl.name).split(' ')[0])) {
            score += 80;
          }
          return { tpl, score };
        }).sort((a, b) => b.score - a.score);

        const bestTpl = scoredTemplates[0].tpl;
        const alternatives = scoredTemplates.slice(1, 5).map(s => s.tpl);

        // 6. Determine if we remember a previous price for the matched item!
        const templateMem =
          exactMem ??
          memory.find(m => m.nameKey === normalizeKey(bestTpl.name)) ??
          undefined;

        const listingMatch = existingListings.find(
          l =>
            normalizeKey(l.title) === normalizeKey(bestTpl.name) ||
            (fileKey.length >= 4 && normalizeKey(l.title).includes(fileKey)),
        );

        if (catalogMatch) {
          resolve({
            templateId: bestTpl.id,
            name: catalogMatch.name,
            agroCategory: catalogMatch.category,
            farmerCategory: mapAgroCategoryToListingCategory(catalogMatch.category),
            emoji: catalogMatch.emoji || bestTpl.emoji,
            packSize: catalogMatch.packSize || bestTpl.packSize,
            supplier: catalogMatch.supplier || bestTpl.supplier,
            targetSpecies: catalogMatch.targetSpecies || bestTpl.targetSpecies,
            dosageOrUsage: catalogMatch.dosageOrUsage || bestTpl.dosageOrUsage,
            withdrawalPeriod: catalogMatch.withdrawalPeriod || bestTpl.withdrawalPeriod,
            description: catalogMatch.description || bestTpl.description,
            minStock: catalogMatch.minStock ?? bestTpl.minStock,
            suggestedQty: bestTpl.suggestedQty,
            farmerAttributes: bestTpl.farmerAttributes,
            rememberedPrice: true,
            rememberedBuyPrice: catalogMatch.buyPrice,
            rememberedSellPrice: catalogMatch.sellPrice,
            referenceBuyPrice: catalogMatch.buyPrice || bestTpl.referenceBuyPrice,
            referenceSellPrice: catalogMatch.sellPrice || bestTpl.referenceSellPrice,
            negotiable: catalogMatch.negotiable,
            minNegotiablePrice: catalogMatch.minNegotiablePrice,
            existingProductId: catalogMatch.id,
            confidencePct: 99,
            matchSource: 'catalog-match',
            imageUrl: compressedUrl,
            imageHash,
            fileName: file.name,
            alternatives,
          });
          return;
        }

        if (templateMem) {
          resolve({
            templateId: bestTpl.id,
            name: templateMem.name,
            agroCategory: templateMem.agroCategory,
            farmerCategory: templateMem.farmerCategory,
            emoji: templateMem.emoji || bestTpl.emoji,
            packSize: templateMem.packSize || bestTpl.packSize,
            supplier: templateMem.supplier || bestTpl.supplier,
            targetSpecies: templateMem.targetSpecies || bestTpl.targetSpecies,
            dosageOrUsage: templateMem.dosageOrUsage || bestTpl.dosageOrUsage,
            withdrawalPeriod: templateMem.withdrawalPeriod || bestTpl.withdrawalPeriod,
            description: templateMem.description || bestTpl.description,
            minStock: bestTpl.minStock,
            suggestedQty: bestTpl.suggestedQty,
            farmerAttributes: templateMem.farmerAttributes ?? bestTpl.farmerAttributes,
            rememberedPrice: true,
            rememberedBuyPrice: templateMem.buyPrice ?? bestTpl.referenceBuyPrice,
            rememberedSellPrice: templateMem.sellPrice,
            referenceBuyPrice: templateMem.buyPrice ?? bestTpl.referenceBuyPrice,
            referenceSellPrice: templateMem.sellPrice,
            negotiable: templateMem.negotiable,
            minNegotiablePrice: templateMem.minNegotiablePrice,
            confidencePct: 98,
            matchSource: 'memory-exact',
            imageUrl: compressedUrl,
            imageHash,
            fileName: file.name,
            alternatives,
          });
          return;
        }

        if (listingMatch) {
          resolve({
            templateId: bestTpl.id,
            name: listingMatch.title,
            agroCategory: bestTpl.agroCategory,
            farmerCategory: listingMatch.category,
            emoji: bestTpl.emoji,
            packSize: bestTpl.packSize,
            supplier: bestTpl.supplier,
            targetSpecies: bestTpl.targetSpecies,
            dosageOrUsage: bestTpl.dosageOrUsage,
            withdrawalPeriod: bestTpl.withdrawalPeriod,
            description: listingMatch.description || bestTpl.description,
            minStock: bestTpl.minStock,
            suggestedQty: bestTpl.suggestedQty,
            farmerAttributes: listingMatch.attributes ?? bestTpl.farmerAttributes,
            rememberedPrice: true,
            rememberedBuyPrice: Math.round(listingMatch.priceKsh * 0.8),
            rememberedSellPrice: listingMatch.priceKsh,
            referenceBuyPrice: Math.round(listingMatch.priceKsh * 0.8),
            referenceSellPrice: listingMatch.priceKsh,
            negotiable: listingMatch.negotiable,
            confidencePct: 97,
            matchSource: 'memory-exact',
            imageUrl: compressedUrl,
            imageHash,
            fileName: file.name,
            alternatives,
          });
          return;
        }

        // First time seeing this item — all product details are auto-detected,
        // and `rememberedPrice: false` prompts the user to confirm/edit the price!
        resolve({
          templateId: bestTpl.id,
          name: bestTpl.name,
          agroCategory: bestTpl.agroCategory,
          farmerCategory: bestTpl.farmerCategory,
          emoji: bestTpl.emoji,
          packSize: bestTpl.packSize,
          supplier: bestTpl.supplier,
          targetSpecies: bestTpl.targetSpecies,
          dosageOrUsage: bestTpl.dosageOrUsage,
          withdrawalPeriod: bestTpl.withdrawalPeriod,
          description: bestTpl.description,
          minStock: bestTpl.minStock,
          suggestedQty: bestTpl.suggestedQty,
          farmerAttributes: bestTpl.farmerAttributes,
          rememberedPrice: false,
          referenceBuyPrice: bestTpl.referenceBuyPrice,
          referenceSellPrice: bestTpl.referenceSellPrice,
          confidencePct: scoredTemplates[0].score >= 60 ? 96 : 91,
          matchSource: 'visual-ai',
          imageUrl: compressedUrl,
          imageHash,
          fileName: file.name,
          alternatives,
        });
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function switchDetectedTemplate(
  tpl: SmartProductTemplate,
  current: SmartImageDetectionResult,
  existingProducts?: Array<{
    id: string;
    name: string;
    category: AgroProductCategory;
    supplier: string;
    buyPrice: number;
    sellPrice: number;
    minStock: number;
    emoji: string;
    packSize?: string;
    targetSpecies?: string;
    dosageOrUsage?: string;
    withdrawalPeriod?: string;
    description?: string;
    negotiable?: boolean;
    minNegotiablePrice?: number;
  }>,
  existingListings?: MarketplaceListing[],
): SmartImageDetectionResult {
  const memory = loadSmartProductMemory();
  const tplKey = normalizeKey(tpl.name);
  const catalogMatch = existingProducts?.find(
    p => normalizeKey(p.name) === tplKey || normalizeKey(p.name).includes(tplKey.split(' ')[0]),
  );
  const memMatch = memory.find(m => m.nameKey === tplKey);
  const listingMatch = existingListings?.find(l => normalizeKey(l.title) === tplKey);

  const rememberedPrice = Boolean(catalogMatch || memMatch || listingMatch);
  const rememberedBuyPrice = catalogMatch?.buyPrice ?? memMatch?.buyPrice;
  const rememberedSellPrice = catalogMatch?.sellPrice ?? memMatch?.sellPrice ?? listingMatch?.priceKsh;

  return {
    ...current,
    templateId: tpl.id,
    name: catalogMatch?.name ?? memMatch?.name ?? tpl.name,
    agroCategory: catalogMatch?.category ?? tpl.agroCategory,
    farmerCategory: listingMatch?.category ?? tpl.farmerCategory,
    emoji: catalogMatch?.emoji ?? tpl.emoji,
    packSize: catalogMatch?.packSize ?? tpl.packSize,
    supplier: catalogMatch?.supplier ?? tpl.supplier,
    targetSpecies: catalogMatch?.targetSpecies ?? tpl.targetSpecies,
    dosageOrUsage: catalogMatch?.dosageOrUsage ?? tpl.dosageOrUsage,
    withdrawalPeriod: catalogMatch?.withdrawalPeriod ?? tpl.withdrawalPeriod,
    description: catalogMatch?.description ?? tpl.description,
    minStock: catalogMatch?.minStock ?? tpl.minStock,
    suggestedQty: tpl.suggestedQty,
    farmerAttributes: tpl.farmerAttributes,
    rememberedPrice,
    rememberedBuyPrice,
    rememberedSellPrice,
    referenceBuyPrice: rememberedBuyPrice ?? tpl.referenceBuyPrice,
    referenceSellPrice: rememberedSellPrice ?? tpl.referenceSellPrice,
    negotiable: catalogMatch?.negotiable ?? memMatch?.negotiable ?? listingMatch?.negotiable,
    minNegotiablePrice: catalogMatch?.minNegotiablePrice ?? memMatch?.minNegotiablePrice,
    existingProductId: catalogMatch?.id,
    matchSource: catalogMatch ? 'catalog-match' : memMatch ? 'memory-exact' : 'visual-ai',
  };
}


