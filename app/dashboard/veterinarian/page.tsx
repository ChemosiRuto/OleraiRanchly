import { redirect } from 'next/navigation';
import VeterinarianDashboard from '@/components/dashboard/VeterinarianDashboard';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { requireDashboardAccess } from '@/lib/dashboardAccess';

export const metadata = {
  title: 'Veterinarian dashboard | Olerai Ranchly',
  description: 'Manage your practice, consultations and farmer bookings in one place.',
};

export const dynamic = 'force-dynamic';

export default async function VeterinarianDashboardPage() {
  if (!getSupabasePublicConfig()) redirect('/login?authError=configuration');

  const supabase = await createClient();
  if (!supabase) redirect('/login?authError=configuration');
  await requireDashboardAccess('veterinarian');

  const { data: claims, error } = await supabase.auth.getClaims();
  if (error || !claims) redirect('/login?authError=unauthorized');

  const email = typeof claims.claims.email === 'string' ? claims.claims.email : 'Veterinarian';
  return <VeterinarianDashboard email={email} />;
}