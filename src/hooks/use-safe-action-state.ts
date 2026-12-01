"use client";

import { useActionState, useCallback, useTransition } from "react";
import { toast } from "sonner";

/** Shown when a Server Action never reached the server (offline, timeout, dropped connection). */
export const NETWORK_ERROR_MN =
  "Сүлжээний холболт тасарсан эсвэл хэт удаан байна. Таны бичсэн мэдээлэл хэвээр байгаа тул дахин хадгална уу.";

/** Next.js redirect / notFound signals must keep travelling to the router. */
const isNextSignal = (err: unknown) => {
  const digest = (err as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_");
};

/**
 * `useActionState` whose action never throws on a network failure: a rejected Server Action
 * call (offline, timeout) would otherwise reach the error boundary and replace the whole form,
 * losing what was typed. The form stays, with `ok: false` and a message.
 */
export function useSafeActionState<S extends { ok?: boolean; message?: string | undefined }>(
  action: (state: S, data: FormData) => Promise<S>,
  initial: Awaited<S>,
  networkMessage: string = NETWORK_ERROR_MN,
) {
  return useActionState<S, FormData>(async (prev, data) => {
    try {
      return await action(prev, data);
    } catch (err) {
      if (isNextSignal(err)) throw err;
      return { ...prev, ok: false, message: networkMessage } as S;
    }
  }, initial);
}

/**
 * `useTransition` for buttons that call a Server Action (delete, move, approve…): a network
 * failure inside the transition would reach the error boundary and replace the page; here it
 * becomes an error toast and the page stays as it was.
 */
export function useSafeTransition(networkMessage: string = NETWORK_ERROR_MN) {
  const [pending, startTransition] = useTransition();
  const start = useCallback(
    (fn: () => unknown) =>
      startTransition(async () => {
        try {
          await fn();
        } catch (err) {
          if (isNextSignal(err)) throw err;
          toast.error(networkMessage);
        }
      }),
    [networkMessage],
  );
  return [pending, start] as const;
}
