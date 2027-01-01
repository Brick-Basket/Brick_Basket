/**
 * RFQ Management (Part 9) — "Requisition flows to admin/purchaser.
 * Purchaser reviews vendor quotes and prepares comparison statement."
 * One RFQ is created from exactly one *approved* `PurchaseRequisition`
 * (Part 8) — the next step in the procurement chain documented in
 * `docs/ARCHITECTURE.md`'s cross-module data flow:
 * `ACE → Requisition → RFQ → Vendor Quotes → Comparison/L1 → PO (Part 10)`.
 *
 * **CONFIGURABLE — pending confirmation, see docs/OPEN_QUESTIONS.md #3 and
 * #30.** The owner requirements name "Approval/readiness state" without a
 * vocabulary — this frontend implements a minimal two-state
 * draft→finalized readiness flag (not a multi-step approval like Purchase
 * Orders' two-level approval, Part 10), matching the "L1 highlighting is a
 * *computed* UI state" framing: the comparison itself isn't an approval
 * workflow, only the final "lock it in and move to PO" step is.
 */
export type RFQStatus = "draft" | "partially_finalized" | "finalized";

export interface RFQ {
  id: string;
  rfqNumber: string;
  /**
   * The first (primary) requisition this comparison draws items from. A
   * comparison may now take items from several approved requisitions of the
   * same project — read the full list through `getRfqRequisitionIds`
   * (OPEN_QUESTIONS #105); this field stays for older records and links.
   */
  requisitionId: string;
  /**
   * Every requisition this comparison draws items from (same project).
   * Optional only because records saved before OPEN_QUESTIONS #105 do not
   * have it — they behave as `[requisitionId]`.
   */
  requisitionIds?: string[];
  /** Denormalized from the requisition at creation time (never a live join) — see `docs/DATA_MODELS.md`'s field typing conventions. */
  projectId: string;
  status: RFQStatus;
  /**
   * "Tax as applicable" — a single applicable tax rate (e.g. GST %) for
   * this RFQ's comparison statement. The owner text doesn't specify a
   * per-line tax, so one RFQ-level rate is applied to every line's
   * computed total — a **FRONTEND IMPLEMENTATION DECISION**, see
   * `docs/OPEN_QUESTIONS.md` #30.
   */
  taxPercent: number;
  /** The purchaser/admin who created this RFQ and prepares the comparison. */
  preparedBy: string;
  preparedByName: string;
  finalizedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CreateRFQInput = {
  /**
   * Take every item of this one requisition that is not yet in a comparison
   * (the original behaviour). Ignored when `requisitionIds` is given.
   */
  requisitionId?: string;
  /**
   * OPEN_QUESTIONS #105 — take items from several approved requisitions of
   * one project. Combine with `materialRequirementIds` to pick individual
   * items; leave that out to take every item not yet in a comparison.
   */
  requisitionIds?: string[];
  /** The individual requisition items (`MaterialRequirement.id`) to compare. */
  materialRequirementIds?: string[];
  /** Defaults to a demo rate (18, i.e. GST 18%) when omitted — see `RFQAdapter.create`. */
  taxPercent?: number;
};

export type UpdateRFQInput = {
  taxPercent?: number;
};

/**
 * One row of the required comparison table — one per requisition line
 * this RFQ was created from. `aceRate` is a **snapshot** of that line's
 * `ACEItem.rate` at RFQ-creation time (never a live reference, same
 * pattern as `DocumentVersion`) — `null` when the source requisition line
 * was an `"additional"` free-entry item with no ACE reference, so "%
 * savings over ACE" has no baseline for that row.
 */
export interface RFQLine {
  id: string;
  rfqId: string;
  /** Traces back to the requisition line this row was pulled from — `PurchaseRequisition.MaterialRequirement.id`. */
  materialRequirementId: string;
  /**
   * The requisition this row's item came from (OPEN_QUESTIONS #105). Optional
   * only for older records — read it through `getLineRequisitionId`.
   */
  requisitionId?: string;
  description: string;
  uom: string;
  quantity: number;
  /** Set only when the source line was `"predefined"` — the `ACEItem` this row is compared against. */
  aceItemId?: string;
  aceRate: number | null;
  /**
   * "Vendor selection" — the vendor chosen for this line. Not required to
   * be the L1 (lowest-rate) vendor: L1 is only a computed highlight, the
   * purchaser may select a different quoted vendor for reasons the
   * frontend doesn't model (stock, lead time, etc.). `null` until chosen.
   * Modeled per-line rather than one selection for the whole RFQ, since
   * different lines can have different lowest bidders — a **FRONTEND
   * IMPLEMENTATION DECISION**, see `docs/OPEN_QUESTIONS.md` #30.
   */
  selectedVendorId: string | null;
  /**
   * Item-by-item finalization (OPEN_QUESTIONS #104): set when this one line
   * is locked in and may be turned into a Purchase Order, even while other
   * lines of the same Quote Comparison are still waiting for quotes.
   * `undefined`/`null` = still open. A line on an RFQ whose status is
   * `"finalized"` counts as finalized whether or not this is set (older
   * records) — always read it through `isLineFinalized`.
   */
  finalizedAt?: string | null;
}

/**
 * One vendor's quoted rate for one `RFQLine` — "Vendor 1/2/3: rate +
 * amount" per the owner's comparison table. Up to 3 per line (enforced by
 * `RFQAdapter.setVendorQuote`); amount is always computed at render time
 * (`rate × RFQLine.quantity`), never stored, per the field typing
 * conventions in `docs/DATA_MODELS.md`.
 *
 * `attachment*` fields — Document 2 correction: "option to attach the
 * offers/quotations from respective vendors." Metadata-only, same
 * "no real backend file storage yet" treatment as `Document`/
 * `SiteUpdateMedia`/`VendorDocument` — the uploaded file's bytes are kept
 * only as an in-memory object URL for this session
 * (`RFQAdapter.getQuotePreviewUrl`). Attaching a file is optional.
 */
export interface RFQVendorQuote {
  id: string;
  rfqLineId: string;
  vendorId: string;
  rate: number;
  /**
   * Landed-cost components — **FRONTEND IMPLEMENTATION DECISION, not
   * owner-specified**, see `docs/OPEN_QUESTIONS.md` #87(a). The owner's
   * §5C comparison table only asks for "Vendor N: rate + amount," with no
   * per-vendor freight/loading/other-charges breakdown of its own — these
   * three fields extend that additively. All optional and `undefined`
   * (treated as 0) on every pre-existing mock quote, so a quote that never
   * sets them behaves exactly as before this change: its "landed cost" is
   * simply its tax-inclusive rate × quantity, identical to what this app
   * already computed. `computeLandedCost` (`rfq-comparison.ts`) is what
   * actually combines these with `rate` and the RFQ's `taxPercent`.
   */
  freight?: number;
  loadingCharges?: number;
  otherCharges?: number;
  quotedAt: string;
  attachmentFileName?: string;
  attachmentFileType?: string;
  attachmentFileSizeBytes?: number;
}
