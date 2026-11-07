"use client";

import { useCallback, useEffect, useState } from "react";
import { broadcastAdapter, type BroadcastActor } from "@/lib/api/adapters/broadcast-adapter";
import type { BroadcastNotification, CreateBroadcastInput } from "@/types/domain/broadcast";

type Status = "idle" | "loading" | "success" | "error";

/** Sent-history list for `/admin/notifications` — every broadcast ever sent, newest first. */
export function useBroadcasts() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [broadcasts, setBroadcasts] = useState<BroadcastNotification[]>([]);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setError(null);
    broadcastAdapter
      .list()
      .then((res) => {
        if (cancelled) return;
        setBroadcasts(res);
        setStatus("success");
      })
      .catch((e) => {
        if (cancelled) return;
        setStatus("error");
        setError(e instanceof Error ? e.message : "Could not load sent notifications. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const refetch = useCallback(() => setReloadToken((t) => t + 1), []);

  return { status, error, broadcasts, refetch };
}

export function useCreateBroadcast() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async (input: CreateBroadcastInput, actor: BroadcastActor) => {
    setStatus("loading");
    setError(null);
    try {
      const created = await broadcastAdapter.create(input, actor);
      setStatus("success");
      return created;
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "Could not send this notification. Please try again.");
      return null;
    }
  }, []);

  return { submit, status, error };
}
