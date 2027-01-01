import { describe, expect, it } from "vitest";
import { invoiceAdapter } from "./invoices-adapter";
import { createIssuedPurchaseOrder, TEST_ACTOR } from "./test-fixtures";
import { getInvoiceTotal } from "@/components/payments/payment-math";

describe("invoiceAdapter — tax on invoices", () => {
  it("defaults the invoice's tax rate to the Purchase Order's, so the total includes tax", async () => {
    const po = await createIssuedPurchaseOrder();
    const invoice = await invoiceAdapter.create(
      { purchaseOrderId: po.id, invoiceNumber: `TEST-TAX-${Math.random().toString(36).slice(2, 7)}`, invoiceDate: "2026-09-10", invoiceAmount: 100_000 },
      TEST_ACTOR,
    );
    expect(invoice.taxPercent).toBe(po.taxPercent);
    expect(getInvoiceTotal(invoice)).toBe(100_000 + Math.round(100_000 * po.taxPercent) / 100);
  });

  it("keeps an explicitly entered tax rate", async () => {
    const po = await createIssuedPurchaseOrder();
    const invoice = await invoiceAdapter.create(
      { purchaseOrderId: po.id, invoiceNumber: `TEST-TAX-${Math.random().toString(36).slice(2, 7)}`, invoiceDate: "2026-09-10", invoiceAmount: 50_000, taxPercent: 5 },
      TEST_ACTOR,
    );
    expect(invoice.taxPercent).toBe(5);
    expect(getInvoiceTotal(invoice)).toBe(52_500);
  });
});
