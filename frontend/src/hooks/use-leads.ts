"use client";

import { useCallback, useEffect, useState } from "react";
import { leadsAdapter, type LeadListParams, type LeadListResult } from "@/lib/api/adapters/leads-adapter";
import { customersAdapter } from "@/lib/api/adapters/customers-adapter";
import type { Customer } from "@/types/domain/customer";
import type { CreateLeadInput, Lead, LeadStatus, UpdateLeadInput } from "@/types/domain/lead";
import type { LeadActivity } from "@/types/domain/lead-activity";

type Status = "idle" | "loading" | "success" | "error";

/**
 * Lists leads for `/admin/leads` (table + Kanban share this one hook —
 * Kanban requests a large `pageSize` to see every status column at once).
 * React Query-shaped: swapping to a real `useQuery` later only touches this
 * file's internals.
 */
export function useLeads(params: LeadListParams) {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LeadListResult | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const paramsKey = JSON.stringify(params);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setError(null);
    leadsAdapter
      .list(JSON.parse(paramsKey))
      .then((res) => {
        if (cancelled) return;
        setResult(res);
        setStatus("success");
      })
      .catch((e) => {
        if (cancelled) return;
        setStatus("error");
        setError(e instanceof Error ? e.message : "Could not load leads. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [paramsKey, reloadToken]);

  const refetch = useCallback(() => setReloadToken((t) => t + 1), []);

  return { status, error, result, refetch };
}

/** Single-lead detail + its follow-up activity log, for the detail drawer. */
export function useLead(id: string | null) {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [lead, setLead] = useState<Lead | null>(null);
  const [activities, setActivities] = useState<LeadActivity[]>([]);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!id) {
      setLead(null);
      setActivities([]);
      setStatus("idle");
      return;
    }
    let cancelled = false;
    setStatus("loading");
    setError(null);
    Promise.all([leadsAdapter.get(id), leadsAdapter.listActivities(id)])
      .then(([foundLead, foundActivities]) => {
        if (cancelled) return;
        setLead(foundLead);
        setActivities(foundActivities);
        setStatus("success");
      })
      .catch((e) => {
        if (cancelled) return;
        setStatus("error");
        setError(e instanceof Error ? e.message : "Could not load this lead. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [id, reloadToken]);

  const refetch = useCallback(() => setReloadToken((t) => t + 1), []);

  return { status, error, lead, activities, refetch };
}

/**
 * Create a manually-captured lead (a call, a walk-in).
 *
 * FRONTEND IMPLEMENTATION DECISION (post-Part-20 stabilization pass, Phase
 * 10/13 fix): `LeadForm` used to call `leadsAdapter.create()` directly —
 * the one component in this app that bypassed the
 * Component → hook → adapter boundary every other module follows, and
 * with no try/catch, so a failed create had no error path at all (it would
 * have surfaced as an uncaught promise rejection, not `submitError`). This
 * hook restores both: the adapter boundary, and a caught, user-visible
 * error consistent with `useUpdateLead`/every other mutation hook in this
 * app.
 */
export function useCreateLead() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async (input: CreateLeadInput) => {
    setStatus("loading");
    setError(null);
    try {
      const created = await leadsAdapter.create(input);
      setStatus("success");
      return created;
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "Could not create this lead. Please try again.");
      return null;
    }
  }, []);

  return { submit, status, error };
}

/** Update lead fields (edit form, assignment). */
export function useUpdateLead() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async (id: string, patch: UpdateLeadInput) => {
    setStatus("loading");
    setError(null);
    try {
      const updated = await leadsAdapter.update(id, patch);
      setStatus("success");
      return updated;
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "Could not save changes. Please try again.");
      return null;
    }
  }, []);

  return { submit, status, error };
}

/** Pipeline-status transitions (table row action, Kanban column move). */
export function useTransitionLead() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async (id: string, next: LeadStatus) => {
    setStatus("loading");
    setError(null);
    try {
      const updated = await leadsAdapter.transition(id, next);
      setStatus("success");
      return updated;
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "Could not update status. Please try again.");
      return null;
    }
  }, []);

  return { submit, status, error };
}

/**
 * One-click "Convert to Customer" (`claude/REFERENCE_SITE_ADMIN_AUDIT.md`
 * gap #6, confirmed against the actual code: `customers/new` previously
 * only ever supported "without first converting a lead" — nothing in
 * this app auto-created a Customer from a Lead's own data before this).
 * Composes two existing adapters rather than adding a third one: creates a
 * `Customer` pre-filled from the lead's `name`/`email`/`phone`, stamped
 * with `leadId` so the relationship survives (`Customer.leadId` already
 * existed for exactly this), then transitions the source lead to
 * `"converted"`. If the transition step fails after the customer was
 * already created, the error surfaces but the customer record stands —
 * never silently rolled back, since a partially-failed convert still
 * leaves real, useful data behind (the same "favor keeping real data over
 * a clean-looking failure" judgment call `StockForm`'s uom migration used).
 */
export function useConvertLeadToCustomer() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async (lead: Lead, actor: { id: string; name: string }): Promise<Customer | null> => {
    setStatus("loading");
    setError(null);
    try {
      // Re-use an existing Customer with the same e-mail instead of creating
      // a duplicate (e.g. the person was already added directly, or a previous
      // conversion half-failed) — a duplicate would split their contracts
      // across two records and one of them would never reach their portal.
      const existing = await customersAdapter.findByEmail(lead.email);
      const customer =
        existing ??
        (await customersAdapter.create(
          {
            name: lead.name,
            email: lead.email,
            phone: lead.phone,
            leadId: lead.id,
          },
          actor,
        ));
      await leadsAdapter.transition(lead.id, "converted");
      setStatus("success");
      return customer;
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "Could not convert this lead to a customer. Please try again.");
      return null;
    }
  }, []);

  return { submit, status, error };
}

/** Appends a follow-up note to a lead's activity log. */
export function useAddLeadActivity() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async (leadId: string, message: string, author: { id: string; name: string }) => {
    setStatus("loading");
    setError(null);
    try {
      const activity = await leadsAdapter.addActivity(leadId, message, author);
      setStatus("success");
      return activity;
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "Could not add the note. Please try again.");
      return null;
    }
  }, []);

  return { submit, status, error };
}
