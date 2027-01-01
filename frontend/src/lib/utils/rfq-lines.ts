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

/** Every requisition a comparison draws items from (older records have only the single `requisitionId`). */
export function getRfqRequisitionIds(rfq: Pick<RFQ, "requisitionId" | "requisitionIds">): string[] {
  return rfq.requisitionIds && rfq.requisitionIds.length > 0 ? rfq.requisitionIds : [rfq.requisitionId];
}

/** The requisition one comparison row's item came from. */
export function getLineRequisitionId(rfq: Pick<RFQ, "requisitionId">, line: Pick<RFQLine, "requisitionId">): string {
  return line.requisitionId ?? rfq.requisitionId;
}
