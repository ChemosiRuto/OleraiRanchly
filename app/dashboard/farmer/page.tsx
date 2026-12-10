import FarmerDashboard from '@/components/dashboard/FarmerDashboard';
import { loadDashboardPageContext } from '@/lib/dashboardAccess';

export const metadata = {
  title: 'Farmer dashboard | Olerai Ranchly',
  description: 'Manage your herd, farm tasks, marketplace, and services in one place.',
};

export const dynamic = 'force-dynamic';

export default async function FarmerDashboardPage() {
  const { email, firstName, fullName } = await loadDashboardPageContext('farmer');
  return <FarmerDashboard email={email} initialFirstName={firstName} initialFullName={fullName} />;
}
