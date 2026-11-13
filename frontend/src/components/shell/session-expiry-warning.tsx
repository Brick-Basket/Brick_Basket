"use client";

import { useEffect } from "react";
import { useSession } from "@/components/providers/auth-provider";
import { useToast } from "@/components/providers/toast-provider";

/** Warn this long before the session lapses. */
const WARN_BEFORE_MS = 5 * 60 * 1000;
const TOAST_ID = "session-expiry-warning";

/**
 * Renders nothing — schedules a persistent toast shortly before the session
 * expires, with a "Stay signed in" action that calls `extendSession()`
 * (docs/OPEN_QUESTIONS.md #18). Without it, `AuthProvider`'s expiry poll
 * logs the user out with no notice, which can discard an unsaved form.
 *
 * The timer is computed from `session.expiresAt` and re-armed whenever it
 * changes (login, or an extension), so extending cancels the pending/shown
 * warning and schedules the next one. Mounted once inside `AppShell`, i.e.
 * only on authenticated screens.
 */
export function SessionExpiryWarning() {
  const { session, extendSession } = useSession();
  const { toast, dismiss } = useToast();
  const expiresAt = session?.expiresAt;

  useEffect(() => {
    if (!expiresAt) return;
    const expiryMs = new Date(expiresAt).getTime();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const show = () => {
      const minutes = Math.max(1, Math.ceil((expiryMs - Date.now()) / 60_000));
      toast({
        id: TOAST_ID,
        variant: "warning",
        durationMs: 0,
        title: `Your session expires in about ${minutes} minute${minutes === 1 ? "" : "s"}`,
        description: "Save any work in progress, or stay signed in to keep going.",
        action: {
          label: "Stay signed in",
          onClick: () => {
            extendSession()
              .then(() => toast({ variant: "success", title: "Session extended" }))
              .catch((e) =>
                toast({
                  variant: "error",
                  title: "Could not extend your session",
                  description: e instanceof Error ? e.message : undefined,
                  durationMs: 0,
                }),
              );
          },
        },
      });
    };

    const msUntilWarning = expiryMs - WARN_BEFORE_MS - Date.now();
    if (expiryMs - Date.now() <= 0) return;
    if (msUntilWarning <= 0) show();
    else timer = setTimeout(show, msUntilWarning);

    return () => {
      if (timer) clearTimeout(timer);
      dismiss(TOAST_ID);
    };
  }, [expiresAt, extendSession, toast, dismiss]);

  return null;
}
