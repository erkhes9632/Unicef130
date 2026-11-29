"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Copies `value` (an e-mail address): the icon turns into a tick, an ink toast appears at the
 * bottom right for 2 s and a polite live region says so (no toast library on public pages).
 * Labels come from the server.
 */
export function CopyButton({
  value,
  label,
  copied,
  className,
}: {
  value: string;
  /** Accessible name, e.g. "И-мэйл хаягийг хуулах". */
  label: string;
  /** Confirmation, e.g. "Хуулагдлаа" (read out by screen readers). */
  copied: string;
  className?: string;
}) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      // Clipboard blocked (old browser, permissions): the address stays visible to copy by hand.
    }
  }
  const Icon = done ? Check : Copy;
  return (
    <span className="relative inline-flex shrink-0">
      <button
        type="button"
        onClick={copy}
        aria-label={label}
        title={label}
        className={cn(
          "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
          className,
        )}
      >
        <Icon className="size-4" aria-hidden="true" />
      </button>
      {/* Ink toast at the bottom right (no layout shift); read out via the status below. */}
      {done && (
        <span
          aria-hidden="true"
          className="pointer-events-none fixed right-5 bottom-5 z-[100] inline-flex items-center gap-2 rounded-2xl bg-foreground px-4 py-3 text-sm font-semibold whitespace-nowrap text-background shadow-float"
        >
          <Check className="size-4" aria-hidden="true" />
          {copied}
        </span>
      )}
      <span role="status" className="sr-only">
        {done ? copied : ""}
      </span>
    </span>
  );
}
