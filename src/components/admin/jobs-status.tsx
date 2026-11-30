import { CheckCircle2, TriangleAlert } from "lucide-react";
import { formatDate } from "@/lib/dates/format";
import { CLOCK_STALE_MS, type JobsState } from "@/lib/jobs/state";

const when = (t: number) => `${formatDate("mn", t, "long")}, ${formatDate("mn", t, "time")}`;

/**
 * Automatic jobs (Worker cron, lib/jobs/scheduled.ts): when they last ran. Read-only; shown on
 * the settings page so an admin can tell the automation works without a developer.
 */
export function JobsStatus({ jobs, now }: { jobs: JobsState; now: number }) {
  const clock = jobs.clock;
  const clockOk = !!clock && clock.ok && now - clock.lastRunAt < CLOCK_STALE_MS;
  const retention = jobs.retention;
  const rows = [
    {
      ok: clockOk,
      title: "Цагаас хамаарах шинэчлэл (минут тутам)",
      body: clock
        ? `Сүүлд: ${when(clock.lastRunAt)}${clock.error ? ` — алдаа: ${clock.error}` : ""}. ` +
          (clock.lastChangeAt
            ? `Сүүлд ${when(clock.lastChangeAt)}-д ${clock.lastRefreshed} хуудсыг шинэчилсэн (товлосон мэдээ, өнгөрсөн арга хэмжээ, элсэлт нээгдэх/хаагдах).`
            : "Товлосон мэдээ гарах, арга хэмжээ өнгөрөх, элсэлт нээгдэх/хаагдахад сайт өөрөө шинэчлэгдэнэ.")
        : "Хараахан ажиллаагүй байна (шинэ хувилбар байршуулсны дараа нэг минутын дотор эхэлнэ).",
    },
    {
      ok: !!retention && retention.ok,
      title: "Өдөр тутмын цэвэрлэгээ (03:00)",
      body: retention
        ? `Сүүлд: ${when(retention.lastRunAt)}. Хадгалах хугацаа дууссан ${retention.deleted} тэнцээгүй өргөдлийг устгасан.${retention.error ? ` Алдаа: ${retention.error}` : ""}`
        : "Хараахан ажиллаагүй байна (өдөр бүр 03:00-с хойш нэг удаа).",
    },
  ];
  return (
    <section
      aria-labelledby="jobs-status"
      className="mb-6 rounded-lg bg-card p-4 ring-1 ring-border"
    >
      <h2 id="jobs-status" className="font-bold">
        Автомат ажлууд
      </h2>
      <ul className="mt-3 space-y-3">
        {rows.map((r) => (
          <li key={r.title} className="flex items-start gap-2 text-sm">
            {r.ok ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            ) : (
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            )}
            <span>
              <span className="font-semibold">{r.title}</span>
              <span className="sr-only">{r.ok ? " (ажиллаж байна)" : " (анхаарах)"}</span>
              <span className="block text-muted-foreground">{r.body}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
