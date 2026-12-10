"use client";

import { useEffect, useState } from "react";
import { aceAdapter } from "@/lib/api/adapters/ace-adapter";
import { purchaseOrdersAdapter } from "@/lib/api/adapters/purchase-orders-adapter";
import { rfqAdapter } from "@/lib/api/adapters/rfq-adapter";
import type { RFQ, RFQLine } from "@/types/domain/rfq";

export interface OrderBalance {
  /** Total quantity planned for this item on the project (`ACEItem.quantity`) — the "scope qty". */
  scopeQty: number;
  /** Already on purchase orders (any status except rejected) for this project + item, from any RFQ. */
  orderedQty: number;
  /** `scopeQty - orderedQty`, never below 0 — what is still available to order. */
  balanceQty: number;
  /** Quantity on POs raised from *other* RFQs only — used to judge whether this RFQ's own qty would over-order. */
  orderedElsewhereQty: number;
}

/**
 * Scope quantity vs. already-ordered vs. balance-for-ordering per RFQ line
 * (Final Query #5: "under RFQ, Qty should reflect as scope qty & a column
 * should reflect where balance for ordering should reflect so that excess
 * ordering can be avoided"). Scope qty is the project's planned quantity for
 * the item on the Accepted Cost Estimate; ordered qty is summed from every
 * non-rejected Purchase Order on the same project whose RFQ line points at
 * the same ACE item. Lines with no ACE reference (free-entry "additional"
 * items) have no scope on record and are absent from the result map.
 */
/** Normalised key used to match a free-entry line to an ACE item by name + unit. */
const matchKey = (description: string, uom: string) =>
  `${description.trim().toLowerCase().replace(/\s+/g, " ")}|${uom.trim().toLowerCase()}`;

export function useOrderBalances(rfq: RFQ | null, lines: RFQLine[]) {
  const [balances, setBalances] = useState<Map<string, OrderBalance>>(new Map());
  const [loading, setLoading] = useState(false);

  const linesKey = lines.map((l) => `${l.id}:${l.aceItemId ?? ""}:${l.description}:${l.uom}:${l.quantity}`).join("|");

  useEffect(() => {
    if (!rfq || lines.length === 0) {
      setBalances(new Map());
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      const [aceRes, poRes] = await Promise.all([
        aceAdapter.list({ projectId: rfq.projectId, page: 1, pageSize: 10000 }),
        purchaseOrdersAdapter.list({ projectId: rfq.projectId, page: 1, pageSize: 10000 }),
      ]);
      const liveProjectPOs = poRes.items.filter((p) => p.status !== "rejected");
      const rfqIds = Array.from(new Set(liveProjectPOs.map((p) => p.rfqId)));
      const rfqLineSets = await Promise.all(rfqIds.map((id) => rfqAdapter.listLines(id)));
      // OPEN_QUESTIONS #97: a free-entry ("additional") line with no ACE
      // reference is matched to the project's ACE item with the same
      // description + unit, so it still gets a scope quantity and balance.
      const aceByNameUnit = new Map(aceRes.items.map((a) => [matchKey(a.itemDescription, a.uom), a.id]));
      const resolveAce = (l: RFQLine) => l.aceItemId ?? aceByNameUnit.get(matchKey(l.description, l.uom));
      const aceByRfqLine = new Map<string, string>();
      for (const set of rfqLineSets) for (const l of set) {
        const id = resolveAce(l);
        if (id) aceByRfqLine.set(l.id, id);
      }
      const poLineSets = await Promise.all(liveProjectPOs.map((p) => purchaseOrdersAdapter.listLineItems(p.id)));

      const orderedByAce = new Map<string, number>();
      const elsewhereByAce = new Map<string, number>();
      liveProjectPOs.forEach((po, i) => {
        for (const pl of poLineSets[i] ?? []) {
          const aceId = aceByRfqLine.get(pl.rfqLineId);
          if (!aceId) continue;
          orderedByAce.set(aceId, (orderedByAce.get(aceId) ?? 0) + pl.quantity);
          if (po.rfqId !== rfq.id) elsewhereByAce.set(aceId, (elsewhereByAce.get(aceId) ?? 0) + pl.quantity);
        }
      });

      const aceById = new Map(aceRes.items.map((a) => [a.id, a]));
      const out = new Map<string, OrderBalance>();
      for (const line of lines) {
        const resolvedAceId = resolveAce(line);
        if (!resolvedAceId) continue;
        const ace = aceById.get(resolvedAceId);
        if (!ace) continue;
        const orderedQty = orderedByAce.get(ace.id) ?? 0;
        out.set(line.id, {
          scopeQty: ace.quantity,
          orderedQty,
          balanceQty: Math.max(ace.quantity - orderedQty, 0),
          orderedElsewhereQty: elsewhereByAce.get(ace.id) ?? 0,
        });
      }
      if (!cancelled) {
        setBalances(out);
        setLoading(false);
      }
    })().catch(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rfq?.id, rfq?.projectId, linesKey]);

  return { balances, loading };
}
