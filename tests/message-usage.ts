/**
 * Static scan of translation calls: finds every `t("key")`, `t.rich("key")`, `t.raw("key")` and
 * `t.has("key")` whose translator comes from `useTranslations(ns)` / `getTranslations(ns)` /
 * `getTranslations({ namespace })` in the same file, and resolves it to a full message key.
 * Dynamic keys (`t(item.key)`, template strings) are reported as prefixes so the unused-key
 * check can treat everything below them as used.
 */
import { Glob } from "bun";

export type Usage = { file: string; key: string };

const BINDING =
  /(?:const|let)\s+(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*(?:["'`]([\w.]*)["'`]|\{[^}]*namespace:\s*["'`]([\w.]+)["'`][^}]*\}|\{[^}]*\}|)\s*\)/g;

export async function scanMessageUsage(root = "src") {
  const used: Usage[] = [];
  /** Namespaces/prefixes read with a computed key: everything below them counts as used. */
  const dynamicPrefixes = new Set<string>();
  for await (const file of new Glob(`${root}/**/*.{ts,tsx}`).scan(".")) {
    const src = await Bun.file(file).text();
    // Each call resolves to the nearest translator of that name declared before it (files often
    // declare `t` twice: once in generateMetadata, once in the component).
    const bindings = [
      ...[...src.matchAll(BINDING)].map((m) => ({
        name: m[1]!,
        ns: m[2] ?? m[3] ?? "",
        at: m.index,
      })),
      ...destructured(src),
    ].sort((a, b) => a.at - b.at);
    for (const name of new Set(bindings.map((b) => b.name))) {
      const call = new RegExp(
        `\\b${name}(?:\\.(?:rich|raw|markup|has))?\\(\\s*(?:(["'])([\\w.-]+)\\1|\`([^\`]*)\`|([^)"'\`][^),]*))`,
        "g",
      );
      for (const m of src.matchAll(call)) {
        const owner = bindings.filter((b) => b.name === name && b.at < m.index).at(-1);
        if (!owner) continue;
        const ns = owner.ns;
        const literal = m[2];
        const template = m[3];
        if (literal) used.push({ file, key: ns ? `${ns}.${literal}` : literal });
        else if (template !== undefined) {
          const head = template.split("${")[0]!.replace(/\.$/, "");
          dynamicPrefixes.add([ns, head].filter(Boolean).join("."));
        } else if (m[4]) dynamicPrefixes.add(ns);
      }
    }
  }
  return { used, dynamicPrefixes };
}

const NS =
  /^(?:useTranslations|getTranslations)\(\s*(?:["'`]([\w.]*)["'`]|\{[^}]*namespace:\s*["'`]([\w.]+)["'`][^}]*\}|\{[^}]*\}|)\s*\)$/;

/** `const [t, tc, items] = await Promise.all([getTranslations("News"), getTranslations(...), …])`. */
function destructured(src: string) {
  const out: { name: string; ns: string; at: number }[] = [];
  for (const m of src.matchAll(/const\s*\[([^\]]+)\]\s*=\s*await\s+Promise\.all\(\[/g)) {
    const names = m[1]!.split(",").map((n) => n.trim());
    const items: string[] = [];
    let depth = 0;
    let cur = "";
    for (const ch of src.slice(m.index + m[0].length)) {
      if (depth === 0 && (ch === "," || ch === "]")) {
        items.push(cur.trim());
        cur = "";
        if (ch === "]") break;
        continue;
      }
      if ("([{".includes(ch)) depth++;
      if (")]}".includes(ch)) depth--;
      cur += ch;
    }
    items.forEach((item, i) => {
      const ns = NS.exec(item);
      const name = names[i];
      if (ns && name && /^\w+$/.test(name))
        out.push({ name, ns: ns[1] ?? ns[2] ?? "", at: m.index });
    });
  }
  return out;
}

type Tree = { [k: string]: string | string[] | Tree };

export function flattenMessages(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return typeof v === "string" || Array.isArray(v) ? [key] : flattenMessages(v, key);
  });
}
