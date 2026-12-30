import type { RFQ, RFQLine } from "@/types/domain/rfq";

/**
 * A Quote Comparison line is finalized once it has been locked in on its own
 * (`finalizedAt`), or when the whole comparison was finalized the old way
 * (status `"finalized"`, which predates per-line finalization and never set
 * `finalizedAt`). Only finalized lines can be turned into a Purchase Order.
 */
export function isLineFinalized(rfq: Pick<RFQ, "status">, line: Pick<RFQLine, "finalizedAt">): boolean {
  return rfq.status === "finalized" || !!line.finalizedAt;
}

/** A line is ready to finalize when it is still open and a vendor has been selected for it. */
export function isLineReadyToFinalize(rfq: Pick<RFQ, "status">, line: Pick<RFQLine, "finalizedAt" | "selectedVendorId">): boolean {
  return !isLineFinalized(rfq, line) && !!line.selectedVendorId;
}
