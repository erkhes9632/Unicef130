/**
 * Design-system guards: components use the semantic colour tokens from globals.css, never raw
 * Tailwind palette shades or hex values, so light and dark themes stay consistent.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|mdx?)$/.test(f) ? [p] : [];
  });

const FILES = [...walk("src/components"), ...walk("src/app")].filter(
  // The printable certificate is a fixed light document (paper), by design.
  (f) => !f.includes("me/certificate"),
);

const PALETTE =
  /\b(?:bg|text|border|ring|from|to|via|fill|stroke|shadow|outline|decoration|divide|placeholder)-(?:gray|slate|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/;
const WHITE_BLACK = /\b(?:bg|text|border|ring|from|to|via)-(?:white|black)\b/;

/** Places where literal white/black is the point, with the reason. */
const WHITE_BLACK_ALLOWED: Record<string, string> = {
  "src/app/[locale]/about/page.tsx": "school logo tile: the uploaded logo has a white background",
  "src/app/[locale]/page.tsx": "partner logo tile",
  "src/components/impact/sdg-explorer.tsx": "text on official SDG colours",
  "src/components/gallery/gallery-grid.tsx": "photo lightbox scrim and controls over photos",
  "src/components/ui/dialog.tsx": "modal scrim",
  "src/components/ui/sheet.tsx": "drawer scrim",
};

describe("colour tokens only", () => {
  test("no raw Tailwind palette shades in components and pages", () => {
    const bad = FILES.flatMap((f) =>
      readFileSync(f, "utf8")
        .split("\n")
        .map((line, i) => [line, i] as const)
        .filter(([line]) => PALETTE.test(line))
        .map(([line, i]) => `${f}:${i + 1}: ${line.trim().slice(0, 100)}`),
    );
    expect(bad).toEqual([]);
  });

  test("literal white/black only where documented", () => {
    const bad = FILES.filter(
      (f) => !(f in WHITE_BLACK_ALLOWED) && WHITE_BLACK.test(readFileSync(f, "utf8")),
    );
    expect(bad).toEqual([]);
  });

  test("one palette: no multi-colour tokens, gradients or coloured shadows", () => {
    const OLD =
      /brand-(?:cyan|purple|green|blue|gold|sun|coral|ink|night|paper)|\bon-primary\b|\btext-info\b|bg-linear-|bg-radial-|bg-gradient-|\b(?:from|via|to)-(?:brand|primary|link|terracotta|surface)/;
    const bad = FILES.filter((f) => OLD.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
    const css = readFileSync("src/app/globals.css", "utf8");
    // Design v3: flat colour only, no gradients at all.
    const gradients = css.match(/(?:linear|radial|conic)-gradient\([^;]*/g) ?? [];
    expect(gradients).toEqual([]);
    // Shadows are neutral only (ink in light, black in dark) and only for floating layers.
    const shadows = [...css.matchAll(/--shadow-[a-z]+:[^;]*;/g)].map((m) => m[0]);
    expect(shadows.every((s) => !/rgb\((?!17 19 24 |0 0 0 )/.test(s))).toBe(true);
  });

  test("design v3 type: no all-caps, no wide tracking, no tilted photos, weight ≤ 700", () => {
    // v3 shapes are pills and rounded cards (README → Design system); type rules stay.
    const bad = FILES.flatMap((f) => {
      const text = readFileSync(f, "utf8");
      return [
        ...(/\buppercase\b|\btracking-wide/.test(text) ? [`${f}: uppercase/tracking`] : []),
        // Tilted photos (chevrons may still turn: only image/figure lines are checked).
        ...text
          .split("\n")
          .filter((l) => /<img|<figure|CoverImage/.test(l) && /\b-?rotate-\d/.test(l))
          .map(() => `${f}: tilted photo`),
        ...(/\bfont-(?:extrabold|black)\b/.test(text) ? [`${f}: heading weight > 700`] : []),
        // The v2 colour names are gone (sky / lavender / yellow / on-accent instead).
        ...(/(?:bg|text|ring|border|fill)-(?:blue|purple|orange)(?:-soft|-text)?\b|primary-soft|\bbg-brand\b/.test(
          text,
        )
          ? [`${f}: v2 colour name`]
          : []),
      ];
    });
    expect(bad).toEqual([]);
  });

  test("no hex colours in class names (tokens live in globals.css)", () => {
    const bad = FILES.filter((f) =>
      /className=[^>]*#[0-9a-fA-F]{3,8}\b/.test(readFileSync(f, "utf8")),
    );
    expect(bad).toEqual([]);
  });

  test("both themes define every semantic token", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const block = (sel: string) =>
      css.slice(css.indexOf(`${sel} {`), css.indexOf("}", css.indexOf(`${sel} {`)));
    const names = (b: string) => new Set([...b.matchAll(/--([a-z0-9-]+):/g)].map((m) => m[1]));
    const light = names(block(":root"));
    const dark = names(block(".dark"));
    // Raw values in both themes (derived tokens such as --sidebar point at these via var()).
    for (const token of [
      "background",
      "foreground",
      "card",
      "surface-1",
      "surface-2",
      "border",
      "muted-foreground",
      "dim",
      "footer",
      "link",
      "ring",
      "success",
      "warning",
      "destructive",
      "success-soft",
      "warning-soft",
      "destructive-soft",
      "shadow-float",
    ]) {
      expect(light.has(token), `light --${token}`).toBe(true);
      expect(dark.has(token), `dark --${token}`).toBe(true);
    }
    // Shared by both themes (same value): defined once in :root.
    for (const token of [
      "primary",
      "primary-foreground",
      "sky",
      "lavender",
      "yellow",
      "on-accent",
      "mark-1",
      "mark-2",
      "mark-3",
      "sidebar",
      "footer-foreground",
      "footer-muted",
    ])
      expect(light.has(token), `--${token}`).toBe(true);
  });
});

describe("public pages stay light", () => {
  // Everything every public page loads: the root shell, header, footer and their pieces.
  const shared = [
    "src/components/layout/root-document.tsx",
    ...walk("src/components/layout").filter((f) => !f.endsWith("mobile-nav-drawer.tsx")),
    "src/components/auth/header-account-client.tsx",
    "src/components/common/copy-button.tsx",
    "src/components/news/share-buttons.tsx",
  ];
  test("no toast library, menu library or drawer in the shared public code", () => {
    // Type-only imports are erased at build time and are fine.
    const bad = shared.filter((f) =>
      readFileSync(f, "utf8")
        .split("\n")
        .some(
          (line) =>
            !line.startsWith("import type") &&
            /from "sonner"|ui\/sonner"|ui\/dropdown-menu"|ui\/sheet"|from "\.\/account-dropdown"/.test(
              line,
            ),
        ),
    );
    expect(bad).toEqual([]);
  });
  test("the drawer and the account menu are loaded on demand", () => {
    expect(readFileSync("src/components/layout/mobile-nav.tsx", "utf8")).toContain(
      'import("./mobile-nav-drawer")',
    );
    expect(readFileSync("src/components/auth/header-account-client.tsx", "utf8")).toContain(
      'import("./account-dropdown")',
    );
  });
  test("sections share one rhythm (no one-off vertical padding on Section)", () => {
    expect(readFileSync("src/components/common/section.tsx", "utf8")).toContain("section-y");
    const oneOff = FILES.filter((f) =>
      /rounded-\[(?:2rem|1\.4rem|1\.75rem)\]/.test(readFileSync(f, "utf8")),
    );
    expect(oneOff).toEqual([]);
  });
});
