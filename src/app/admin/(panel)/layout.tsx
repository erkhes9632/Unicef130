import { getCloudflareContext } from "@opennextjs/cloudflare";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminShell } from "@/components/admin/admin-sidebar";
import { CommandPalette } from "@/components/admin/command-palette";
import { SavedToast } from "@/components/admin/saved-toast";
import { UnsavedChangesGuard } from "@/components/admin/unsaved-changes-guard";
import { SIGN_IN_PATH } from "@/lib/auth/roles";
import { getAdminAccess } from "@/lib/auth/session";
import { logger } from "@/lib/logger";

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
    <>
      {saved === undefined && (
        // First visit on a tablet (768–1279 px): store "collapsed" and reload before anything is
        // painted, so the panel never renders wide and then jumps (CLS 0.18 at 1024 px).
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(!/(?:^|;\\s*)sidebar_state=/.test(document.cookie)&&innerWidth>=768&&innerWidth<1280){document.cookie="sidebar_state=false; path=/; max-age=31536000";location.reload()}}catch(e){}`,
          }}
        />
      )}
      <AdminShell
        defaultOpen={saved === undefined ? undefined : saved === "true"}
        counts={counts}
        name={user.name}
        email={user.email}
        search={<CommandPalette />}
      >
        <UnsavedChangesGuard />
        <Suspense>
          <SavedToast />
        </Suspense>
        <main id="main" className="flex-1 px-4 py-6 sm:px-6 lg:px-9 lg:pt-7 lg:pb-10">
          {children}
        </main>
      </AdminShell>
    </>
  );
}
