/**
 * Vendor Invoice — Finance: Payments & Receipts, Part 16 (§8B).
 *
 * Owner requirements: "Capture PO/vendor code/invoice details/invoice
 * amount/invoice copy/payment details." This build splits that single
 * bullet into two entities, matching the ACE → Requisition → RFQ → PO
 * chain's precedent of one entity per hand-off stage: `Invoice` (this
 * file) captures what a vendor billed against an issued `PurchaseOrder`;
 * `Payment` (`payment.ts`) captures what was actually paid against it —
 * "payment details" is its own record, not a field on this one, because
 * a single invoice is very often settled across more than one payment
 * (the same "split delivery" reasoning GRN applied to POs in Part 11).
 *
 * `vendorId`/`projectId` are denormalized from the source `PurchaseOrder`
 * at creation (never a live join), the same snapshot convention every
 * earlier procurement-chain entity uses. Can only be created against a
 * `PurchaseOrder` whose `status === "issued"` — mirroring `GRN`'s rule
 * against the same field (Part 11).
 *
 * `invoiceCopy*` fields are metadata-only, no real file bytes — the same
 * treatment `Document` gives file metadata (Part 6), scaled down: this
 * module doesn't need Document's versioning/preview machinery, just a
 * record that a copy exists. **FRONTEND IMPLEMENTATION DECISION**, see
 * `docs/OPEN_QUESTIONS.md` #37.
 *
 * No stored status field — `paymentStatus` ("unpaid"/"partially_paid"/
 * "paid") is always computed at render time from the sum of `Payment`
 * rows referencing this invoice (`src/components/payments/payment-math.ts`),
 * never persisted — the same "computed, not stored" convention as
 * `CostEntry`'s variance (Part 15).
 */
export interface Invoice {
  id: string;
  /** → `PurchaseOrder.id` — must be `status: "issued"` at creation time. */
  purchaseOrderId: string;
  /** Denormalized from the `PurchaseOrder` at creation. */
  vendorId: string;
  /** Denormalized from the `PurchaseOrder` at creation. */
  projectId: string;
  invoiceNumber: string;
  invoiceDate: string;
  /**
   * Rupees — "invoice amount", i.e. the value of the goods/services BEFORE
   * tax (the taxable value). The amount the vendor actually bills and is
   * paid is `invoiceAmount` plus tax — see `getInvoiceTotal`
   * (`payment-math.ts`). Cost-to-Complete, GSTR and the dashboard pies keep
   * reading this pre-tax figure (GST is not a project cost / is reported
   * separately); payment status and the Invoices list use the total.
   */
  invoiceAmount: number;
  /**
   * GST/tax rate (%) charged on this invoice. Defaults to the source
   * Purchase Order's `taxPercent` at creation, editable. `undefined`
   * (legacy rows) is treated as 0%.
   */
  taxPercent?: number;
  invoiceCopyFileName?: string;
  invoiceCopyFileSizeBytes?: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type CreateInvoiceInput = {
  purchaseOrderId: string;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceAmount: number;
  /** Optional — defaults to the Purchase Order's `taxPercent`. */
  taxPercent?: number;
  invoiceCopyFileName?: string;
  invoiceCopyFileSizeBytes?: number;
  notes?: string;
};

export type UpdateInvoiceInput = Partial<Omit<CreateInvoiceInput, "purchaseOrderId">>;

/**
 * A `PurchaseOrder` that has at least one `GRN` recorded against it (goods
 * actually received) but no `Invoice` yet — computed at read time, never
 * persisted, same "computed, not stored" convention `paymentStatus` above
 * already uses. Added per direct stakeholder feedback on the Invoices &
 * Payments tab: *"the GRN I recorded, its receipt was not showing in this
 * tab, whatever amount we will have to pay must be showing in this payment
 * module."* Surfaces exactly that connection — see
 * `InvoiceAdapter.listPendingInvoices` (`src/lib/api/adapters/invoices-adapter.ts`).
 */
export interface PendingInvoiceSummary {
  purchaseOrderId: string;
  poNumber: string;
  vendorId: string;
  projectId: string;
  /** The most recent GRN's `receivedAt` among every GRN recorded against this PO. */
  lastReceivedAt: string;
  /** How many GRNs have been recorded against this PO — a delivery is often split across more than one. */
  grnCount: number;
  /**
   * Sum of `receivedQuantity * rate` across every line item of every GRN
   * recorded against this PO — the suggested amount to invoice/pay, not
   * necessarily the vendor's final billed figure (freight, taxes, or a
   * partial delivery can make the real invoice differ). Prefilled into
   * `InvoiceForm` as a starting point, always editable before submit.
   */
  receivedValue: number;
}

