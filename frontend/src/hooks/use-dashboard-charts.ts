"use client";

import { useCallback, useEffect, useState } from "react";
import { aceAdapter } from "@/lib/api/adapters/ace-adapter";
import { contractsAdapter } from "@/lib/api/adapters/contracts-adapter";
import { grnAdapter } from "@/lib/api/adapters/grn-adapter";
import { invoiceAdapter } from "@/lib/api/adapters/invoices-adapter";
import { vendorsAdapter } from "@/lib/api/adapters/vendors-adapter";
import { computeDashboardCharts, EMPTY_DASHBOARD_CHARTS, type DashboardCharts, type DashboardRawData } from "@/lib/utils/dashboard-charts";

export type { DashboardCharts, PlannedDone } from "@/lib/utils/dashboard-charts";

type Status = "idle" | "loading" | "success" | "error";

const BIG = 100000;

/**
 * Dashboard pies. Loads the source rows once and exposes `forProject(id)` /
 * `overall`, so the "individual project" half and the "all projects" half of
 * the dashboard share one fetch. The calculation rules live in
 * `src/lib/utils/dashboard-charts.ts` (owner reply to Open Question #95).
 */
export function useDashboardCharts() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [raw, setRaw] = useState<DashboardRawData | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setError(null);
    Promise.all([
      contractsAdapter.list({ page: 1, pageSize: BIG }).then((r) => r.items),
      aceAdapter.list({ page: 1, pageSize: BIG }).then((r) => r.items),
      grnAdapter.list({ page: 1, pageSize: BIG }).then((r) => r.items),
      grnAdapter.listAllLineItems(),
      invoiceAdapter.list({ page: 1, pageSize: BIG }).then((r) => r.items),
      vendorsAdapter.list({ page: 1, pageSize: BIG }).then((r) => r.items),
    ])
      .then(([contracts, ace, grns, grnLines, invoices, vendors]) => {
        if (cancelled) return;
        setRaw({ contracts, ace, grns, grnLines, invoices, vendors });
        setStatus("success");
      })
      .catch((e) => {
        if (cancelled) return;
        setStatus("error");
        setError(e instanceof Error ? e.message : "Could not load dashboard charts. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const forProject = useCallback((projectId?: string): DashboardCharts => (raw ? computeDashboardCharts(raw, projectId) : EMPTY_DASHBOARD_CHARTS), [raw]);
  const refetch = useCallback(() => setReloadToken((t) => t + 1), []);
  return { status, error, forProject, refetch };
}
