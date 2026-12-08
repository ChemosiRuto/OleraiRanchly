import { redirect } from 'next/navigation';
import VeterinarianDashboard from '@/components/dashboard/VeterinarianDashboard';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { getVerifiedClaims } from '@/lib/supabase/session';
import { requireDashboardAccess } from '@/lib/dashboardAccess';
import { resolveDashboardFirstName } from '@/lib/userDisplayNameServer';

export const metadata = {
  title: 'Veterinarian dashboard | Olerai Ranchly',
  description: 'Manage your practice, consultations and farmer bookings in one place.',
};

export const dynamic = 'force-dynamic';

export default async function VeterinarianDashboardPage() {
  if (!getSupabasePublicConfig()) redirect('/login?authError=configuration');

  const supabase = await createClient();
  if (!supabase) redirect('/login?authError=configuration');
  const access = await requireDashboardAccess('veterinarian');

  const { claims, error } = await getVerifiedClaims(supabase);
  if (error || !claims) redirect('/login?authError=unauthorized');

  const email = typeof claims.email === 'string' ? claims.email : 'Veterinarian';
  const { firstName, fullName } = await resolveDashboardFirstName(supabase, email, 'veterinarian');
  return (
    <VeterinarianDashboard
      email={email}
      initialFirstName={firstName}
      initialFullName={fullName}
      isPaidActive={access.allowed}
    />
  );
}