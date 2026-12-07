import { redirect } from 'next/navigation';
import AgroChemistDashboard from '@/components/dashboard/AgroChemistDashboard';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { getVerifiedClaims } from '@/lib/supabase/session';
import { requireDashboardAccess } from '@/lib/dashboardAccess';
import { resolveDashboardFirstName } from '@/lib/userDisplayNameServer';

export const metadata = {
  title: 'Agro-Vet dashboard | Olerai Ranchly',
  description: 'Showcase products, manage inquiries and reach nearby farmers.',
};

export const dynamic = 'force-dynamic';

export default async function AgroChemistDashboardPage() {
  if (!getSupabasePublicConfig()) redirect('/login?authError=configuration');

  const supabase = await createClient();
  if (!supabase) redirect('/login?authError=configuration');
  await requireDashboardAccess('agro-chemist');

  const { claims, error } = await getVerifiedClaims(supabase);
  if (error || !claims) redirect('/login?authError=unauthorized');

  const email = typeof claims.email === 'string' ? claims.email : 'Agro-Vet';
  const { firstName, fullName } = await resolveDashboardFirstName(supabase, email, 'agro-chemist');
  return <AgroChemistDashboard email={email} initialFirstName={firstName} initialFullName={fullName} />;
}