import "server-only";
import { revalidatePublic } from "@/lib/admin/revalidate";
import { logger } from "@/lib/logger";
import { getOpenPeriodCapacity } from "./data";
import { capacityRefresh } from "./logic";

/**
 * After an application is added, removed or changes status: the cached /join page shows the
 * places left of the open period, and a full period (when full → close) hides the site-wide
 * banner. Periods without a capacity show neither, so nothing is refreshed for them.
 * `changed`: how many applications the change touched (bulk status changes).
 */
export async function refreshRecruitmentPages(changed = 1) {
  try {
    const open = await getOpenPeriodCapacity();
    const scope = capacityRefresh(open, changed);
    if (scope === "all") revalidatePublic();
    else if (scope === "join") revalidatePublic("applications");
  } catch (err) {
    logger.warn("recruitment", "public refresh after an application change failed", err);
  }
}
