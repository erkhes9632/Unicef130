import { getTranslations } from "next-intl/server";
import type { MemberItem } from "@/lib/data/members";
import { initials } from "@/lib/names";
import { cn } from "@/lib/utils";

const avatarTones = ["bg-sky text-on-accent", "bg-surface-2 text-foreground"];

export async function MemberCard({
  member,
  index,
  size = "default",
  anonymous = false,
}: {
  member: MemberItem;
  index: number;
  size?: "default" | "large";
  /** No name, photo or class: role + a role-initial avatar (no consent to publish the name). */
  anonymous?: boolean;
}) {
  const t = await getTranslations("Members");
  const large = size === "large";
  // Leaders without a public name come back with name "" (see listMembers).
  const hideName = anonymous || !member.name;

  return (
    <li className="flex flex-col items-center gap-3 rounded-3xl bg-card p-5 text-center ring-1 ring-border">
      <div
        className={cn(
          "flex items-center justify-center overflow-hidden rounded-full font-heading font-bold",
          large ? "size-24 text-2xl" : "size-16 text-lg",
          avatarTones[index % avatarTones.length],
        )}
      >
        {hideName ? (
          <span aria-hidden="true">{initials(member.role || "•")}</span>
        ) : member.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- R2 photo shown with consent
          <img
            src={member.photoUrl}
            alt=""
            width={192}
            height={192}
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <span aria-hidden="true">{initials(member.name)}</span>
        )}
      </div>
      <div className="space-y-1">
        {!hideName && <p className={cn("font-bold", large && "text-lg")}>{member.name}</p>}
        <p
          className={cn(
            "font-semibold text-link",
            hideName ? (large ? "text-lg" : "text-base") : "text-sm",
          )}
        >
          {member.role}
        </p>
        {!hideName && member.className && !/^(багш|teacher)$/i.test(member.className) && (
          <p className="text-xs text-muted-foreground">
            {t("classLabel", { className: member.className })}
          </p>
        )}
      </div>
    </li>
  );
}
