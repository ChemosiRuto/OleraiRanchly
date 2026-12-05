import { createClient } from '@/lib/supabase/client';

export type FarmerNotificationsSettings = {
  vaccination: boolean;
  market: boolean;
  report: boolean;
  weather: boolean;
};

export type FarmerUnitsSettings = {
  milk: string;
  weight: string;
};

export type FarmerAppearanceSettings = {
  density: 'Comfortable' | 'Compact';
  reduceMotion: boolean;
};

export type FarmerPrivacySettings = {
  publicProfile: boolean;
  shareAggregate: boolean;
};

export type FarmerProfileData = {
  fullName: string;
  phone: string;
  farmName: string;
  farmLocation: string;
  primarySpecies: string;
  farmType: 'Ranch' | 'Small-scale';
  bio: string;
  photoDataUrl: string | null;
  farmAcreage: string;
  paddockCount: string;
  farmingExperience: string;
  farmDescription: string;
};

export type MilkChartPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

export type FarmerSettingsData = {
  notifications: FarmerNotificationsSettings;
  language: string;
  currency: string;
  units: FarmerUnitsSettings;
  appearance: FarmerAppearanceSettings;
  privacy: FarmerPrivacySettings;
  dataSharing: boolean;
  milkChartPeriod: MilkChartPeriod;
};

export const DEFAULT_FARMER_SETTINGS: FarmerSettingsData = {
  notifications: {
    vaccination: true,
    market: true,
    report: true,
    weather: false,
  },
  language: 'English',
  currency: 'KSh',
  units: {
    milk: 'Litres',
    weight: 'Kilograms (kg)',
  },
  appearance: {
    density: 'Comfortable',
    reduceMotion: false,
  },
  privacy: {
    publicProfile: true,
    shareAggregate: false,
  },
  dataSharing: true,
  milkChartPeriod: 'daily',
};

export class FarmerAccountError extends Error {
  code?: string;
  isMissingSchema: boolean;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'FarmerAccountError';
    this.code = code;
    this.isMissingSchema = code === 'PGRST205' || code === '42P01';
  }
}

type FarmerProfileRow = {
  user_id: string;
  full_name: string;
  phone: string;
  farm_name: string;
  farm_location: string;
  primary_species: string;
  farm_type: 'Ranch' | 'Small-scale';
  bio: string;
  photo_data_url: string | null;
  farm_acreage: string;
  paddock_count: string;
  farming_experience: string;
  farm_description: string;
};

type FarmerSettingsRow = {
  user_id: string;
  notifications: Partial<FarmerNotificationsSettings> | null;
  language: string;
  currency: string;
  units: Partial<FarmerUnitsSettings> | null;
  appearance: Partial<FarmerAppearanceSettings> | null;
  privacy: Partial<FarmerPrivacySettings> | null;
  data_sharing: boolean;
  milk_chart_period?: string | null;
};

function requireSupabase() {
  const supabase = createClient();
  if (!supabase) {
    throw new FarmerAccountError(
      'Supabase is not configured. Check NEXT_PUBLIC_SUPABASE_URL and key in .env.local.',
      'CONFIG_MISSING',
    );
  }
  return supabase;
}

function toAccountError(
  error: { message?: string; code?: string },
  fallback: string,
): FarmerAccountError {
  if (error.code === 'PGRST205' || error.code === '42P01') {
    return new FarmerAccountError(
      'Profile and settings tables are not created in Supabase yet. Run the SQL migration in your Supabase SQL Editor to enable live saving.',
      error.code,
    );
  }
  return new FarmerAccountError(error.message || fallback, error.code);
}

function defaultNameFromEmail(email: string): string {
  return email.split('@')[0]?.replace(/[._-]/g, ' ').trim() || 'Farmer';
}

function extractNameFromUserMeta(meta: Record<string, unknown> | undefined): string {
  if (!meta) return '';
  const full = typeof meta.full_name === 'string' ? meta.full_name.trim() : '';
  if (full) return full;
  const first = typeof meta.first_name === 'string' ? meta.first_name.trim() : '';
  const last = typeof meta.last_name === 'string' ? meta.last_name.trim() : '';
  return [first, last].filter(Boolean).join(' ').trim();
}

export async function loadFarmerAccountFromSupabase(emailFallback: string): Promise<{
  profile: FarmerProfileData | null;
  settings: FarmerSettingsData | null;
  metadataFullName: string;
}> {
  const supabase = requireSupabase();
  const { data: userRes, error: userErr } = await supabase.auth.getUser();
  if (userErr) throw new FarmerAccountError(userErr.message, userErr.code);

  const user = userRes.user;
  if (!user) {
    return { profile: null, settings: null, metadataFullName: '' };
  }

  const metadataFullName = extractNameFromUserMeta(
    user.user_metadata as Record<string, unknown> | undefined,
  );

  const [profileRes, settingsRes, sharedProfileRes] = await Promise.all([
    supabase.from('farmer_profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('farmer_settings').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('profiles').select('first_name, last_name, full_name').eq('id', user.id).maybeSingle(),
  ]);

  const firstError = profileRes.error || settingsRes.error;
  if (firstError) {
    throw toAccountError(firstError, 'Could not load your profile and settings from Supabase.');
  }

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

  const pRow = (profileRes.data ?? null) as FarmerProfileRow | null;
  const sRow = (settingsRes.data ?? null) as FarmerSettingsRow | null;

  const profile: FarmerProfileData | null = pRow
    ? {
        fullName: pRow.full_name || resolvedMetadataFullName || defaultNameFromEmail(emailFallback),
        phone: pRow.phone || '',
        farmName: pRow.farm_name || '',
        farmLocation: pRow.farm_location || '',
        primarySpecies: pRow.primary_species || 'Cattle',
        farmType: pRow.farm_type === 'Small-scale' ? 'Small-scale' : 'Ranch',
        bio: pRow.bio || '',
        photoDataUrl: pRow.photo_data_url ?? null,
        farmAcreage: pRow.farm_acreage || '',
        paddockCount: pRow.paddock_count || '',
        farmingExperience: pRow.farming_experience || '',
        farmDescription: pRow.farm_description || '',
      }
    : null;

  const settings: FarmerSettingsData | null = sRow
    ? {
        notifications: {
          vaccination: sRow.notifications?.vaccination ?? DEFAULT_FARMER_SETTINGS.notifications.vaccination,
          market: sRow.notifications?.market ?? DEFAULT_FARMER_SETTINGS.notifications.market,
          report: sRow.notifications?.report ?? DEFAULT_FARMER_SETTINGS.notifications.report,
          weather: sRow.notifications?.weather ?? DEFAULT_FARMER_SETTINGS.notifications.weather,
        },
        language: sRow.language || DEFAULT_FARMER_SETTINGS.language,
        currency: sRow.currency || DEFAULT_FARMER_SETTINGS.currency,
        units: {
          milk: sRow.units?.milk || DEFAULT_FARMER_SETTINGS.units.milk,
          weight: sRow.units?.weight || DEFAULT_FARMER_SETTINGS.units.weight,
        },
        appearance: {
          density: sRow.appearance?.density === 'Compact' ? 'Compact' : 'Comfortable',
          reduceMotion: Boolean(sRow.appearance?.reduceMotion),
        },
        privacy: {
          publicProfile: sRow.privacy?.publicProfile ?? DEFAULT_FARMER_SETTINGS.privacy.publicProfile,
          shareAggregate: sRow.privacy?.shareAggregate ?? DEFAULT_FARMER_SETTINGS.privacy.shareAggregate,
        },
        dataSharing:
          typeof sRow.data_sharing === 'boolean'
            ? sRow.data_sharing
            : DEFAULT_FARMER_SETTINGS.dataSharing,
        milkChartPeriod:
          sRow.milk_chart_period === 'weekly' ||
          sRow.milk_chart_period === 'monthly' ||
          sRow.milk_chart_period === 'yearly'
            ? sRow.milk_chart_period
            : 'daily',
      }
    : null;

  return { profile, settings, metadataFullName: resolvedMetadataFullName };
}

export async function saveFarmerProfileToSupabase(profile: FarmerProfileData): Promise<void> {
  const supabase = requireSupabase();
  const { data: userRes, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userRes.user) {
    throw new FarmerAccountError('Please sign in again to save your profile.');
  }

  const user = userRes.user;
  const trimmedName = profile.fullName.trim();
  const now = new Date().toISOString();

  const { error } = await supabase.from('farmer_profiles').upsert(
    {
      user_id: user.id,
      full_name: trimmedName,
      phone: profile.phone.trim(),
      farm_name: profile.farmName.trim(),
      farm_location: profile.farmLocation.trim(),
      primary_species: profile.primarySpecies,
      farm_type: profile.farmType,
      bio: profile.bio.trim(),
      photo_data_url: profile.photoDataUrl,
      farm_acreage: profile.farmAcreage.trim(),
      paddock_count: profile.paddockCount.trim(),
      farming_experience: profile.farmingExperience.trim(),
      farm_description: profile.farmDescription.trim(),
      updated_at: now,
    },
    { onConflict: 'user_id' },
  );

  if (error) {
    throw toAccountError(error, 'Could not save your profile to Supabase.');
  }

  // Also keep shared public.profiles & auth user_metadata name in sync (best-effort)
  if (trimmedName) {
    const parts = trimmedName.split(/\s+/).filter(Boolean);
    const firstName = parts[0] ?? '';
    const lastName = parts.slice(1).join(' ');

    void supabase.auth.updateUser({
      data: {
        full_name: trimmedName,
        ...(firstName ? { first_name: firstName } : {}),
        ...(lastName ? { last_name: lastName } : {}),
      },
    });

    const { error: sharedProfileErr } = await supabase.from('profiles').upsert(
      {
        id: user.id,
        first_name: firstName || null,
        last_name: lastName || null,
        full_name: trimmedName,
        updated_at: now,
      },
      { onConflict: 'id' },
    );

    if (sharedProfileErr && (sharedProfileErr.code === '42703' || sharedProfileErr.code === 'PGRST204')) {
      await supabase.from('profiles').upsert(
        {
          id: user.id,
          full_name: trimmedName,
          updated_at: now,
        },
        { onConflict: 'id' },
      );
    }
  }
}

export async function saveFarmerProfilePhotoToSupabase(
  photoDataUrl: string | null,
  fallbackProfile: FarmerProfileData,
): Promise<void> {
  await saveFarmerProfileToSupabase({
    ...fallbackProfile,
    photoDataUrl,
  });
}

export async function saveFarmerSettingsToSupabase(settings: FarmerSettingsData): Promise<void> {
  const supabase = requireSupabase();
  const { data: userRes, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userRes.user) {
    throw new FarmerAccountError('Please sign in again to save your settings.');
  }

  const now = new Date().toISOString();
  const basePayload = {
    user_id: userRes.user.id,
    notifications: settings.notifications,
    language: settings.language,
    currency: settings.currency,
    units: settings.units,
    appearance: settings.appearance,
    privacy: settings.privacy,
    data_sharing: settings.dataSharing,
    updated_at: now,
  };

  const { error } = await supabase.from('farmer_settings').upsert(
    {
      ...basePayload,
      milk_chart_period: settings.milkChartPeriod,
    },
    { onConflict: 'user_id' },
  );

  if (error && (error.code === '42703' || error.code === 'PGRST204')) {
    const { error: fallbackErr } = await supabase
      .from('farmer_settings')
      .upsert(basePayload, { onConflict: 'user_id' });
    if (fallbackErr) {
      throw toAccountError(fallbackErr, 'Could not save your settings to Supabase.');
    }
    return;
  }

  if (error) {
    throw toAccountError(error, 'Could not save your settings to Supabase.');
  }
}

export async function saveFarmerMilkPeriodToSupabase(period: MilkChartPeriod): Promise<void> {
  const supabase = createClient();
  if (!supabase) return;
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) return;

  await supabase.from('farmer_settings').upsert(
    {
      user_id: userRes.user.id,
      milk_chart_period: period,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
}

export function compressFarmerPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Invalid image file.'));
        return;
      }
      const img = new window.Image();
      img.onerror = () => reject(new Error('Could not decode image.'));
      img.onload = () => {
        const maxSide = 360;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
