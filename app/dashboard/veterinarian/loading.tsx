import WorkspaceLoadingScreen from '@/components/ui/WorkspaceLoadingScreen';

export default function VeterinarianDashboardLoading() {
  return (
    <WorkspaceLoadingScreen
      title="Opening Veterinarian Overview…"
      subtitle="Loading your patients, bookings, and schedule"
    />
  );
}
