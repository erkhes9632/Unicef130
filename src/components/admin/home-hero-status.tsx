import { Pin, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { unpinNews } from "@/app/admin/(panel)/news/actions";
import type { HomeHeroStatus } from "@/lib/news/hero-status";
import { UnpinButton } from "./unpin-button";

/**
 * «Нүүрэнд одоо харагдаж байгаа»: the post in the home page hero and why (pinned / newest),
 * with one click to cancel a pin. Shown on the dashboard and the news list.
 */
export function HomeHeroStatusCard({ status }: { status: HomeHeroStatus }) {
  const { current, otherPins } = status;
  const pinned = current?.reason === "pinned";
  return (
    <section
      aria-labelledby="home-hero-status"
      className="mb-6 space-y-3 rounded-lg bg-card p-4 ring-1 ring-border"
    >
      <h2 id="home-hero-status" className="sr-only">
        Нүүрний гол мэдээ
      </h2>
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-semibold">Нүүрэнд одоо харагдаж байгаа: </span>
          {current ? (
            <>
              <Link
                href={`/admin/news/${current.id}`}
                className="font-semibold text-link hover:underline"
                data-hero-status={current.slug}
              >
                {current.title}
              </Link>{" "}
              <span className="text-muted-foreground">
                ({pinned ? "тогтоосон" : "хамгийн шинэ"})
              </span>
            </>
          ) : (
            <span className="text-muted-foreground">
              нүүр зурагтай нийтлэгдсэн мэдээ алга (нүүрэнд товч текст гарна)
            </span>
          )}
        </p>
        {current && pinned && <UnpinButton action={unpinNews.bind(null, current.id)} />}
      </div>
      {pinned && (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Pin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Энэ мэдээ нүүрэнд тогтоогдсон тул шинэ мэдээ нийтлэхэд нүүр солигдохгүй. Цуцалбал нүүр
          зурагтай хамгийн шинэ мэдээ автоматаар гарна.
        </p>
      )}
      {otherPins.length > 0 && (
        <div className="flex items-start gap-2 rounded-xl bg-warning-soft p-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <div className="min-w-0 space-y-2">
            <p>
              Өөр {otherPins.length} мэдээ «Нүүрэнд тогтоох» чагттай боловч одоо нүүрэнд харагдахгүй
              байна (ноорог, зураггүй эсвэл өөр мэдээг сүүлд тогтоосон). Шаардлагагүй бол цуцлаарай:
            </p>
            <ul className="space-y-2">
              {otherPins.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-2">
                  <Link href={`/admin/news/${p.id}`} className="font-semibold hover:underline">
                    {p.title}
                  </Link>
                  <UnpinButton action={unpinNews.bind(null, p.id)} label="Цуцлах" />
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
