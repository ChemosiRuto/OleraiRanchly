import WorkspaceLoadingScreen from '@/components/ui/WorkspaceLoadingScreen';

export default function FarmerDashboardLoading() {
  return (
    <WorkspaceLoadingScreen
      title="Opening Farmer Overview…"
      subtitle="Loading your herd, yields, and marketplace"
    />
  );
}
