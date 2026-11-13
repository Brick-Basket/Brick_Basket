"use client";

import { CustomerLink } from "@/components/customers/customer-link";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatINR, formatDate } from "@/lib/utils/format";
import { useCustomers } from "@/hooks/use-customers";
import { useProjects } from "@/hooks/use-projects";
import type { OutstandingContractSummary } from "@/types/domain/contract";

/**
 * "Contracts with amount outstanding" banner at the top of the Receipts
 * tab (`/admin/finance/payments`). Owner "everything interconnected"
 * connectivity follow-up to the Invoices & Payments tab's "Goods
 * Received — Pending Invoice" panel (`PendingInvoicesPanel`): that panel
 * surfaces vendor money BrickBasket still owes; this one surfaces
 * customer money still owed *to* BrickBasket — every accepted Contract
 * whose recorded receipts don't yet add up to its full value, with the
 * remaining balance as a starting-point amount and an "Add Receipt"
 * shortcut that prefills `PaymentForm`. Renders nothing once every
 * accepted contract has been fully received — see
 * `payment-math.ts`'s `getOutstandingContracts` for the full reasoning.
 */
export function OutstandingContractsPanel({
  items,
  onAddReceipt,
}: {
  items: OutstandingContractSummary[];
  onAddReceipt: (summary: OutstandingContractSummary) => void;
}) {
  const { customers: allCustomers } = useCustomers();
  const { projects: allProjects } = useProjects();

  if (items.length === 0) return null;

  return (
    <div className="flex flex-col gap-3 rounded-card border border-warning/30 bg-warning/5 p-4">
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
        <div>
          <p className="text-sm font-medium text-ink">Contracts with amount outstanding ({items.length})</p>
          <p className="text-xs text-ink-muted">
            These accepted Contracts haven&apos;t been fully received yet — add a receipt as payments come in.
          </p>
        </div>
      </div>
      <div className="flex flex-col divide-y divide-border">
        {items.map((item) => {
          const customer = allCustomers.find((c) => c.id === item.customerId);
          const project = item.projectId ? allProjects.find((p) => p.id === item.projectId) : undefined;
          return (
            <div key={item.contractId} className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div>
                <p className="text-sm font-medium text-ink">{item.contractNumber}</p>
                <p className="text-xs text-ink-muted">
                  {customer ? <CustomerLink customerId={customer.id} name={customer.name} /> : "Unknown customer"} · {project?.name ?? "No project"} ·{" "}
                  {item.totalReceived > 0 ? `${formatINR(item.totalReceived)} received, last ${formatDate(item.lastReceivedAt)}` : "Nothing received yet"}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-xs text-ink-muted">Outstanding</p>
                  <p className="text-sm font-semibold text-ink">{formatINR(item.outstandingAmount)}</p>
                </div>
                <Button type="button" size="sm" onClick={() => onAddReceipt(item)}>
                  Add Receipt
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
