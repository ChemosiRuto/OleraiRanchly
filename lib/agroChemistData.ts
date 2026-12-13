import { createClient } from '@/lib/supabase/client';
import { toFarmerMarketplaceListing, type AgroStoreProduct } from '@/lib/agroCommerce';

export class AgroChemistDataError extends Error {
  code?: string;
  isMissingSchema: boolean;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'AgroChemistDataError';
    this.code = code;
    this.isMissingSchema = code === 'PGRST205' || code === '42P01';
  }
}

export type AgroChemistVerificationStatus = 'Unverified' | 'Pending Review' | 'Verified';

export type AgroChemistProfileRecord = {
  ownerFullName: string;
  name: string;
  permit: string;
  kraPin: string;
  phone: string;
  town: string;
  address: string;
  hours: string;
  shopOpen: boolean;
  verificationStatus: AgroChemistVerificationStatus;
  verifiedOn: string;
};

export type AgroChemistSettingsRecord = {
  newOrderAlerts: boolean;
  lowStockAlerts: boolean;
  debtReminders: boolean;
  debtOverdueDays: number;
  dailySummaryEnabled: boolean;
  defaultDeliveryFeeKsh: number;
  defaultPaymentMethod: 'Cash' | 'M-Pesa' | 'Credit' | 'Bank Transfer';
  autoPublishNewProducts: boolean;
};

export const DEFAULT_AGRO_SETTINGS: AgroChemistSettingsRecord = {
  newOrderAlerts: true,
  lowStockAlerts: true,
  debtReminders: true,
  debtOverdueDays: 14,
  dailySummaryEnabled: false,
  defaultDeliveryFeeKsh: 150,
  defaultPaymentMethod: 'Cash',
  autoPublishNewProducts: false,
};

function isMissingTableError(error: { code?: string } | null | undefined): boolean {
  return error?.code === 'PGRST205' || error?.code === '42P01';
}

function dataServiceMessage(error: { code?: string; message?: string } | null | undefined) {
  if (isMissingTableError(error)) {
    return 'Agro-Vet data is not configured yet. Apply the agro-vet dashboard migration in Supabase, then try again.';
  }
  if (error?.code === '42501') {
    return 'You do not have permission to access this agro-vet dashboard.';
  }
  return error?.message || 'We could not load or save your agro-vet data. Check your connection and try again.';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function marketplaceServiceMessage(error: { code?: string; message?: string } | null | undefined) {
  if (isMissingTableError(error)) {
    return 'The Farmer Marketplace is not configured yet. Apply the marketplace listings migration in Supabase, then try again.';
  }
  if (error?.code === '42501') {
    return 'You do not have permission to publish these shop products.';
  }
  return error?.message || 'We could not sync your shop products to the Farmer Marketplace. Check your connection and try again.';
}

function isAgroStoreProduct(value: unknown): value is AgroStoreProduct {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    ['Feed', 'Drugs', 'Supplements', 'Equipment'].includes(String(value.category)) &&
    typeof value.sellPrice === 'number' &&
    Number.isFinite(value.sellPrice) &&
    typeof value.stock === 'number' &&
    Number.isFinite(value.stock)
  );
}

function sanitizeProductForMarketplace(product: AgroStoreProduct, ownerId: string): AgroStoreProduct {
  const safeSell = Math.max(1, Math.round(product.sellPrice));
  const safeBuy = Math.max(0, Math.round(product.buyPrice || 0));
  const safeStock = Math.max(0, Math.floor(product.stock));
  let safeMinNeg = product.minNegotiablePrice;
  if (product.negotiable && typeof safeMinNeg === 'number') {
    if (safeMinNeg >= safeSell) {
      safeMinNeg = Math.max(safeBuy, Math.floor(safeSell * 0.9));
      if (safeMinNeg >= safeSell) safeMinNeg = undefined;
    } else if (safeMinNeg < safeBuy) {
      safeMinNeg = safeBuy < safeSell ? safeBuy : undefined;
    }
  } else {
    safeMinNeg = undefined;
  }

  return {
    ...product,
    shopOwnerId: ownerId,
    buyPrice: safeBuy,
    sellPrice: safeSell,
    stock: safeStock,
    minNegotiablePrice: safeMinNeg,
  };
}

async function syncMyMarketplaceProducts(
  supabase: NonNullable<ReturnType<typeof createClient>>,
  ownerId: string,
  products: AgroStoreProduct[],
) {
  const { data: existing, error: existingError } = await supabase
    .from('marketplace_listings')
    .select('id, attributes')
    .eq('owner_id', ownerId)
    .contains('attributes', { source: 'agro-chemist' });

  if (existingError) {
    throw new AgroChemistDataError(marketplaceServiceMessage(existingError), existingError.code);
  }

  const listings = existing ?? [];
  const allShopProductIds = new Set(products.map(p => p.id));
  const publishedIds = new Set<string>();

  for (const rawProduct of products) {
    if (!rawProduct.publishedOnline) continue;
    if (
      !rawProduct.shopName?.trim() ||
      !rawProduct.shopPermit?.trim() ||
      !rawProduct.shopPhone?.trim() ||
      !rawProduct.shopCounty?.trim()
    ) {
      throw new AgroChemistDataError(
        'Complete your shop profile (name, permit, phone, town, and location) before publishing products to the Farmer Marketplace.',
      );
    }

    const product = sanitizeProductForMarketplace(rawProduct, ownerId);
    const listing = toFarmerMarketplaceListing(product);
    const attributes = {
      ...listing.attributes,
      agro_product_data: JSON.stringify(product),
    };
    const safeTitle = (listing.title || product.name).trim().slice(0, 120) || 'Agro-Vet Product';
    const safeDescription = listing.description ? listing.description.trim().slice(0, 2000) : null;
    const safeCounty = (listing.locationCounty || 'Other').trim().slice(0, 80) || 'Other';
    const values = {
      category: listing.category,
      title: safeTitle,
      description: safeDescription,
      price_ksh: Math.max(0, Number(listing.priceKsh) || 0),
      negotiable: Boolean(listing.negotiable),
      attributes,
      location_county: safeCounty,
      contact_name: listing.contactName ? listing.contactName.trim().slice(0, 120) : null,
      contact_phone: listing.contactPhone ? listing.contactPhone.trim().slice(0, 40) : null,
      status: 'Active',
      updated_at: new Date().toISOString(),
    };

    const current = listings.find(row => row.attributes?.agro_product_id === product.id);
    if (current) {
      const { error } = await supabase
        .from('marketplace_listings')
        .update(values)
        .eq('id', current.id)
        .eq('owner_id', ownerId);
      if (error) throw new AgroChemistDataError(marketplaceServiceMessage(error), error.code);
    } else {
      const { error } = await supabase
        .from('marketplace_listings')
        .insert({ ...values, owner_id: ownerId, created_at: new Date().toISOString() });
      if (error) throw new AgroChemistDataError(marketplaceServiceMessage(error), error.code);
    }

    publishedIds.add(product.id);
  }

  for (const listing of listings) {
    const productId = listing.attributes?.agro_product_id;
    if (typeof productId !== 'string' || publishedIds.has(productId)) continue;

    if (!allShopProductIds.has(productId)) {
      // Product was removed/deleted from the Agro-Vet shop -> delete from Farmer Marketplace too
      const { error } = await supabase
        .from('marketplace_listings')
        .delete()
        .eq('id', listing.id)
        .eq('owner_id', ownerId);
      if (error) throw new AgroChemistDataError(marketplaceServiceMessage(error), error.code);
    } else {
      // Product still exists in shop records, just restricted to Shop-Only
      const { error } = await supabase
        .from('marketplace_listings')
        .update({ status: 'Hidden', updated_at: new Date().toISOString() })
        .eq('id', listing.id)
        .eq('owner_id', ownerId);
      if (error) throw new AgroChemistDataError(marketplaceServiceMessage(error), error.code);
    }
  }
}

export async function deleteAgroProductFromMarketplace(productId: string): Promise<void> {
  const supabase = createClient();
  if (!supabase) return;

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return;

  const { data: existing, error: fetchError } = await supabase
    .from('marketplace_listings')
    .select('id, attributes')
    .eq('owner_id', user.id)
    .contains('attributes', { source: 'agro-chemist' });

  if (fetchError || !existing?.length) return;

  const matchingIds = existing
    .filter(row => row.attributes?.agro_product_id === productId)
    .map(row => row.id);

  if (matchingIds.length === 0) return;

  const { error } = await supabase
    .from('marketplace_listings')
    .delete()
    .in('id', matchingIds)
    .eq('owner_id', user.id);

  if (error) {
    throw new AgroChemistDataError(marketplaceServiceMessage(error), error.code);
  }
}

export async function loadMyAgroChemistDashboardState(): Promise<Record<string, unknown> | null> {
  const supabase = createClient();
  if (!supabase) throw new AgroChemistDataError('Supabase is not configured.');

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    throw new AgroChemistDataError('Your session expired. Sign in again to view your shop data.');
  }

  const { data, error } = await supabase
    .from('agro_chemist_dashboard_state')
    .select('state')
    .eq('owner_id', user.id)
    .maybeSingle();

  if (error) throw new AgroChemistDataError(dataServiceMessage(error), error.code);
  if (!data) return null;
  if (!isRecord(data.state)) {
    throw new AgroChemistDataError('Your saved shop data is invalid. Contact support before changing it.');
  }
  return data.state;
}

export async function saveMyAgroChemistDashboardState(state: Record<string, unknown>): Promise<void> {
  const supabase = createClient();
  if (!supabase) throw new AgroChemistDataError('Supabase is not configured.');

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    throw new AgroChemistDataError('Your session expired. Sign in again before saving shop data.');
  }

  if (!Array.isArray(state.products)) {
    throw new AgroChemistDataError('The product data is incomplete. Your dashboard changes were not saved.');
  }
  const products = state.products.filter(isAgroStoreProduct);
  if (products.length !== state.products.length) {
    throw new AgroChemistDataError('A product record is invalid. Your dashboard changes were not saved.');
  }

  const { error } = await supabase
    .from('agro_chemist_dashboard_state')
    .upsert(
      { owner_id: user.id, state, updated_at: new Date().toISOString() },
      { onConflict: 'owner_id' },
    );

  if (error) throw new AgroChemistDataError(dataServiceMessage(error), error.code);
  await syncMyMarketplaceProducts(supabase, user.id, products);
}

type AgroProfileRow = {
  user_id: string;
  owner_full_name: string;
  shop_name: string;
  kvmd_permit: string;
  kra_pin: string;
  phone: string;
  county: string;
  physical_location: string;
  operating_hours: string;
  shop_open: boolean;
  verification_status: AgroChemistVerificationStatus;
  verified_on: string;
};

type AgroSettingsRow = {
  user_id: string;
  new_order_alerts: boolean;
  low_stock_alerts: boolean;
  debt_reminders: boolean;
  debt_overdue_days: number;
  daily_summary_enabled: boolean;
  default_delivery_fee_ksh: number;
  default_payment_method: AgroChemistSettingsRecord['defaultPaymentMethod'];
  auto_publish_new_products: boolean;
};

function extractNameFromMeta(meta: Record<string, unknown> | undefined): string {
  if (!meta) return '';
  const full = typeof meta.full_name === 'string' ? meta.full_name.trim() : '';
  if (full) return full;
  const first = typeof meta.first_name === 'string' ? meta.first_name.trim() : '';
  const last = typeof meta.last_name === 'string' ? meta.last_name.trim() : '';
  return [first, last].filter(Boolean).join(' ').trim();
}

export async function loadMyAgroChemistAccount(): Promise<{
  profile: AgroChemistProfileRecord | null;
  settings: AgroChemistSettingsRecord | null;
  metadataFullName: string;
  tablesConfigured: boolean;
}> {
  const supabase = createClient();
  if (!supabase) {
    return { profile: null, settings: null, metadataFullName: '', tablesConfigured: false };
  }

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { profile: null, settings: null, metadataFullName: '', tablesConfigured: false };
  }

  const metadataFullName = extractNameFromMeta(
    user.user_metadata as Record<string, unknown> | undefined,
  );

  const [profileRes, settingsRes, sharedProfileRes] = await Promise.all([
    supabase.from('agro_chemist_profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('agro_chemist_settings').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('profiles').select('first_name, last_name, full_name').eq('id', user.id).maybeSingle(),
  ]);

  const sharedRow = (sharedProfileRes.data ?? null) as {
    first_name?: string | null;
    last_name?: string | null;
    full_name?: string | null;
  } | null;
  const sharedFullName = [
    sharedRow?.first_name?.trim() || '',
    sharedRow?.last_name?.trim() || '',
  ]
    .filter(Boolean)
    .join(' ')
    .trim() || (sharedRow?.full_name && !sharedRow.full_name.includes('@') ? sharedRow.full_name.trim() : '');
  const resolvedMetadataFullName = sharedFullName || metadataFullName;

  if (isMissingTableError(profileRes.error) || isMissingTableError(settingsRes.error)) {
    return { profile: null, settings: null, metadataFullName: resolvedMetadataFullName, tablesConfigured: false };
  }

  if (profileRes.error) {
    throw new AgroChemistDataError(dataServiceMessage(profileRes.error), profileRes.error.code);
  }
  if (settingsRes.error) {
    throw new AgroChemistDataError(dataServiceMessage(settingsRes.error), settingsRes.error.code);
  }

  const pRow = (profileRes.data ?? null) as AgroProfileRow | null;
  const sRow = (settingsRes.data ?? null) as AgroSettingsRow | null;

  const profile: AgroChemistProfileRecord | null = pRow
    ? {
        ownerFullName: pRow.owner_full_name || resolvedMetadataFullName,
        name: pRow.shop_name || 'Your Agro-Vet Shop',
        permit: pRow.kvmd_permit || '',
        kraPin: pRow.kra_pin || '',
        phone: pRow.phone || '',
        town: pRow.county || '',
        address: pRow.physical_location || '',
        hours: pRow.operating_hours || '',
        shopOpen: typeof pRow.shop_open === 'boolean' ? pRow.shop_open : true,
        verificationStatus:
          pRow.verification_status === 'Verified' || pRow.verification_status === 'Pending Review'
            ? pRow.verification_status
            : 'Unverified',
        verifiedOn: pRow.verified_on || 'Not verified',
      }
    : null;

  const validPaymentMethods: AgroChemistSettingsRecord['defaultPaymentMethod'][] = [
    'Cash',
    'M-Pesa',
    'Credit',
    'Bank Transfer',
  ];

  const settings: AgroChemistSettingsRecord | null = sRow
    ? {
        newOrderAlerts: Boolean(sRow.new_order_alerts),
        lowStockAlerts: Boolean(sRow.low_stock_alerts),
        debtReminders: Boolean(sRow.debt_reminders),
        debtOverdueDays:
          Number.isFinite(sRow.debt_overdue_days) && sRow.debt_overdue_days >= 1
            ? sRow.debt_overdue_days
            : DEFAULT_AGRO_SETTINGS.debtOverdueDays,
        dailySummaryEnabled: Boolean(sRow.daily_summary_enabled),
        defaultDeliveryFeeKsh:
          Number.isFinite(sRow.default_delivery_fee_ksh) && sRow.default_delivery_fee_ksh >= 0
            ? sRow.default_delivery_fee_ksh
            : DEFAULT_AGRO_SETTINGS.defaultDeliveryFeeKsh,
        defaultPaymentMethod: validPaymentMethods.includes(sRow.default_payment_method)
          ? sRow.default_payment_method
          : DEFAULT_AGRO_SETTINGS.defaultPaymentMethod,
        autoPublishNewProducts: Boolean(sRow.auto_publish_new_products),
      }
    : null;

  return { profile, settings, metadataFullName: resolvedMetadataFullName, tablesConfigured: true };
}

export async function saveMyAgroChemistProfile(
  profile: AgroChemistProfileRecord,
): Promise<{ persistedToTable: boolean }> {
  const supabase = createClient();
  if (!supabase) throw new AgroChemistDataError('Supabase is not configured.');

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    throw new AgroChemistDataError('Your session expired. Sign in again to save your shop profile.');
  }

  const now = new Date().toISOString();
  const trimmedOwnerName = profile.ownerFullName.trim();

  const { error } = await supabase.from('agro_chemist_profiles').upsert(
    {
      user_id: user.id,
      owner_full_name: trimmedOwnerName,
      shop_name: profile.name.trim(),
      kvmd_permit: profile.permit.trim(),
      kra_pin: profile.kraPin.trim().toUpperCase(),
      phone: profile.phone.trim(),
      county: profile.town.trim(),
      physical_location: profile.address.trim(),
      operating_hours: profile.hours.trim(),
      shop_open: Boolean(profile.shopOpen),
      verification_status: profile.verificationStatus,
      verified_on: profile.verifiedOn,
      updated_at: now,
    },
    { onConflict: 'user_id' },
  );

  // Best-effort sync of shared profiles & auth metadata
  if (trimmedOwnerName) {
    const parts = trimmedOwnerName.split(/\s+/).filter(Boolean);
    const firstName = parts[0] ?? '';
    const lastName = parts.slice(1).join(' ');

    void supabase.auth.updateUser({
      data: {
        full_name: trimmedOwnerName,
        ...(firstName ? { first_name: firstName } : {}),
        ...(lastName ? { last_name: lastName } : {}),
      },
    });

    const { error: sharedErr } = await supabase.from('profiles').upsert(
      {
        id: user.id,
        first_name: firstName || null,
        last_name: lastName || null,
        full_name: trimmedOwnerName,
        updated_at: now,
      },
      { onConflict: 'id' },
    );

    if (sharedErr && (sharedErr.code === '42703' || sharedErr.code === 'PGRST204')) {
      await supabase.from('profiles').upsert(
        { id: user.id, full_name: trimmedOwnerName, updated_at: now },
        { onConflict: 'id' },
      );
    }
  }

  if (error) {
    if (isMissingTableError(error)) {
      return { persistedToTable: false };
    }
    throw new AgroChemistDataError(dataServiceMessage(error), error.code);
  }

  return { persistedToTable: true };
}

export async function saveMyAgroChemistSettings(
  settings: AgroChemistSettingsRecord,
): Promise<{ persistedToTable: boolean }> {
  const supabase = createClient();
  if (!supabase) throw new AgroChemistDataError('Supabase is not configured.');

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    throw new AgroChemistDataError('Your session expired. Sign in again to save settings.');
  }

  const { error } = await supabase.from('agro_chemist_settings').upsert(
    {
      user_id: user.id,
      new_order_alerts: settings.newOrderAlerts,
      low_stock_alerts: settings.lowStockAlerts,
      debt_reminders: settings.debtReminders,
      debt_overdue_days: Math.max(1, Math.min(180, Math.round(settings.debtOverdueDays))),
      daily_summary_enabled: settings.dailySummaryEnabled,
      default_delivery_fee_ksh: Math.max(0, Math.round(settings.defaultDeliveryFeeKsh)),
      default_payment_method: settings.defaultPaymentMethod,
      auto_publish_new_products: settings.autoPublishNewProducts,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );

  if (error) {
    if (isMissingTableError(error)) {
      return { persistedToTable: false };
    }
    throw new AgroChemistDataError(dataServiceMessage(error), error.code);
  }

  return { persistedToTable: true };
}
