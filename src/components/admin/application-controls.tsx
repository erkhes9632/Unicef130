"use client";

import { Ban, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useSafeActionState, useSafeTransition } from "@/hooks/use-safe-action-state";
import type { ActionState } from "@/lib/admin/action-state";
import { applicationStatusLabel } from "@/lib/admin/labels";
import { FormAlert, keepValuesOnSubmit, NativeSelect, SubmitButton } from "./form";

export function ApplicationStatusSelect({
  value,
  action,
}: {
  value: string;
  action: (status: string) => Promise<ActionState>;
}) {
  const [pending, start] = useSafeTransition();
  return (
    <span className="inline-flex items-center gap-2">
      <NativeSelect
        aria-label="Төлөв"
        className="h-10 w-auto rounded-full pointer-coarse:h-11"
        defaultValue={value}
        disabled={pending}
        onChange={(e) =>
          start(async () => {
            const res = await action(e.target.value);
            if (res.ok) toast.success(res.message ?? "OK");
            else toast.error(res.message ?? "Алдаа");
          })
        }
      >
        {Object.entries(applicationStatusLabel).map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </NativeSelect>
      {pending && <Loader2 className="size-4 animate-spin" />}
    </span>
  );
}

/**
 * Quick decision on an open application: «Татгалзах» (outline) and «Зөвшөөрөх» (blue, = the
 * «Элссэн» status, which grants membership). The same server action as the status select.
 */
export function ApplicationDecisionButtons({
  name,
  action,
}: {
  name: string;
  action: (status: string) => Promise<ActionState>;
}) {
  const [pending, start] = useSafeTransition();
  const decide = (status: "accepted" | "rejected") =>
    start(async () => {
      const res = await action(status);
      if (res.ok) toast.success(res.message ?? "OK");
      else toast.error(res.message ?? "Алдаа");
    });
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        aria-label={`Татгалзах: ${name}`}
        onClick={() => decide("rejected")}
      >
        Татгалзах
      </Button>
      <Button
        type="button"
        disabled={pending}
        aria-label={`Зөвшөөрөх: ${name}`}
        onClick={() => decide("accepted")}
      >
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
        Зөвшөөрөх
      </Button>
    </span>
  );
}

export function ApplicationNotesForm({
  notes,
  action,
}: {
  notes: string;
  action: (prev: ActionState, data: FormData) => Promise<ActionState>;
}) {
  const [state, formAction] = useSafeActionState(action, {});
  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="space-y-2">
      <Textarea
        name="notes"
        defaultValue={notes}
        rows={2}
        maxLength={2000}
        placeholder="Дотоод тэмдэглэл (зөвхөн админд харагдана)"
        aria-label="Тэмдэглэл"
      />
      <div className="flex items-center gap-2">
        <SubmitButton className="h-8 px-3 text-xs pointer-coarse:h-11">
          Тэмдэглэл хадгалах
        </SubmitButton>
        <FormAlert state={state} />
      </div>
    </form>
  );
}

export function RetrySyncButton({ action }: { action: () => Promise<ActionState> }) {
  const [pending, start] = useSafeTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await action();
          if (res.ok) toast.success(res.message ?? "OK");
          else toast.error(res.message ?? "Алдаа");
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Дахин sync хийх
    </Button>
  );
}

/** The message the applicant sees with the decision on /join (optional). */
export function DecisionMessageForm({
  message,
  action,
}: {
  message: string;
  action: (prev: ActionState, data: FormData) => Promise<ActionState>;
}) {
  const [state, formAction] = useSafeActionState(action, {});
  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="space-y-2">
      <Textarea
        name="decisionMessage"
        defaultValue={message}
        rows={2}
        maxLength={1000}
        placeholder="Өргөдөл гаргагчид харагдах мессеж (заавал биш)"
        aria-label="Өргөдөл гаргагчид харагдах мессеж"
      />
      <div className="flex items-center gap-2">
        <SubmitButton className="h-8 px-3 text-xs pointer-coarse:h-11">
          Мессеж хадгалах
        </SubmitButton>
        <FormAlert state={state} />
      </div>
    </form>
  );
}

/** "Дахин өргөдөл гаргахыг хориглох" (abuse): the account can't send new applications. */
export function ApplyBlockToggle({
  blocked,
  action,
}: {
  blocked: boolean;
  action: (block: boolean) => Promise<ActionState>;
}) {
  const [pending, start] = useSafeTransition();
  return (
    <Button
      size="sm"
      variant={blocked ? "secondary" : "outline"}
      disabled={pending}
      onClick={() =>
        start(async () => {
          if (!blocked && !window.confirm("Энэ бүртгэлээс дахин өргөдөл гаргахыг хориглох уу?"))
            return;
          const res = await action(!blocked);
          if (res.ok) toast.success(res.message ?? "OK");
          else toast.error(res.message ?? "Алдаа");
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <Ban />}
      {blocked ? "Хоригийг цуцлах" : "Дахин өргөдөл гаргахыг хориглох"}
    </Button>
  );
}
