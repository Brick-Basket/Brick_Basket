import { describe, expect, it } from "vitest";
import { gstrAdapter } from "./gstr-adapter";
import { createFinalizedRFQ, TEST_ACTOR } from "./test-fixtures";
import { purchaseOrdersAdapter } from "./purchase-orders-adapter";
import { invoiceAdapter } from "./invoices-adapter";

/**
 * Owner §8F — the Purchase tab covers purchases "including service & supply".
 * Supply rows come from GRNs; services have no GRN, so a vendor invoice on a
 * PO with no GRN is the purchase document (OPEN_QUESTIONS #102).
 */
async function invoicedPo(vendorId: string, invoiceNumber: string, amount: number) {
  const rfq = await createFinalizedRFQ({ vendorId, rate: 100 });
  const po = await purchaseOrdersAdapter.create({ rfqId: rfq.id, vendorId }, TEST_ACTOR);
  await purchaseOrdersAdapter.submit(po.id, TEST_ACTOR);
  await purchaseOrdersAdapter.decideLevel1(po.id, "approved", TEST_ACTOR);
  await purchaseOrdersAdapter.decideLevel2(po.id, "approved", TEST_ACTOR);
  await purchaseOrdersAdapter.release(po.id, TEST_ACTOR);
  const issued = await purchaseOrdersAdapter.issue(po.id, TEST_ACTOR);
  await invoiceAdapter.create({ purchaseOrderId: po.id, invoiceNumber, invoiceDate: "2026-09-10", invoiceAmount: amount }, TEST_ACTOR);
  return issued;
}

describe("gstrAdapter — service purchases from vendor invoices", () => {
  it("adds a purchase row for an invoice from a Service vendor whose PO has no GRN (taxable = invoice amount, tax per the PO)", async () => {
    const ref = `TEST-GSTR-SVC-${Math.random().toString(36).slice(2, 7)}`;
    const po = await invoicedPo("vendor_3", ref, 80_000); // vendor_3 is a Service vendor
    const { items } = await gstrAdapter.list({ type: "purchase", search: ref });
    expect(items).toHaveLength(1);
    const row = items[0]!;
    expect(row.source).toBe("invoice");
    expect(row.period).toBe("2026-09");
    expect(row.taxableValue).toBe(80_000);
    expect(row.taxAmount).toBe(Math.round(80_000 * po.taxPercent) / 100);
    expect(row.grnId).toBeUndefined();
  });

  it("does NOT add a row for a Supply vendor's invoice with no GRN (goods not yet received)", async () => {
    const ref = `TEST-GSTR-SUP-${Math.random().toString(36).slice(2, 7)}`;
    await invoicedPo("vendor_4", ref, 80_000); // vendor_4 is a Supply vendor
    const { items } = await gstrAdapter.list({ type: "purchase", search: ref });
    expect(items).toHaveLength(0);
  });
});
