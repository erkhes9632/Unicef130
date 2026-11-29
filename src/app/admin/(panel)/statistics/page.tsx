import { AdminPageHeader } from "@/components/admin/page-header";
import { StatsDashboard } from "@/components/stats/stats-dashboard";
import { requireAdmin } from "@/lib/auth/session";

export const metadata = { title: "Статистик" };

/** Site and club statistics (moved here from the dashboard; drawn in the browser from JSON). */
export default async function AdminStatsPage() {
  await requireAdmin();
  return (
    <>
      <AdminPageHeader
        title="Статистик"
        description="Сайтын зочид, бүртгэл, өргөдөл, сайн дурын цаг — сонгосон хугацаагаар."
      />
      <StatsDashboard />
    </>
  );
}
