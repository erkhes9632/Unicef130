import { getCloudflareContext } from "@opennextjs/cloudflare";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminShell } from "@/components/admin/admin-sidebar";
import { CommandPalette } from "@/components/admin/command-palette";
import { SavedToast } from "@/components/admin/saved-toast";
import { UnsavedChangesGuard } from "@/components/admin/unsaved-changes-guard";
import { AccountMenu } from "@/components/auth/account-menu";
import { SIGN_IN_PATH } from "@/lib/auth/roles";
import { getAdminAccess } from "@/lib/auth/session";
import { logger } from "@/lib/logger";

const accountLabels = {
  signIn: "Нэвтрэх",
  admin: "Админ",
  me: "Миний хэсэг",
  application: "Өргөдөл",
};

/** Sidebar badges: new applications and news drafts (two indexed counts, one D1 batch). */
async function sidebarCounts() {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const [apps, drafts] = await env.DB.batch<{ n: number }>([
      env.DB.prepare(`SELECT count(*) n FROM applications WHERE status = 'new'`),
      env.DB.prepare(`SELECT count(*) n FROM news WHERE status = 'draft'`),
    ]);
    return {
      applications: Number(apps?.results[0]?.n ?? 0),
      drafts: Number(drafts?.results[0]?.n ?? 0),
    };
  } catch (err) {
    logger.error("admin", "sidebar counts failed", err);
    return { applications: 0, drafts: 0 };
  }
}

/**
 * Protected admin shell. Every page below is server-checked here AND in each Server Action.
 * A signed-in non-admin gets an explanation instead of the panel (the pages never render).
 */
export default async function AdminPanelLayout({ children }: LayoutProps<"/admin">) {
  const access = await getAdminAccess();
  if (access.status === "signed-out") redirect(SIGN_IN_PATH);
  if (access.status === "forbidden") return <AdminForbidden user={access.user} />;
  const { user } = access;
  const [counts, jar] = await Promise.all([sidebarCounts(), cookies()]);
  const saved = jar.get("sidebar_state")?.value;

  return (
    <AdminShell
      defaultOpen={saved === undefined ? undefined : saved === "true"}
      counts={counts}
      role={user.name ? `${user.name} · Админ` : "Админ"}
      email={user.email}
      search={<CommandPalette />}
      account={<AccountMenu labels={accountLabels} compact />}
      mobileAccount={<AccountMenu labels={accountLabels} compact />}
    >
      <UnsavedChangesGuard />
      <Suspense>
        <SavedToast />
      </Suspense>
      <main id="main" className="flex-1 px-4 py-6 sm:px-6 lg:px-9 lg:pt-7 lg:pb-10">
        {children}
      </main>
    </AdminShell>
  );
}
