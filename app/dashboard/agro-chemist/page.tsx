import AgroChemistDashboard from '@/components/dashboard/AgroChemistDashboard';
import { loadDashboardPageContext } from '@/lib/dashboardAccess';

export const metadata = {
  title: 'Agro-Vet dashboard | Olerai Ranchly',
  description: 'Showcase products, manage inquiries and reach nearby farmers.',
};

export const dynamic = 'force-dynamic';

export default async function AgroChemistDashboardPage() {
  const { email, firstName, fullName } = await loadDashboardPageContext('agro-chemist');
  return <AgroChemistDashboard email={email} initialFirstName={firstName} initialFullName={fullName} />;
}
