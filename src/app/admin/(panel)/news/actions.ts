"use server";

import { and, eq, ne } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { news } from "@/db/schema";
import { actionError, fd, validationError, type ActionState } from "@/lib/admin/action-state";
import { diffFields, logActivity, shortId } from "@/lib/admin/activity";
import { revalidatePublicItem } from "@/lib/admin/revalidate";
import { assertAdmin } from "@/lib/auth/session";
import { recordSlugRename } from "@/lib/data/redirects";
import { parseUbInputValue } from "@/lib/dates/ub-input";
import { deleteMediaUrls } from "@/lib/media/server";
import { parseSdgList } from "@/lib/sdg";
import { slugify, uniqueSlug } from "@/lib/slug";
import { newsInputSchema } from "@/lib/validation/admin";
import { isEmptyDoc } from "@/lib/validation/rich-text";

function parseForm(data: FormData) {
  const contentEn = fd.json(data, "contentEn");
  return newsInputSchema.safeParse({
    title: fd.str(data, "title"),
    titleEn: fd.str(data, "titleEn"),
    slug: fd.str(data, "slug"),
    excerpt: fd.str(data, "excerpt"),
    excerptEn: fd.str(data, "excerptEn"),
    category: fd.str(data, "category"),
    tags: fd
      .str(data, "tags")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
    coverUrl: fd.str(data, "coverUrl"),
    content: fd.json(data, "content"),
    contentEn: contentEn && !isEmptyDoc(contentEn as never) ? contentEn : null,
    status: fd.str(data, "status") === "published" ? "published" : "draft",
    publishedAt: parseUbInputValue(fd.str(data, "publishedAt")),
    sdgs: parseSdgList(fd.str(data, "sdgs")),
    featured: fd.bool(data, "featured"),
    metaTitle: fd.str(data, "metaTitle"),
    metaDescription: fd.str(data, "metaDescription"),
    albumId: fd.opt(data, "albumId"),
  });
}

export async function saveNews(
  id: string | null,
  _prev: ActionState,
  data: FormData,
): Promise<ActionState> {
  let savedId = id;
  try {
    const user = await assertAdmin();
    let oldSlug: string | null = null;
    const parsed = parseForm(data);
    if (!parsed.success) return validationError(parsed.error);
    const input = parsed.data;
    const db = await getDb();

    const slug = await uniqueSlug(input.slug || slugify(input.title), async (s) => {
      const rows = await db
        .select({ id: news.id })
        .from(news)
        .where(id ? and(eq(news.slug, s), ne(news.id, id)) : eq(news.slug, s))
        .limit(1);
      return rows.length > 0;
    });
    // Publishing without a date → now.
    const publishedAt =
      input.status === "published" ? (input.publishedAt ?? new Date()) : input.publishedAt;
    const values = { ...input, slug, publishedAt };

    if (id) {
      const [prev] = await db.select().from(news).where(eq(news.id, id)).limit(1);
      const res = await db
        .update(news)
        .set(values)
        .where(eq(news.id, id))
        .returning({ id: news.id });
      if (!res.length) return { ok: false, message: "Мэдээ олдсонгүй." };
      if (prev?.slug) await recordSlugRename("news", prev.slug, slug);
      oldSlug = prev?.slug ?? null;
      if (prev?.coverUrl && prev.coverUrl !== input.coverUrl)
        await deleteMediaUrls([prev.coverUrl]);
      await logActivity(user, "news.update", {
        type: "news",
        id,
        summary: `«${input.title}» мэдээг засав`,
        changes: prev
          ? diffFields(prev, values, [
              "title",
              "slug",
              "category",
              "status",
              "publishedAt",
              "excerpt",
              "coverUrl",
              "content",
              "featured",
            ])
          : undefined,
      });
    } else {
      const [row] = await db
        .insert(news)
        .values({ ...values, authorId: user.id })
        .returning({ id: news.id });
      savedId = row!.id;
      await logActivity(user, "news.create", {
        type: "news",
        id: savedId,
        summary: `«${input.title}» мэдээ нэмэв`,
      });
    }
    revalidatePublicItem("news", [`/news/${slug}`, oldSlug && `/news/${oldSlug}`]);
  } catch (err) {
    return actionError(err);
  }
  redirect(`/admin/news/${savedId}?saved=1`);
}

export async function deleteNews(id: string): Promise<ActionState> {
  try {
    const user = await assertAdmin();
    const db = await getDb();
    const [row] = await db
      .delete(news)
      .where(eq(news.id, id))
      .returning({ title: news.title, coverUrl: news.coverUrl, slug: news.slug });
    if (!row) return { ok: false, message: "Мэдээ олдсонгүй." };
    await deleteMediaUrls([row.coverUrl]);
    await logActivity(user, "news.delete", {
      type: "news",
      id,
      summary: `«${row.title}» мэдээг устгав`,
    });
    revalidatePublicItem("news", [`/news/${row.slug}`]);
    return { ok: true, message: "Мэдээ устгагдлаа." };
  } catch (err) {
    return actionError(err);
  }
}

/** «Нүүрэнд тогтоох»-ыг цуцлах: the hero goes back to the newest post with a photo. */
export async function unpinNews(id: string): Promise<ActionState> {
  try {
    const user = await assertAdmin();
    const db = await getDb();
    const [row] = await db
      .update(news)
      .set({ featured: false })
      .where(and(eq(news.id, id), eq(news.featured, true)))
      .returning({ title: news.title, slug: news.slug });
    if (!row) return { ok: false, message: "Тогтоосон мэдээ олдсонгүй." };
    await logActivity(user, "news.unpin", {
      type: "news",
      id,
      summary: `#${shortId(id)} мэдээг нүүрнээс буулгав`,
    });
    revalidatePublicItem("news", [`/news/${row.slug}`]);
    return { ok: true, message: "Тогтоолт цуцлагдлаа: нүүрэнд хамгийн шинэ мэдээ гарна." };
  } catch (err) {
    return actionError(err);
  }
}
