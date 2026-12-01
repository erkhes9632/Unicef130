"use client";

import { useAuth, useClerk } from "@clerk/nextjs";
import { Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  cancelSignup,
  deleteMyAccount,
  signUpForEvent,
  type MeResult,
} from "@/app/[locale]/me/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useSafeTransition } from "@/hooks/use-safe-action-state";
import type { MeState } from "@/lib/members/me-state";

/**
 * The signed-in person's own data for the member area's cached pages (/api/me, with the session
 * token). `state` is undefined while loading; `reload` after a change (sign-up, profile save).
 * Clerk without a session → `{ signedIn: false }` (the page sends the visitor to sign in).
 */
export function useMeState() {
  const locale = useLocale();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [state, setState] = useState<MeState | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let alive = true;
    (async () => {
      try {
        const token = await getToken();
        const res = await fetch(`/api/me?locale=${locale}`, {
          headers: token ? { authorization: `Bearer ${token}` } : {},
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`me ${res.status}`);
        const data = (await res.json()) as MeState;
        if (alive) {
          setState(data);
          setFailed(false);
        }
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [isLoaded, isSignedIn, getToken, locale, attempt]);
  const reload = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);
  const current: MeState | undefined = isLoaded && !isSignedIn ? { signedIn: false } : state;
  return { state: current, failed: failed && !state, reload };
}

function useMeAction(onDone?: () => void) {
  const t = useTranslations("Me");
  const tf = useTranslations("Forms");
  const [pending, start] = useSafeTransition(tf("networkError"));
  const run = (fn: () => Promise<MeResult>, success?: (res: MeResult) => string) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        if (success) toast.success(success(res));
      } else toast.error(t(`errors.${res.error ?? "server"}`));
      // The page is the same for everyone: reload the person's own data.
      onDone?.();
    });
  return { pending, run, t };
}

export function SignupButton({
  eventId,
  status,
  open,
  onDone,
}: {
  eventId: string;
  status: "registered" | "waitlist" | "cancelled" | "attended" | "absent" | null;
  open: boolean;
  /** After the action (success or not): reload the person's data. */
  onDone?: () => void;
}) {
  const { pending, run, t } = useMeAction(onDone);
  const active = status === "registered" || status === "waitlist";
  if (status === "attended" || status === "absent") return null;
  if (active)
    return (
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          run(
            () => cancelSignup(eventId),
            () => t("signupCancelled"),
          )
        }
      >
        {pending && <Loader2 className="animate-spin" />} {t("cancelSignup")}
      </Button>
    );
  return (
    <Button
      size="sm"
      disabled={pending || !open}
      onClick={() =>
        run(
          () => signUpForEvent(eventId),
          (res) => (res.status === "waitlist" ? t("signedUpWaitlist") : t("signedUp")),
        )
      }
    >
      {pending && <Loader2 className="animate-spin" />} {open ? t("signUp") : t("signupClosed")}
    </Button>
  );
}

/** "Бүртгэлээ устгах" with a typed confirmation word; signs out afterwards. */
export function DeleteMyAccount({ disabledReason }: { disabledReason?: string }) {
  const t = useTranslations("Me");
  const { signOut } = useClerk();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const tf = useTranslations("Forms");
  const [pending, start] = useSafeTransition(tf("networkError"));
  if (disabledReason) return <p className="text-sm text-muted-foreground">{disabledReason}</p>;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="text-destructive">
          <Trash2 /> {t("deleteAccount")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("deleteTitle")}</DialogTitle>
          <DialogDescription>{t("deleteBody")}</DialogDescription>
        </DialogHeader>
        <label className="space-y-1.5 text-sm">
          <span className="font-semibold">{t("deleteConfirmLabel")}</span>
          <Input value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" />
        </label>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t("cancel")}
          </Button>
          <Button
            variant="destructive"
            disabled={pending || word.trim() === ""}
            onClick={() =>
              start(async () => {
                const res = await deleteMyAccount(word);
                if (!res.ok) {
                  toast.error(t(`errors.${res.error ?? "server"}`));
                  return;
                }
                toast.success(t("deleted"));
                // The Clerk user is already gone (its sessions with it): clear the local
                // session if possible and leave the member area either way.
                await signOut().catch(() => undefined);
                router.replace("/");
                router.refresh();
              })
            }
          >
            {pending && <Loader2 className="animate-spin" />} {t("deleteConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
