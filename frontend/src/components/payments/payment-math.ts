import type { Payment } from "@/types/domain/payment";
import type { Contract, OutstandingContractSummary } from "@/types/domain/contract";
import type { Project } from "@/types/domain/project";

/**
 * Pure, render-time-only computations backing `Invoice.paymentStatus`, the
 * Contract-receipts summary on `/dashboard/payments`, and the Receipts
 * tab's "Contracts with amount outstanding" panel
 * (`OutstandingContractsPanel` — owner "everything interconnected"
 * connectivity follow-up to the GRN→Invoice panel) — none of it is ever
 * stored on `Invoice`/`Payment`/`Contract` themselves, matching the
 * "computed, not stored" convention `CostEntry`'s variance established
 * (Part 15).
 */

export type InvoicePaymentStatus = "unpaid" | "partially_paid" | "paid";

/** Sum of every `"payment"`-direction `Payment` referencing this invoice. */
export function getTotalPaidForInvoice(payments: Payment[], invoiceId: string): number {
  return payments
    .filter((p) => p.direction === "payment" && p.invoiceId === invoiceId)
    .reduce((sum, p) => sum + p.amount, 0);
}

/** Tax charged on an invoice: pre-tax `invoiceAmount` × `taxPercent` (0 when unset). */
export function getInvoiceTaxAmount(invoice: { invoiceAmount: number; taxPercent?: number }): number {
  return Math.round(invoice.invoiceAmount * (invoice.taxPercent ?? 0)) / 100;
}

/** Total payable on an invoice, INCLUDING tax. Payments settle this figure. */
export function getInvoiceTotal(invoice: { invoiceAmount: number; taxPercent?: number }): number {
  return invoice.invoiceAmount + getInvoiceTaxAmount(invoice);
}

/** `invoiceAmount` here is the amount to compare payments against — pass `getInvoiceTotal(invoice)`. */
export function getInvoicePaymentStatus(invoiceAmount: number, totalPaid: number): InvoicePaymentStatus {
  if (totalPaid <= 0) return "unpaid";
  if (totalPaid >= invoiceAmount) return "paid";
  return "partially_paid";
}

/** Sum of every `"receipt"`-direction `Payment` referencing this contract. */
export function getTotalReceivedForContract(payments: Payment[], contractId: string): number {
  return payments
    .filter((p) => p.direction === "receipt" && p.contractId === contractId)
    .reduce((sum, p) => sum + p.amount, 0);
}

/** Sum of `quantity × rate` across a contract's line items — the contract's total value. Repeats the inline calculation already used by `contract-table.tsx`/`cost-summary.tsx`/etc. as a named, reusable function for the computations below. */
export function getContractValue(contract: Contract): number {
  return contract.lineItems.reduce((sum, li) => sum + li.quantity * li.rate, 0);
}

/**
 * Every accepted contract with money still owed — value minus receipts
 * recorded so far — for the Receipts tab's outstanding-contracts panel.
 * Mirrors `InvoiceAdapter.listPendingInvoices` in spirit (surface what's
 * still owed before someone has to go looking) but needs no adapter
 * cross-call: a contract's value lives on the contract itself, so this is
 * a pure function over data the page already has via `useContracts` +
 * `useCustomerReceipts`. A contract already fully received (outstanding
 * <= 0) is left out, same as a fully-invoiced PO drops off the
 * pending-invoice panel. Caller is expected to pass only `status:
 * "accepted"` contracts — a receipt can only ever be recorded against one
 * (see `PaymentAdapter.create`), so an unaccepted contract would always
 * show 0 received and its full value as "outstanding", which is
 * misleading before it's even been accepted.
 */

/**
 * A project's total contract value, never stored on `Project` itself —
 * summed from `getContractValue` across every *accepted* contract tied to
 * it (a project can have more than one contract: see `contract_1`/`_2`/`_3`
 * all pointing at `proj_luxury_villa` in `mock/contracts.ts`). Backs the
 * Projects module (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #1) — same
 * "computed, not stored" convention as `getContractValue` itself.
 */
export function getProjectValue(projectId: string, contracts: Contract[]): number {
  return contracts
    .filter((c) => c.projectId === projectId && c.status === "accepted")
    .reduce((sum, c) => sum + getContractValue(c), 0);
}

/** Sum of every receipt recorded against any of this project's accepted contracts. */
export function getProjectTotalReceived(projectId: string, contracts: Contract[], payments: Payment[]): number {
  return contracts
    .filter((c) => c.projectId === projectId && c.status === "accepted")
    .reduce((sum, c) => sum + getTotalReceivedForContract(payments, c.id), 0);
}

/**
 * One row per `Project`, for the portfolio-wide Customer Payments view
 * (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #3). Reuses `getProjectValue`/
 * `getProjectTotalReceived` rather than re-deriving the same sums — this is
 * purely "run those two functions for every project and shape the result
 * for a table row."
 *
 * A handful of accepted contracts have no `projectId` at all (`Contract.
 * projectId` is optional — see e.g. `contract_4` in `mock/contracts.ts`,
 * accepted but never linked to a `Project`). Dropping that money from this
 * view would make its rows not add up to `getPortfolioTotals`' totals, so
 * any such contracts are rolled into one synthetic trailing row
 * (`projectId: null`) rather than silently excluded.
 */
export interface ProjectPaymentsSummary {
  projectId: string | null;
  projectName: string;
  /** Set only when every contract behind this row shares one customer — the synthetic "not linked to a project" row usually won't. */
  customerId?: string;
  contractValue: number;
  totalReceived: number;
  outstandingAmount: number;
}

export function getProjectPaymentsSummaries(projects: Project[], contracts: Contract[], payments: Payment[]): ProjectPaymentsSummary[] {
  const summaries: ProjectPaymentsSummary[] = projects.map((project) => {
    const contractValue = getProjectValue(project.id, contracts);
    const totalReceived = getProjectTotalReceived(project.id, contracts, payments);
    return {
      projectId: project.id,
      projectName: project.name,
      customerId: project.customerId,
      contractValue,
      totalReceived,
      outstandingAmount: contractValue - totalReceived,
    };
  });

  const unlinked = contracts.filter((c) => c.status === "accepted" && !c.projectId);
  if (unlinked.length > 0) {
    const contractValue = unlinked.reduce((sum, c) => sum + getContractValue(c), 0);
    const totalReceived = unlinked.reduce((sum, c) => sum + getTotalReceivedForContract(payments, c.id), 0);
    const customerIds = new Set(unlinked.map((c) => c.customerId));
    summaries.push({
      projectId: null,
      projectName: "Not linked to a project",
      customerId: customerIds.size === 1 ? unlinked[0]?.customerId : undefined,
      contractValue,
      totalReceived,
      outstandingAmount: contractValue - totalReceived,
    });
  }

  return summaries.sort((a, b) => b.outstandingAmount - a.outstandingAmount);
}

/**
 * Portfolio-wide stat-card totals — every accepted Contract's value and
 * every receipt recorded against one, regardless of whether that contract
 * is linked to a `Project`. Deliberately no "Overdue" figure alongside
 * these: this app has no payment due-date concept anywhere on `Contract`/
 * `Payment` (an auto-generated milestone schedule — gap #8 — would be
 * needed first, and it's a separate, not-yet-built, optional convenience)
 * — showing an "Overdue" number here would be fabricated, not computed.
 */
export function getPortfolioTotals(contracts: Contract[], payments: Payment[]): { totalValue: number; totalReceived: number; totalOutstanding: number } {
  const accepted = contracts.filter((c) => c.status === "accepted");
  const totalValue = accepted.reduce((sum, c) => sum + getContractValue(c), 0);
  const totalReceived = accepted.reduce((sum, c) => sum + getTotalReceivedForContract(payments, c.id), 0);
  return { totalValue, totalReceived, totalOutstanding: totalValue - totalReceived };
}

export function getOutstandingContracts(contracts: Contract[], payments: Payment[]): OutstandingContractSummary[] {
  const summaries: OutstandingContractSummary[] = [];
  for (const contract of contracts) {
    const contractValue = getContractValue(contract);
    const totalReceived = getTotalReceivedForContract(payments, contract.id);
    const outstandingAmount = contractValue - totalReceived;
    if (outstandingAmount <= 0) continue;

    const receipts = payments.filter((p) => p.direction === "receipt" && p.contractId === contract.id);
    const lastReceivedAt = receipts.reduce((latest, p) => (p.paymentDate > latest ? p.paymentDate : latest), "");

    summaries.push({
      contractId: contract.id,
      contractNumber: contract.contractNumber,
      title: contract.title,
      customerId: contract.customerId,
      projectId: contract.projectId,
      contractValue,
      totalReceived,
      outstandingAmount,
      lastReceivedAt,
    });
  }
  summaries.sort((a, b) => b.outstandingAmount - a.outstandingAmount);
  return summaries;
}
