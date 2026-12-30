"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/domain/status-badge";
import { ErrorState } from "@/components/domain/error-state";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { ConfirmationDialog } from "@/components/domain/confirmation-dialog";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { usePermission } from "@/lib/permissions/use-permission";
import { useSession } from "@/components/providers/auth-provider";
import { useRFQ, useSetVendorQuote, useRemoveVendorQuote, useSelectVendor, useFinalizeRFQ, useUpdateRFQ } from "@/hooks/use-rfq";
import { rfqAdapter } from "@/lib/api/adapters/rfq-adapter";
import { useVendors } from "@/hooks/use-vendors";
import { usePurchaseOrders, useClaimedRfqLineIds } from "@/hooks/use-purchase-orders";
import { getRfqRequisitionIds, isLineFinalized, isLineReadyToFinalize } from "@/lib/utils/rfq-lines";
import { useRequisitions } from "@/hooks/use-requisitions";
import { RFQComparisonTable } from "@/components/rfq/rfq-comparison-table";
import { useOrderBalances } from "@/hooks/use-order-balances";
import { RFQVendorQuoteForm } from "@/components/rfq/rfq-vendor-quote-form";
import { RFQ_STATUS_CONFIG } from "@/components/rfq/rfq-status-config";
import { PO_STATUS_CONFIG } from "@/components/po/po-status-config";
import { formatDateTime } from "@/lib/utils/format";
import { useProject } from "@/hooks/use-projects";
import { ADMIN_ROUTES } from "@/lib/constants/routes";
import type { RFQVendorQuote } from "@/types/domain/rfq";
import type { Vendor } from "@/types/domain/vendor";

/**
 * Read + comparison surface for a single RFQ, used by
 * `/admin/supply-chain/rfqs/[id]`. No customer-facing counterpart — the
 * owner requirements don't call for one, same as Requisitions (Part 8).
 *
 * The "Create PO" action below (one per finalized vendor group) is the
 * explicit RFQ → Purchase Order hand-off Document 2 asked to confirm
 * exists — it was already wired here before that correction and needed
 * no further change.
 */
export function RFQDetail({
  rfqId,
  onOpenRequisition,
  onOpenPurchaseOrder,
}: {
  rfqId: string;
  onOpenRequisition?: (requisitionId: string) => void;
  onOpenPurchaseOrder?: (purchaseOrderId: string) => void;
}) {
  const router = useRouter();
  const { session } = useSession();
  const canEdit = usePermission("rfq:compare");
  const { status, error, rfq, lines, quotes, refetch } = useRFQ(rfqId);
  const { balances: orderBalances } = useOrderBalances(rfq ?? null, lines);
  const { result: vendorsResult } = useVendors({ page: 1, pageSize: 200, sortBy: "tradeName", sortDir: "asc" });
  // Backs the per-vendor-group "Create PO" / "View PO" links below — wires
  // the explicit RFQ → Purchase Order hand-off (Part 10) the same way
  // Part 9 wired Requisition → RFQ.
  const { result: poLookup } = usePurchaseOrders({ rfqId, pageSize: 50 });
  const claimedLineIds = useClaimedRfqLineIds(rfqId, poLookup);

  const { submit: setQuote, status: setQuoteStatus, error: setQuoteError, } = useSetVendorQuote();
  const { submit: removeQuote, status: removeQuoteStatus, error: removeQuoteError } = useRemoveVendorQuote();
  const { submit: selectVendor, status: selectVendorStatus, error: selectVendorError } = useSelectVendor();
  const { submit: finalize, status: finalizeStatus, error: finalizeError } = useFinalizeRFQ();
  const { submit: updateTax, status: updateTaxStatus, error: updateTaxError } = useUpdateRFQ();

  const [addingQuoteForLine, setAddingQuoteForLine] = useState<string | null>(null);
  const [confirmFinalize, setConfirmFinalize] = useState(false);
  // Items the purchaser has un-ticked — every item that is ready (open, vendor
  // selected) is ticked by default, so the common case needs no extra clicks.
  const [unpickedLineIds, setUnpickedLineIds] = useState<Set<string>>(new Set());
  const [editingTax, setEditingTax] = useState(false);
  const [taxInput, setTaxInput] = useState("");
  // Called unconditionally, before the loading/error early returns below —
  // `rfq` may still be undefined on the first render (Rules of Hooks).
  const { project } = useProject(rfq?.projectId ?? null);
  // OPEN_QUESTIONS #105: requisition numbers for the header links and the "From" column.
  const { result: requisitionsResult } = useRequisitions({ pageSize: 100 });

  if (status === "loading") {
    return (
      <div className="flex flex-col gap-4">
        <LoadingSkeleton className="h-6 w-1/2" />
        <LoadingSkeleton className="h-24 w-full" />
        <LoadingSkeleton className="h-64 w-full" />
      </div>
    );
  }

  if (status === "error" || !rfq) {
    return <ErrorState title="Could not load this quote comparison" description={error ?? undefined} onRetry={refetch} />;
  }

  const actor = session ? { id: session.user.id, name: session.user.name } : null;
  const vendors = vendorsResult?.items ?? [];
  const vendorsById: Record<string, Vendor> = {};
  for (const v of vendors) vendorsById[v.id] = v;

  const quotesByLine: Record<string, RFQVendorQuote[]> = {};
  for (const q of quotes) {
    (quotesByLine[q.rfqLineId] ??= []).push(q);
  }

  // Item-by-item finalization (OPEN_QUESTIONS #104): an item can be finalized
  // — and ordered — as soon as it has a selected vendor, without waiting for
  // quotes on the other items.
  const finalizedLineIds = new Set(lines.filter((l) => isLineFinalized(rfq, l)).map((l) => l.id));
  const openLines = lines.filter((l) => !finalizedLineIds.has(l.id));
  const readyLines = lines.filter((l) => isLineReadyToFinalize(rfq, l));
  const pickedLines = readyLines.filter((l) => !unpickedLineIds.has(l.id));
  const pickedLineIds = new Set(pickedLines.map((l) => l.id));
  const finalizingAllOpen = openLines.length > 0 && pickedLines.length === openLines.length;
  const togglePick = (lineId: string) =>
    setUnpickedLineIds((prev) => {
      const next = new Set(prev);
      if (next.has(lineId)) next.delete(lineId);
      else next.add(lineId);
      return next;
    });
  const busy = setQuoteStatus === "loading" || removeQuoteStatus === "loading" || selectVendorStatus === "loading";

  // Distinct vendor groups among this RFQ's selected lines — one Purchase
  // Order per group (Part 10), never one PO per RFQ. Computed here rather
  // than stored, same "computed-not-stored" approach as the comparison
  // table's derived figures.
  // Only finalized items appear here; `orderedCount` of them already sit on a
  // Purchase Order, `lineCount - orderedCount` still need one.
  const vendorGroups: { vendorId: string; lineCount: number; orderedCount: number }[] = [];
  {
    const counts = new Map<string, { lineCount: number; orderedCount: number }>();
    for (const l of lines) {
      if (!l.selectedVendorId || !finalizedLineIds.has(l.id)) continue;
      const c = counts.get(l.selectedVendorId) ?? { lineCount: 0, orderedCount: 0 };
      c.lineCount += 1;
      if (claimedLineIds.has(l.id)) c.orderedCount += 1;
      counts.set(l.selectedVendorId, c);
    }
    for (const [vendorId, c] of counts) vendorGroups.push({ vendorId, ...c });
  }
  const activeLine = addingQuoteForLine ? lines.find((l) => l.id === addingQuoteForLine) : undefined;
  const activeLineQuotedVendorIds = new Set((activeLine ? quotesByLine[activeLine.id] : [])?.map((q) => q.vendorId) ?? []);
  const availableVendorsForActiveLine = vendors.filter((v) => !activeLineQuotedVendorIds.has(v.id));

  // Document 2 correction: `values.file` is the vendor's optional
  // offer/quotation attachment — passed straight through to the adapter,
  // see `RFQVendorQuoteForm`/`RFQAdapter.setVendorQuote`.
  //
  // docs/OPEN_QUESTIONS.md #87(a): `values.freight`/`loadingCharges`/
  // `otherCharges` are the optional landed-cost components, bundled into
  // one `charges` object for `setQuote` — all `undefined` when the
  // purchaser left them blank, so this call is unchanged for any quote
  // that doesn't use them.
  const handleAddQuote = async (values: {
    vendorId: string;
    rate: number;
    file: File | null;
    freight?: number;
    loadingCharges?: number;
    otherCharges?: number;
  }) => {
    if (!actor || !addingQuoteForLine) return;
    const { vendorId, rate, file, ...charges } = values;
    const result = await setQuote(rfq.id, addingQuoteForLine, vendorId, rate, actor, file, charges);
    if (result) {
      setAddingQuoteForLine(null);
      refetch();
    }
  };

  // FRONTEND IMPLEMENTATION DECISION (post-Part-20 stabilization pass, Phase
  // 13): guarded on the mutation's return value, same as every other action
  // in this pass — a failed remove/select used to refetch unconditionally,
  // which isn't a false-success (nothing closes/navigates here) but did
  // silently swallow the error. `removeQuoteError`/`selectVendorError` are
  // now surfaced in the comparison table header, see below.
  const handleRemoveQuote = async (lineId: string, vendorId: string) => {
    if (!actor) return;
    const result = await removeQuote(rfq.id, lineId, vendorId, actor);
    if (result) refetch();
  };

  const handleSelectVendor = async (lineId: string, vendorId: string | null) => {
    if (!actor) return;
    const result = await selectVendor(rfq.id, lineId, vendorId, actor);
    if (result) refetch();
  };

  const handleFinalize = async () => {
    if (!actor) return;
    const result = await finalize(rfq.id, actor, pickedLines.map((l) => l.id));
    if (result) {
      setConfirmFinalize(false);
      setUnpickedLineIds(new Set());
      refetch();
    }
  };

  const handleSaveTax = async () => {
    if (!actor) return;
    const value = Number(taxInput);
    if (Number.isNaN(value)) return;
    const result = await updateTax(rfq.id, { taxPercent: value }, actor);
    if (result) {
      setEditingTax(false);
      refetch();
    }
  };

  const sourceRequisitionIds = getRfqRequisitionIds(rfq);
  const requisitionLabels: Record<string, string> = {};
  for (const r of requisitionsResult?.items ?? []) requisitionLabels[r.id] = r.requisitionNumber;
  const multiRequisition = sourceRequisitionIds.length > 1;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{rfq.rfqNumber}</p>
          <h2 className="font-heading text-xl font-semibold text-ink">{project?.name ?? "Quote Comparison"}</h2>
          <p className="text-sm text-ink-muted">
            Prepared by {rfq.preparedByName}
            {onOpenRequisition && (
              <>
                {" · "}
                {multiRequisition ? "Source requisitions: " : "Source requisition: "}
                {sourceRequisitionIds.map((id, i) => (
                  <span key={id}>
                    {i > 0 && ", "}
                    <button type="button" className="text-brand-red underline-offset-2 hover:underline" onClick={() => onOpenRequisition(id)}>
                      {requisitionLabels[id] ?? "View requisition"}
                    </button>
                  </span>
                ))}
              </>
            )}
          </p>
        </div>
        <StatusBadge status={rfq.status} config={RFQ_STATUS_CONFIG} />
      </div>

      <div className="flex items-center gap-2 rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-sm text-ink-muted">
        <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden />
        All rates, amounts and savings in this comparison are demo/mock values for UI demonstration only — not real client or vendor pricing.
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
          <div>
            <p className="text-xs text-ink-muted">Applicable Tax</p>
            {!editingTax ? (
              <p className="text-ink">{rfq.taxPercent}%</p>
            ) : (
              <div className="mt-1 flex items-center gap-2">
                <Input
                  type="number"
                  step="any"
                  value={taxInput}
                  onChange={(e) => setTaxInput(e.target.value)}
                  className="h-9 w-24"
                  aria-label="Applicable tax percent"
                />
                <Button size="sm" onClick={handleSaveTax} disabled={updateTaxStatus === "loading"}>
                  Save
                </Button>
                <Button size="sm" variant="outline" onClick={() => setEditingTax(false)} disabled={updateTaxStatus === "loading"}>
                  Cancel
                </Button>
              </div>
            )}
            {updateTaxError && <p className="mt-1 text-xs text-error">{updateTaxError}</p>}
          </div>
          {canEdit && rfq.status === "draft" && !editingTax && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setTaxInput(String(rfq.taxPercent));
                setEditingTax(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden />
              Edit Tax
            </Button>
          )}
        </CardContent>
      </Card>

      <div>
        <h3 className="mb-3 font-heading text-sm font-semibold text-ink">Quote Comparison</h3>
        {(removeQuoteError || selectVendorError) && (
          <p role="alert" className="mb-3 text-sm text-error">
            {removeQuoteError || selectVendorError}
          </p>
        )}
        <RFQComparisonTable
          rfq={rfq}
          lines={lines}
          quotesByLine={quotesByLine}
          vendorsById={vendorsById}
          canEdit={canEdit && rfq.status !== "finalized"}
          showFinalizeColumn={rfq.status !== "finalized"}
          finalizedLineIds={finalizedLineIds}
          pickedLineIds={pickedLineIds}
          onTogglePick={togglePick}
          requisitionLabels={multiRequisition ? requisitionLabels : undefined}
          onOpenRequisition={onOpenRequisition}
          onAddQuoteClick={setAddingQuoteForLine}
          onRemoveQuote={handleRemoveQuote}
          onSelectVendor={handleSelectVendor}
          getQuotePreviewUrl={(quoteId) => rfqAdapter.getQuotePreviewUrl(quoteId)}
          busy={busy}
          balances={orderBalances}
        />
      </div>

      {rfq.status !== "finalized" && (
        <PermissionGuard permission="rfq:compare">
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
              <div className="text-sm text-ink-muted">
                <p>
                  {readyLines.length === 0
                    ? "Select a vendor for an item above to make it ready to finalize."
                    : `${readyLines.length} of ${openLines.length} open item${openLines.length === 1 ? " is" : "s are"} ready (vendor selected). ${pickedLines.length} ticked.`}
                </p>
                <p className="mt-0.5 text-xs">
                  You can finalize items one at a time — items you finalize can go to a Purchase Order straight away, and the others stay open for quotes.
                </p>
              </div>
              {finalizeError && <p className="text-sm text-error">{finalizeError}</p>}
              <Button onClick={() => setConfirmFinalize(true)} disabled={pickedLines.length === 0 || finalizeStatus === "loading"}>
                {finalizingAllOpen ? "Finalize Quote" : `Finalize ${pickedLines.length} Item${pickedLines.length === 1 ? "" : "s"}`}
              </Button>
            </CardContent>
          </Card>
        </PermissionGuard>
      )}

      {vendorGroups.length > 0 && (
        <div>
          <h3 className="mb-3 font-heading text-sm font-semibold text-ink">Purchase Orders</h3>
          <div className="flex flex-col gap-2">
            {vendorGroups.map((group) => {
              const vendorPOs = (poLookup?.items ?? []).filter((po) => po.vendorId === group.vendorId);
              const vendor = vendorsById[group.vendorId];
              const toOrder = group.lineCount - group.orderedCount;
              return (
                <Card key={group.vendorId}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
                    <div>
                      <p className="font-medium text-ink">{vendor?.tradeName ?? "Unknown vendor"}</p>
                      <p className="text-xs text-ink-muted">
                        {group.lineCount} finalized item{group.lineCount === 1 ? "" : "s"}
                        {group.orderedCount > 0 ? ` · ${group.orderedCount} on a Purchase Order` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {vendorPOs.map((po) => (
                        <div key={po.id} className="flex items-center gap-2">
                          <StatusBadge status={po.status} config={PO_STATUS_CONFIG} />
                          <PermissionGuard permission="po:read">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => (onOpenPurchaseOrder ? onOpenPurchaseOrder(po.id) : router.push(`${ADMIN_ROUTES.purchaseOrders}/${po.id}`))}
                            >
                              View PO
                            </Button>
                          </PermissionGuard>
                        </div>
                      ))}
                      {toOrder > 0 && (
                        <PermissionGuard permission="po:create">
                          <Button size="sm" onClick={() => router.push(`${ADMIN_ROUTES.purchaseOrders}/new?rfqId=${rfq.id}&vendorId=${group.vendorId}`)}>
                            Create PO{vendorPOs.length > 0 ? ` for ${toOrder} more item${toOrder === 1 ? "" : "s"}` : ""}
                          </Button>
                        </PermissionGuard>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-ink-muted">Created</dt>
          <dd className="text-ink">{formatDateTime(rfq.createdAt)}</dd>
        </div>
        {rfq.finalizedAt && (
          <div>
            <dt className="text-xs text-ink-muted">Finalized</dt>
            <dd className="text-ink">{formatDateTime(rfq.finalizedAt)}</dd>
          </div>
        )}
      </dl>

      <Dialog open={!!addingQuoteForLine} onClose={() => setAddingQuoteForLine(null)} title="Add Vendor Quote" description={activeLine?.description}>
        <RFQVendorQuoteForm
          availableVendors={availableVendorsForActiveLine}
          onCancel={() => setAddingQuoteForLine(null)}
          onSubmit={handleAddQuote}
          submitting={setQuoteStatus === "loading"}
          error={setQuoteError}
        />
      </Dialog>

      <ConfirmationDialog
        open={confirmFinalize}
        onClose={() => setConfirmFinalize(false)}
        onConfirm={handleFinalize}
        title={finalizingAllOpen ? "Finalize this quote?" : `Finalize ${pickedLines.length} item${pickedLines.length === 1 ? "" : "s"}?`}
        description={
          finalizingAllOpen
            ? "Locks the remaining items and their vendor selections — Purchase Orders pick up from here. Their quotes and selections can no longer be changed afterward."
            : `Locks the ${pickedLines.length} ticked item${pickedLines.length === 1 ? "" : "s"} and ${pickedLines.length === 1 ? "its" : "their"} vendor selection so ${pickedLines.length === 1 ? "it" : "they"} can go to a Purchase Order. The other ${openLines.length - pickedLines.length} item${openLines.length - pickedLines.length === 1 ? " stays" : "s stay"} open for quotes. Locked items can no longer be changed, and the applicable tax is fixed from now on.`
        }
        confirmLabel="Finalize"
        loading={finalizeStatus === "loading"}
        // BUG FIX: `finalizeError` was already tracked and rendered on the
        // page body (below the "Finalize RFQ" button), but never passed
        // here — so on a failed finalize, the dialog correctly stayed open
        // (handleFinalize already gates on the result) but its own error
        // text rendered behind the open modal's backdrop, invisible to
        // whoever was looking at the dialog they were still staring at.
        error={finalizeError}
      />
    </div>
  );
}
