import { redirect } from 'next/navigation';
import FarmerDashboard from '@/components/dashboard/FarmerDashboard';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { getVerifiedClaims } from '@/lib/supabase/session';
import { requireDashboardAccess } from '@/lib/dashboardAccess';
import { resolveDashboardFirstName } from '@/lib/userDisplayNameServer';

export const metadata = {
  title: 'Farmer dashboard | Olerai Ranchly',
  description: 'Manage your herd, farm tasks, marketplace, and services in one place.',
};

export const dynamic = 'force-dynamic';

export default async function FarmerDashboardPage() {
  if (!getSupabasePublicConfig()) redirect('/login?authError=configuration');

  const supabase = await createClient();
  if (!supabase) redirect('/login?authError=configuration');
  await requireDashboardAccess('farmer');

  const { claims, error } = await getVerifiedClaims(supabase);
  if (error || !claims) redirect('/login?authError=unauthorized');

  const email = typeof claims.email === 'string' ? claims.email : 'Farmer';
  const { firstName, fullName } = await resolveDashboardFirstName(supabase, email, 'farmer');
  return <FarmerDashboard email={email} initialFirstName={firstName} initialFullName={fullName} />;
}
