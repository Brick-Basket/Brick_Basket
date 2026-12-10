"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { leadsAdapter } from "@/lib/api/adapters/leads-adapter";
import { customersAdapter } from "@/lib/api/adapters/customers-adapter";
import { contractsAdapter } from "@/lib/api/adapters/contracts-adapter";
import type { Lead } from "@/types/domain/lead";
import type { Customer } from "@/types/domain/customer";
import type { Contract } from "@/types/domain/contract";

type Status = "idle" | "loading" | "success" | "error";

export interface LeadContractLink {
  lead: Lead;
  customer: Customer | null;
  /** Every contract tied to this lead (by `Contract.leadId`) or, failing that, to the lead's Customer. Newest first. */
  contracts: Contract[];
  /** The contract to surface — the newest one, or `null` while contract conversion is still pending. */
  latest: Contract | null;
}

/**
 * Lead -> Customer -> Contract chain for every converted lead (Final Query
 * #2: "whenever any lead is getting converted, the same should move to
 * contracts for contract conversion and after that contract should reflect
 * there after processing of contract"). Powers the "Converted leads —
 * contract conversion" queue on `/admin/contracts` and the contract badge
 * on the Leads table/drawer, so a lead and its contract always show the
 * same state.
 */
export function useLeadContractLinks() {
  const [status, setStatus] = useState<Status>("idle");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    Promise.all([
      leadsAdapter.list({ status: "converted", pageSize: 1000, sortBy: "updatedAt", sortDir: "desc" }),
      customersAdapter.list(),
      contractsAdapter.list({ pageSize: 1000 }),
    ])
      .then(([l, c, k]) => {
        if (cancelled) return;
        setLeads(l.items);
        setCustomers(c);
        setContracts(k.items);
        setStatus("success");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const refetch = useCallback(() => setReloadToken((t) => t + 1), []);

  const links = useMemo<LeadContractLink[]>(() => {
    return leads.map((lead) => {
      const customer = customers.find((c) => c.leadId === lead.id) ?? null;
      const mine = contracts
        .filter((k) => k.leadId === lead.id || (customer !== null && k.customerId === customer.id))
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      return { lead, customer, contracts: mine, latest: mine[0] ?? null };
    });
  }, [leads, customers, contracts]);

  const byLeadId = useMemo(() => new Map(links.map((l) => [l.lead.id, l])), [links]);

  return { status, links, byLeadId, refetch };
}
