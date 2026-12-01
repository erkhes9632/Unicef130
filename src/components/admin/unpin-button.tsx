"use client";

import { Loader2, PinOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSafeTransition } from "@/hooks/use-safe-action-state";
import type { ActionState } from "@/lib/admin/action-state";

/** «Тогтоолтыг цуцлах»: one click, no dialog (pinning again is one checkbox away). */
export function UnpinButton({
  action,
  label = "Тогтоолтыг цуцлах",
}: {
  action: () => Promise<ActionState>;
  label?: string;
}) {
  const [pending, start] = useSafeTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await action();
          if (res.ok) toast.success(res.message ?? "Цуцлагдлаа.");
          else toast.error(res.message ?? "Алдаа гарлаа");
        })
      }
    >
      {pending ? <Loader2 className="motion-safe:animate-spin" /> : <PinOff />}
      {label}
    </Button>
  );
}
