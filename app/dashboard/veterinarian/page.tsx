import VeterinarianDashboard from '@/components/dashboard/VeterinarianDashboard';
import { loadDashboardPageContext } from '@/lib/dashboardAccess';

export const metadata = {
  title: 'Veterinarian dashboard | Olerai Ranchly',
  description: 'Manage your practice, consultations and farmer bookings in one place.',
};

export const dynamic = 'force-dynamic';

export default async function VeterinarianDashboardPage() {
  const { access, email, firstName, fullName } = await loadDashboardPageContext('veterinarian');
  return (
    <VeterinarianDashboard
      email={email}
      initialFirstName={firstName}
      initialFullName={fullName}
      isPaidActive={access.allowed}
    />
  );
}
