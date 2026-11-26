import { redirect } from 'next/navigation';
import AgroChemistDashboard from '@/components/dashboard/AgroChemistDashboard';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { requireDashboardAccess } from '@/lib/dashboardAccess';

export const metadata = {
  title: 'Agro-chemist dashboard | Olerai Ranchly',
  description: 'Showcase products, manage inquiries and reach nearby farmers.',
};

export const dynamic = 'force-dynamic';

export default async function AgroChemistDashboardPage() {
  if (!getSupabasePublicConfig()) redirect('/login?authError=configuration');

  const supabase = await createClient();
  if (!supabase) redirect('/login?authError=configuration');
  await requireDashboardAccess('agro-chemist');

  const { data: claims, error } = await supabase.auth.getClaims();
  if (error || !claims) redirect('/login?authError=unauthorized');

  const email = typeof claims.claims.email === 'string' ? claims.claims.email : 'Agro-chemist';
  return <AgroChemistDashboard email={email} />;
}