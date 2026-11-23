"use client";

import { useCallback, useEffect, useState } from "react";
import { aceAdapter } from "@/lib/api/adapters/ace-adapter";
import { contractsAdapter } from "@/lib/api/adapters/contracts-adapter";
import { grnAdapter } from "@/lib/api/adapters/grn-adapter";
import { invoiceAdapter } from "@/lib/api/adapters/invoices-adapter";
import { projectsAdapter } from "@/lib/api/adapters/projects-adapter";
import { purchaseOrdersAdapter } from "@/lib/api/adapters/purchase-orders-adapter";
import { vendorsAdapter } from "@/lib/api/adapters/vendors-adapter";

type Status = "idle" | "loading" | "success" | "error";

/**
 * Final Query #11 — Dashboard pie charts. Every figure is derived live from
 * existing module data (nothing new is stored):
 *
 * - **Project value** — Σ line-item value (qty × rate) of *accepted* contracts
 *   linked to a project, for projects that have started (`in_progress`,
 *   `on_hold`, `completed`). "Completed value" = value × the project's
 *   recorded progress % (a `completed` project counts as 100 %); "Balance" is
 *   the remainder.
 * - **Purchase** — planned = accepted cost estimate (ACE rate × qty);
 *   done = value of POs that have been issued.
 * - **Supply** — planned = issued PO value placed with supply vendors
 *   (`supply` / `service_and_supply`); completed = value actually received on
 *   GRNs (received qty × PO rate).
 * - **Service** — planned = issued PO value placed with `service` vendors;
 *   completed = vendor invoices booked against those POs.
 *
 * `projectId` scopes everything to the globally selected project (topbar).
 * The definitions are a frontend interpretation of the owner's wording — see
 * docs/OPEN_QUESTIONS.md.
 */
export interface PlannedDone {
  planned: number;
  done: number;
}

export interface DashboardCharts {
  project: { total: number; completed: number; balance: number; count: number };
  purchase: PlannedDone;
  supply: PlannedDone;
  service: PlannedDone;
}

const EMPTY: DashboardCharts = {
  project: { total: 0, completed: 0, balance: 0, count: 0 },
  purchase: { planned: 0, done: 0 },
  supply: { planned: 0, done: 0 },
  service: { planned: 0, done: 0 },
};

const BIG = 100000;

export function useDashboardCharts(projectId?: string) {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<DashboardCharts>(EMPTY);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setError(null);
    (async () => {
      const inScope = <T extends { projectId?: string }>(rows: T[]) => (projectId ? rows.filter((r) => r.projectId === projectId) : rows);
      const [projects, contracts, ace, pos, grns, grnLines, invoices, vendors] = await Promise.all([
        projectsAdapter.list(),
        contractsAdapter.list({ page: 1, pageSize: BIG }).then((r) => r.items),
        aceAdapter.list({ page: 1, pageSize: BIG }).then((r) => r.items),
        purchaseOrdersAdapter.list({ page: 1, pageSize: BIG }).then((r) => r.items),
        grnAdapter.list({ page: 1, pageSize: BIG }).then((r) => r.items),
        grnAdapter.listAllLineItems(),
        invoiceAdapter.list({ page: 1, pageSize: BIG }).then((r) => r.items),
        vendorsAdapter.list({ page: 1, pageSize: BIG }).then((r) => r.items),
      ]);

      // --- Project value ---
      const started = (projectId ? projects.filter((p) => p.id === projectId) : projects).filter((p) => p.status === "in_progress" || p.status === "on_hold" || p.status === "completed");
      let total = 0;
      let completed = 0;
      for (const p of started) {
        const value = contracts
          .filter((c) => c.projectId === p.id && c.status === "accepted")
          .reduce((sum, c) => sum + c.lineItems.reduce((s, li) => s + li.quantity * li.rate, 0), 0);
        const pct = p.status === "completed" ? 100 : Math.min(Math.max(p.progressPercentage ?? 0, 0), 100);
        total += value;
        completed += (value * pct) / 100;
      }

      // --- Purchase / Supply / Service ---
      const issued = inScope(pos).filter((po) => po.status === "issued");
      const lineSets = await Promise.all(issued.map((po) => purchaseOrdersAdapter.listLineItems(po.id)));
      const natureByVendor = new Map(vendors.map((v) => [v.id, v.nature]));
      const poLineRate = new Map<string, number>();
      const poValue = new Map<string, number>();
      issued.forEach((po, i) => {
        let v = 0;
        for (const li of lineSets[i]!) {
          v += li.quantity * li.rate;
          poLineRate.set(li.id, li.rate);
        }
        poValue.set(po.id, v);
      });
      const issuedIds = new Set(issued.map((p) => p.id));
      const poNature = (poId: string) => {
        const po = issued.find((p) => p.id === poId);
        const n = po ? natureByVendor.get(po.vendorId) : undefined;
        return n === "service" ? "service" : "supply";
      };

      let supplyPlanned = 0;
      let servicePlanned = 0;
      for (const po of issued) {
        if (poNature(po.id) === "service") servicePlanned += poValue.get(po.id) ?? 0;
        else supplyPlanned += poValue.get(po.id) ?? 0;
      }
      const grnPo = new Map(grns.map((g) => [g.id, g.purchaseOrderId]));
      let supplyDone = 0;
      for (const l of grnLines) {
        const poId = grnPo.get(l.grnId);
        if (!poId || !issuedIds.has(poId) || poNature(poId) === "service") continue;
        supplyDone += l.receivedQuantity * (poLineRate.get(l.purchaseOrderLineItemId) ?? l.rate);
      }
      const serviceDone = inScope(invoices)
        .filter((inv) => issuedIds.has(inv.purchaseOrderId) && poNature(inv.purchaseOrderId) === "service")
        .reduce((s, inv) => s + inv.invoiceAmount, 0);

      const purchasePlanned = inScope(ace).reduce((s, a) => s + a.rate * a.quantity, 0);
      const purchaseDone = Array.from(poValue.values()).reduce((s, v) => s + v, 0);

      return {
        project: { total, completed, balance: Math.max(total - completed, 0), count: started.length },
        purchase: { planned: purchasePlanned, done: purchaseDone },
        supply: { planned: supplyPlanned, done: supplyDone },
        service: { planned: servicePlanned, done: serviceDone },
      } satisfies DashboardCharts;
    })()
      .then((d) => {
        if (cancelled) return;
        setData(d);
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
  }, [projectId, reloadToken]);

  const refetch = useCallback(() => setReloadToken((t) => t + 1), []);
  return { status, error, data, refetch };
}
