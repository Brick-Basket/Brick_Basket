"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { opsMetricsAdapter } from "@/lib/api/adapters/ops-metrics-adapter";
import { useSession } from "@/components/providers/auth-provider";
import type { OpsMetric } from "@/types/domain/ops-metric";

type Status = "idle" | "loading" | "success" | "error";

/** Loads the signed-in staff user's Ops Dashboard metric cards — see `OpsMetricsAdapter.getForUser` for the full source list. */
export function useOpsMetrics() {
  const { session } = useSession();
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<OpsMetric[]>([]);
  const [reloadToken, setReloadToken] = useState(0);
  const userId = session?.user?.id ?? null;
  const userRef = useRef(session?.user);
  userRef.current = session?.user;
  // Which user the cards on screen belong to — lets a background refresh keep
  // showing them instead of flashing back to the loading state.
  const loadedFor = useRef<string | null>(null);

  useEffect(() => {
    const user = userRef.current;
    if (!user || !userId) {
      loadedFor.current = null;
      setStatus("idle");
      setMetrics([]);
      return;
    }
    let cancelled = false;
    if (loadedFor.current !== userId) setStatus("loading");
    setError(null);
    opsMetricsAdapter
      .getForUser(user)
      .then((result) => {
        if (cancelled) return;
        setMetrics(result);
        loadedFor.current = userId;
        setStatus("success");
      })
      .catch((e) => {
        if (cancelled) return;
        loadedFor.current = null;
        setStatus("error");
        setError(e instanceof Error ? e.message : "Could not load dashboard metrics. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [userId, reloadToken]);

  const refetch = useCallback(() => setReloadToken((t) => t + 1), []);

  return { status, error, metrics, refetch };
}
