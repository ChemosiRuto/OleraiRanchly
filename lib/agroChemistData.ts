import { createClient } from '@/lib/supabase/client';
import { toFarmerMarketplaceListing, type AgroStoreProduct } from '@/lib/agroCommerce';

export class AgroChemistDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AgroChemistDataError';
  }
}

function dataServiceMessage(error: { code?: string } | null | undefined) {
  if (error?.code === 'PGRST205' || error?.code === '42P01') {
    return 'Agro-chemist data is not configured yet. Apply the agro-chemist dashboard migration in Supabase, then try again.';
  }
  if (error?.code === '42501') return 'You do not have permission to access this agro-chemist dashboard.';
  return 'We could not load or save your agro-chemist data. Check your connection and try again.';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function marketplaceServiceMessage(error: { code?: string } | null | undefined) {
  if (error?.code === 'PGRST205' || error?.code === '42P01') {
    return 'The Farmer Marketplace is not configured yet. Apply the marketplace listings migration in Supabase, then try again.';
  }
  if (error?.code === '42501') return 'You do not have permission to publish these shop products.';
  return 'We could not sync your shop products to the Farmer Marketplace. Check your connection and try again.';
}

function isAgroStoreProduct(value: unknown): value is AgroStoreProduct {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    ['Feed', 'Drugs', 'Supplements', 'Equipment'].includes(String(value.category)) &&
    typeof value.sellPrice === 'number' &&
    typeof value.stock === 'number'
  );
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

  if (existingError) throw new AgroChemistDataError(marketplaceServiceMessage(existingError));

  const listings = existing ?? [];
  const publishedIds = new Set<string>();

  for (const product of products) {
    if (!product.publishedOnline) continue;
    if (
      !product.shopName?.trim() ||
      !product.shopPermit?.trim() ||
      !product.shopPhone?.trim() ||
      !product.shopCounty?.trim()
    ) {
      throw new AgroChemistDataError('Complete your shop profile before publishing products to the Farmer Marketplace.');
    }

    const listing = toFarmerMarketplaceListing({ ...product, shopOwnerId: ownerId });
    const attributes = {
      ...listing.attributes,
      agro_product_data: JSON.stringify({ ...product, shopOwnerId: ownerId }),
    };
    const values = {
      category: listing.category,
      title: listing.title,
      description: listing.description,
      price_ksh: listing.priceKsh,
      negotiable: listing.negotiable,
      attributes,
      location_county: listing.locationCounty,
      contact_name: listing.contactName,
      contact_phone: listing.contactPhone,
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
      if (error) throw new AgroChemistDataError(marketplaceServiceMessage(error));
    } else {
      const { error } = await supabase
        .from('marketplace_listings')
        .insert({ ...values, owner_id: ownerId, created_at: new Date().toISOString() });
      if (error) throw new AgroChemistDataError(marketplaceServiceMessage(error));
    }

    publishedIds.add(product.id);
  }

  for (const listing of listings) {
    const productId = listing.attributes?.agro_product_id;
    if (typeof productId !== 'string' || publishedIds.has(productId)) continue;
    const { error } = await supabase
      .from('marketplace_listings')
      .update({ status: 'Hidden', updated_at: new Date().toISOString() })
      .eq('id', listing.id)
      .eq('owner_id', ownerId);
    if (error) throw new AgroChemistDataError(marketplaceServiceMessage(error));
  }
}

export async function loadMyAgroChemistDashboardState(): Promise<Record<string, unknown> | null> {
  const supabase = createClient();
  if (!supabase) throw new AgroChemistDataError('Supabase is not configured.');

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) throw new AgroChemistDataError('Your session expired. Sign in again to view your shop data.');

  const { data, error } = await supabase
    .from('agro_chemist_dashboard_state')
    .select('state')
    .eq('owner_id', user.id)
    .maybeSingle();

  if (error) throw new AgroChemistDataError(dataServiceMessage(error));
  if (!data) return null;
  if (!isRecord(data.state)) throw new AgroChemistDataError('Your saved shop data is invalid. Contact support before changing it.');
  return data.state;
}

export async function saveMyAgroChemistDashboardState(state: Record<string, unknown>): Promise<void> {
  const supabase = createClient();
  if (!supabase) throw new AgroChemistDataError('Supabase is not configured.');

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) throw new AgroChemistDataError('Your session expired. Sign in again before saving shop data.');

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

  if (error) throw new AgroChemistDataError(dataServiceMessage(error));
  await syncMyMarketplaceProducts(supabase, user.id, products);
}
