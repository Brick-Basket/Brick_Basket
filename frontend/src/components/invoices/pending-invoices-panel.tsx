"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatINR, formatDate } from "@/lib/utils/format";
import { useVendors } from "@/hooks/use-vendors";
import { useProjects } from "@/hooks/use-projects";
import type { PendingInvoiceSummary } from "@/types/domain/invoice";

/**
 * "Goods Received — Pending Invoice" banner at the top of the Invoices
 * section (`/admin/finance/payments`). Direct stakeholder feedback: "the
 * GRN I recorded, its receipt was not showing in this tab, whatever
 * amount we will have to pay must be showing in this payment module."
 * GRN (goods received) and Invoice (what's billed) are deliberately
 * separate entities — a GRN never auto-creates an Invoice, since the
 * actual vendor invoice number/date/amount are real-world paper the
 * owner still has to enter — but until now nothing connected the two on
 * screen, so a received PO with no invoice yet was simply invisible here.
 * This panel lists every issued PO with a GRN recorded and no Invoice
 * yet, with the GRN-derived received value as a starting-point amount,
 * and an "Add Invoice" shortcut that prefills `InvoiceForm`. Renders
 * nothing once every received PO has been invoiced — see
 * `InvoiceAdapter.listPendingInvoices`'s own header comment for the full
 * reasoning and `usePendingInvoices` for the hook backing it.
 */
export function PendingInvoicesPanel({
  items,
  onAddInvoice,
}: {
  items: PendingInvoiceSummary[];
  onAddInvoice: (summary: PendingInvoiceSummary) => void;
}) {
  const { result: vendorsResult } = useVendors({});
  const allVendors = vendorsResult?.items ?? [];
  const { projects: allProjects } = useProjects();

  if (items.length === 0) return null;

  return (
    <div className="flex flex-col gap-3 rounded-card border border-warning/30 bg-warning/5 p-4">
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
        <div>
          <p className="text-sm font-medium text-ink">Goods received, not yet invoiced ({items.length})</p>
          <p className="text-xs text-ink-muted">
            These Purchase Orders have at least one GRN recorded but no Invoice yet — add one so the amount owed shows up below.
          </p>
        </div>
      </div>
      <div className="flex flex-col divide-y divide-border">
        {items.map((item) => {
          const vendor = allVendors.find((v) => v.id === item.vendorId);
          const project = allProjects.find((p) => p.id === item.projectId);
          return (
            <div key={item.purchaseOrderId} className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div>
                <p className="text-sm font-medium text-ink">{item.poNumber}</p>
                <p className="text-xs text-ink-muted">
                  {vendor?.tradeName ?? "Unknown vendor"} · {project?.name ?? "Unknown project"} · {item.grnCount} GRN{item.grnCount === 1 ? "" : "s"}, last
                  received {formatDate(item.lastReceivedAt)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-xs text-ink-muted">Received value</p>
                  <p className="text-sm font-semibold text-ink">{formatINR(item.receivedValue)}</p>
                </div>
                <Button type="button" size="sm" onClick={() => onAddInvoice(item)}>
                  Add Invoice
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
