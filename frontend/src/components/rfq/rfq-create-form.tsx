"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FormField } from "@/components/ui/form-field";
import { EmptyState } from "@/components/domain/empty-state";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { useSession } from "@/components/providers/auth-provider";
import { useRequisitions, useRequisitionsLines } from "@/hooks/use-requisitions";
import { useRFQClaims, useCreateRFQ } from "@/hooks/use-rfq";
import { useProjects } from "@/hooks/use-projects";
import { ADMIN_ROUTES } from "@/lib/constants/routes";

/**
 * Creates a Quote Comparison from approved requisitions — "Requisition flows
 * to admin/purchaser."
 *
 * OPEN_QUESTIONS #105: a comparison can now take items from SEVERAL approved
 * requisitions of ONE project, picked item by item. An item can be in only one
 * comparison, so items already compared are shown greyed out with the
 * comparison they belong to. Reads `?requisitionId=` (set by the Requisition
 * page's "Create Quote Comparison" link) to pre-select that requisition's
 * project and tick its items that are still free.
 */
export function RFQCreateForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRequisitionId = searchParams.get("requisitionId") ?? undefined;

  const { session } = useSession();
  const { projects: allProjects } = useProjects();
  const { status: requisitionsStatus, result: requisitionsResult } = useRequisitions({
    status: "approved",
    pageSize: 100,
    sortBy: "createdAt",
    sortDir: "desc",
  });
  const { claims, status: claimsStatus } = useRFQClaims();
  const { submit: createRFQ, status: createStatus, error: createError } = useCreateRFQ();

  const approved = useMemo(() => requisitionsResult?.items ?? [], [requisitionsResult]);

  const [projectId, setProjectId] = useState<string>("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [taxPercent, setTaxPercent] = useState<string>("18");
  const [taxError, setTaxError] = useState<string | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [preselected, setPreselected] = useState(false);

  // Arriving from a requisition: choose its project first.
  useEffect(() => {
    if (!initialRequisitionId || projectId || approved.length === 0) return;
    const from = approved.find((r) => r.id === initialRequisitionId);
    if (from) setProjectId(from.projectId);
  }, [initialRequisitionId, projectId, approved]);

  const projectRequisitions = useMemo(() => approved.filter((r) => r.projectId === projectId), [approved, projectId]);
  const { linesByRequisition, status: linesStatus } = useRequisitionsLines(projectRequisitions.map((r) => r.id));

  const claimByItem = useMemo(() => new Map(claims.map((c) => [c.materialRequirementId, c])), [claims]);

  // Tick the arriving requisition's free items once, after its items load.
  useEffect(() => {
    if (preselected || !initialRequisitionId || linesStatus !== "success") return;
    const lines = linesByRequisition[initialRequisitionId];
    if (!lines) return;
    setPicked(new Set(lines.filter((l) => !claimByItem.has(l.id)).map((l) => l.id)));
    setPreselected(true);
  }, [preselected, initialRequisitionId, linesStatus, linesByRequisition, claimByItem]);

  const projectsWithRequisitions = useMemo(() => {
    const ids = Array.from(new Set(approved.map((r) => r.projectId)));
    return ids.map((id) => ({ id, name: allProjects.find((p) => p.id === id)?.name ?? "Unknown project" }));
  }, [approved, allProjects]);

  if (requisitionsStatus === "loading" || claimsStatus === "loading") {
    return <LoadingSkeleton className="h-64 w-full" />;
  }

  if (approved.length === 0) {
    return (
      <EmptyState
        title="No approved requisitions are ready for Quote Comparison"
        description="A quote comparison can only be created from items of an approved requisition — see Purchase / Material Requisition."
        action={
          <Button variant="outline" onClick={() => router.push(ADMIN_ROUTES.requisitions)}>
            View Requisitions
          </Button>
        }
      />
    );
  }

  const togglePick = (id: string) => {
    setSelectionError(null);
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const freeItemIds = (requisitionId: string) => (linesByRequisition[requisitionId] ?? []).filter((l) => !claimByItem.has(l.id)).map((l) => l.id);

  const toggleRequisition = (requisitionId: string) => {
    setSelectionError(null);
    const free = freeItemIds(requisitionId);
    setPicked((prev) => {
      const next = new Set(prev);
      const allPicked = free.length > 0 && free.every((id) => next.has(id));
      free.forEach((id) => (allPicked ? next.delete(id) : next.add(id)));
      return next;
    });
  };

  const changeProject = (value: string) => {
    setProjectId(value);
    setPicked(new Set());
    setSelectionError(null);
    setPreselected(true); // a manual project change cancels the pre-selection
  };

  const contributing = projectRequisitions.filter((r) => (linesByRequisition[r.id] ?? []).some((l) => picked.has(l.id)));

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    const tax = Number(taxPercent);
    if (taxPercent.trim() === "" || Number.isNaN(tax) || tax < 0 || tax > 100) {
      setTaxError("Tax must be between 0 and 100%");
      return;
    }
    setTaxError(null);
    if (picked.size === 0) {
      setSelectionError("Tick at least one item to compare.");
      return;
    }
    const created = await createRFQ(
      { requisitionIds: contributing.map((r) => r.id), materialRequirementIds: Array.from(picked), taxPercent: tax },
      { id: session.user.id, name: session.user.name },
    );
    if (created) router.push(`${ADMIN_ROUTES.rfqs}/${created.id}`);
  };

  const submitting = createStatus === "loading";

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <FormField
        label="Project"
        htmlFor="rfq-project"
        required
        hint="One quote comparison covers one project. You can combine items from several of its approved requisitions."
      >
        <Select id="rfq-project" value={projectId} onChange={(e) => changeProject(e.target.value)}>
          <option value="">Select a project…</option>
          {projectsWithRequisitions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </FormField>

      {projectId && (
        <div className="flex flex-col gap-3" aria-live="polite">
          <p className="text-sm font-medium text-ink">Items to compare</p>
          {linesStatus === "loading" ? (
            <LoadingSkeleton className="h-40 w-full" />
          ) : (
            projectRequisitions.map((r) => {
              const lines = linesByRequisition[r.id] ?? [];
              const free = freeItemIds(r.id);
              const allPicked = free.length > 0 && free.every((id) => picked.has(id));
              return (
                <fieldset key={r.id} className="rounded-md border border-border">
                  <legend className="sr-only">{r.requisitionNumber}</legend>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-3 py-2">
                    <span className="text-sm font-semibold text-ink">
                      {r.requisitionNumber}
                      <span className="ml-2 font-normal text-ink-muted">
                        {lines.length} item{lines.length === 1 ? "" : "s"}
                        {free.length < lines.length ? ` · ${lines.length - free.length} already in a comparison` : ""}
                      </span>
                    </span>
                    {free.length > 0 && (
                      <button type="button" className="text-xs text-brand-red underline-offset-2 hover:underline" onClick={() => toggleRequisition(r.id)}>
                        {allPicked ? "Clear this requisition" : "Select all free items"}
                      </button>
                    )}
                  </div>
                  <ul className="divide-y divide-border">
                    {lines.map((l) => {
                      const claim = claimByItem.get(l.id);
                      return (
                        <li key={l.id}>
                          <label className={`flex items-start gap-3 px-3 py-2 text-sm ${claim ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}>
                            <input
                              type="checkbox"
                              className="mt-0.5 h-4 w-4 accent-brand-red"
                              checked={picked.has(l.id)}
                              disabled={!!claim}
                              onChange={() => togglePick(l.id)}
                              aria-label={`${l.description}, ${l.quantity} ${l.uom}`}
                            />
                            <span className="flex-1">
                              <span className="text-ink">{l.description}</span>
                              <span className="ml-2 text-ink-muted">
                                {l.quantity} {l.uom}
                              </span>
                              {claim && <span className="ml-2 text-xs text-ink-muted">· already in {claim.rfqNumber}</span>}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
              );
            })
          )}
          {selectionError && <p className="text-sm text-error">{selectionError}</p>}
          {picked.size > 0 && (
            <p className="text-sm text-ink-muted">
              {picked.size} item{picked.size === 1 ? "" : "s"} from {contributing.length} requisition{contributing.length === 1 ? "" : "s"} selected.
            </p>
          )}
        </div>
      )}

      <FormField
        label="Applicable Tax (%)"
        htmlFor="rfq-tax"
        required
        error={taxError ?? undefined}
        hint="E.g. GST — applied to every line's computed total. Editable later while no item has been finalized."
      >
        <Input id="rfq-tax" type="number" step="any" invalid={!!taxError} value={taxPercent} onChange={(e) => setTaxPercent(e.target.value)} />
      </FormField>

      {createError && (
        <div className="flex items-center gap-2 rounded-md border border-error/30 bg-error/5 px-3 py-2 text-sm text-error">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          {createError}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.push(ADMIN_ROUTES.rfqs)} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting || !projectId}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          Create Quote Comparison
        </Button>
      </div>
    </form>
  );
}
