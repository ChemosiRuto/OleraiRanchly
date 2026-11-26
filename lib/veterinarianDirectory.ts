import { createClient } from '@/lib/supabase/client';

export type VeterinarianProfile = {
  ownerId: string;
  fullName: string;
  professionalTitle: string;
  specialty: string;
  county: string;
  serviceArea: string;
  phone: string;
  availability: string;
  isAvailable: boolean;
  updatedAt: string;
};

export type VeterinarianProfileInput = Omit<VeterinarianProfile, 'ownerId' | 'updatedAt'>;

type VeterinarianProfileRow = {
  owner_id: string;
  full_name: string;
  professional_title: string;
  specialty: string;
  county: string;
  service_area: string;
  contact_phone: string;
  availability: string;
  is_available: boolean;
  updated_at: string;
};

export class VeterinarianDirectoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VeterinarianDirectoryError';
  }
}

function directoryErrorMessage(error: { code?: string } | null | undefined) {
  if (error?.code === 'PGRST205' || error?.code === '42P01') {
    return 'The veterinarian directory is not configured yet. Apply the veterinarian directory migration in Supabase, then try again.';
  }
  if (error?.code === '42501') {
    return 'Your account does not have permission to publish this veterinarian profile. Confirm veterinarian dashboard access, then try again.';
  }
  if (error?.code === '23514') return 'Check the profile fields and try again.';
  return 'We could not load or save veterinarian availability. Please try again.';
}

function toVeterinarianProfile(row: VeterinarianProfileRow): VeterinarianProfile {
  return {
    ownerId: row.owner_id,
    fullName: row.full_name,
    professionalTitle: row.professional_title,
    specialty: row.specialty,
    county: row.county,
    serviceArea: row.service_area,
    phone: row.contact_phone,
    availability: row.availability,
    isAvailable: row.is_available,
    updatedAt: row.updated_at,
  };
}

async function getAuthenticatedUser() {
  const supabase = createClient();
  if (!supabase) throw new VeterinarianDirectoryError('Supabase is not configured.');

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    throw new VeterinarianDirectoryError('Your session expired. Sign in again to manage veterinarian availability.');
  }

  return { supabase, user };
}

export async function loadAvailableVeterinarians(): Promise<VeterinarianProfile[]> {
  const supabase = createClient();
  if (!supabase) throw new VeterinarianDirectoryError('Supabase is not configured.');

  const { data, error } = await supabase
    .from('veterinarian_profiles')
    .select('*')
    .eq('is_available', true)
    .order('county')
    .order('full_name');

  if (error) throw new VeterinarianDirectoryError(directoryErrorMessage(error));
  return (data as unknown as VeterinarianProfileRow[]).map(toVeterinarianProfile);
}

export async function loadMyVeterinarianProfile(): Promise<VeterinarianProfile | null> {
  const { supabase, user } = await getAuthenticatedUser();
  const { data, error } = await supabase
    .from('veterinarian_profiles')
    .select('*')
    .eq('owner_id', user.id)
    .maybeSingle();

  if (error) throw new VeterinarianDirectoryError(directoryErrorMessage(error));
  return data ? toVeterinarianProfile(data as unknown as VeterinarianProfileRow) : null;
}

export async function saveMyVeterinarianProfile(input: VeterinarianProfileInput): Promise<VeterinarianProfile> {
  const { supabase, user } = await getAuthenticatedUser();
  const profile = {
    owner_id: user.id,
    full_name: input.fullName.trim(),
    professional_title: input.professionalTitle.trim(),
    specialty: input.specialty.trim(),
    county: input.county.trim(),
    service_area: input.serviceArea.trim(),
    contact_phone: input.phone.trim(),
    availability: input.availability.trim(),
    is_available: input.isAvailable,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('veterinarian_profiles')
    .upsert(profile, { onConflict: 'owner_id' })
    .select('*')
    .single();

  if (error) throw new VeterinarianDirectoryError(directoryErrorMessage(error));
  return toVeterinarianProfile(data as unknown as VeterinarianProfileRow);
}
