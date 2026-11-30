import { getCloudflareContext } from "@opennextjs/cloudflare";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatsDashboard } from "@/components/stats/stats-dashboard";
import { requireAdmin } from "@/lib/auth/session";
import { trafficConfigured } from "@/lib/stats/web-analytics";

export const metadata = { title: "Статистик" };

/** Site and club statistics (moved here from the dashboard; drawn in the browser from JSON). */
export default async function AdminStatsPage() {
  await requireAdmin();
  const { env } = await getCloudflareContext({ async: true });
  return (
    <>
      <AdminPageHeader
        title="Статистик"
        description="Сайтын зочид, бүртгэл, өргөдөл, сайн дурын цаг — сонгосон хугацаагаар."
      />
      <StatsDashboard traffic={trafficConfigured(env)} />
    </>
  );
}
