/**
 * Last runs of the Worker's cron job (settings row `jobs`, written by lib/jobs/scheduled.ts,
 * shown in admin → Тохиргоо). Not an admin setting: never edited by hand.
 */
export const JOBS_KEY = "jobs";

export type ClockRun = {
  lastRunAt: number;
  ok: boolean;
  /** Last time the clock changed public pages, and how many pages (mn + en) were refreshed. */
  lastChangeAt: number | null;
  lastRefreshed: number;
  error: string | null;
};

export type RetentionRun = {
  lastRunAt: number;
  /** Ulaanbaatar date (YYYY-MM-DD) of the last successful daily clean-up. */
  lastDay: string | null;
  ok: boolean;
  deleted: number;
  error: string | null;
};

export type JobsState = { clock?: ClockRun; retention?: RetentionRun };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

export function parseJobs(value: unknown): JobsState {
  if (!isObj(value)) return {};
  const out: JobsState = {};
  const c = value.clock;
  if (isObj(c) && typeof c.lastRunAt === "number")
    out.clock = {
      lastRunAt: c.lastRunAt,
      ok: c.ok === true,
      lastChangeAt: typeof c.lastChangeAt === "number" ? c.lastChangeAt : null,
      lastRefreshed: typeof c.lastRefreshed === "number" ? c.lastRefreshed : 0,
      error: typeof c.error === "string" ? c.error : null,
    };
  const r = value.retention;
  if (isObj(r) && typeof r.lastRunAt === "number")
    out.retention = {
      lastRunAt: r.lastRunAt,
      lastDay: typeof r.lastDay === "string" ? r.lastDay : null,
      ok: r.ok === true,
      deleted: typeof r.deleted === "number" ? r.deleted : 0,
      error: typeof r.error === "string" ? r.error : null,
    };
  return out;
}

/** A cron that has not run for this long is reported as not working. */
export const CLOCK_STALE_MS = 10 * 60_000;
