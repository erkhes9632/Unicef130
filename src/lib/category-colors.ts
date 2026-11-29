/**
 * Category meaning in colour (design v3): Нөлөөлөл (activity) sky, Боловсрол (education)
 * lavender, Хандив (charity) yellow; anything else sky. Text on these is always dark
 * (`on-accent`). Full class names (Tailwind sees them statically).
 */
export type CategoryHue = "sky" | "lavender" | "yellow";

export function categoryHue(key: string | null | undefined): CategoryHue {
  return key === "education" ? "lavender" : key === "charity" ? "yellow" : "sky";
}

export const hueClasses = {
  sky: { tag: "bg-sky text-on-accent", fill: "bg-sky" },
  lavender: { tag: "bg-lavender text-on-accent", fill: "bg-lavender" },
  yellow: { tag: "bg-yellow text-on-accent", fill: "bg-yellow" },
} as const satisfies Record<CategoryHue, Record<string, string>>;

/** Classes for a category key (news category or club direction). */
export const categoryClasses = (key: string | null | undefined) => hueClasses[categoryHue(key)];
