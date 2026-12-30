import { describe, expect, it } from "vitest";
import { costToCompleteAdapter } from "./cost-to-complete-adapter";
import { createApprovedRequisition, createFinalizedRFQ, TEST_ACTOR } from "./test-fixtures";
import { purchaseOrdersAdapter } from "./purchase-orders-adapter";
import { requisitionsAdapter } from "./requisitions-adapter";
import { invoiceAdapter } from "./invoices-adapter";
import { paymentAdapter } from "./payments-adapter";
import { aceAdapter } from "./ace-adapter";
import { rfqAdapter } from "./rfq-adapter";
import { costAdapter } from "./cost-adapter";
import type { ACENature } from "@/types/domain/ace-item";

/**
 * Core derivation only — this adapter has no mock data of its own (see its
 * own header comment), so a fresh, unused project id keeps the report free
 * of any pre-existing `CostEntry`/`ACEItem`/PO for that project, isolating
 * exactly the ordered-PO-tracing math this test is meant to check. Not
 * aiming for full coverage of every category/edge case here — see
 * `docs/OPEN_QUESTIONS.md` #39 for the frontend decisions behind the formula.
 */
describe("costToCompleteAdapter — core derivation", () => {
  it("traces an issued PO's line back to its ACE category and derives balance/variance correctly with no CostEntry on record", async () => {
    const projectId = `proj_test_ctc_${Math.random().toString(36).slice(2, 8)}`;
    const requisition = await createApprovedRequisition(projectId, 500); // ace_1 → category "civil", rate ₹68/kg
    const rfq = await createFinalizedRFQ({ vendorId: "vendor_1", rate: 100, requisition });
    const po = await purchaseOrdersAdapter.create({ rfqId: rfq.id, vendorId: "vendor_1" }, TEST_ACTOR);
    await purchaseOrdersAdapter.submit(po.id, TEST_ACTOR);
    await purchaseOrdersAdapter.decideLevel1(po.id, "approved", TEST_ACTOR);
    // Left at "pending_approval_l2" deliberately — ORDERED_PO_STATUSES
    // counts every past-draft, non-rejected status as "PO history", not
    // just issued ones.

    const summary = await costToCompleteAdapter.getSummary(projectId);
    const civilRow = summary.rows.find((r) => r.category === "civil");
    expect(civilRow).toBeDefined();

    const orderedTotal = 500 * 100; // quantity × quoted rate
    // A fresh project has no CostEntry budget and no ACE items of its own, so (A) is 0
    // (the requisitioned quantity no longer feeds the estimate — OPEN_QUESTIONS #102).
    expect(civilRow?.originalEstimate).toBe(0);
    expect(civilRow?.originalEstimateSource).toBe("cost_entry_budget");
    expect(civilRow?.completedToDate).toBe(0); // no Invoice traced for this fresh project, and no CostEntry either
    expect(civilRow?.completedToDateSource).toBe("cost_entry_actual");
    expect(civilRow?.completedToDatePaid).toBe(0); // no Payment traced either
    expect(civilRow?.orderedTotal).toBe(orderedTotal);
    // ace_1 is a SUPPLY item (civil) — an unreceived supply order is NOT "ordered but yet to
    // be completed" (owner: service & composite only), so nothing lands in (C) from it.
    expect(civilRow?.orderedServiceTotal).toBe(0);
    expect(civilRow?.orderedNotCompleted).toBe(0);
    expect(civilRow?.balanceToBeOrdered).toBe(0);
    expect(civilRow?.balanceToComplete).toBe(0);
    expect(civilRow?.totalEstimatedValue).toBe(0);
    expect(civilRow?.variance).toBe(0);

    expect(summary.totalOriginalEstimate).toBe(0);
    expect(summary.totalEstimatedValue).toBe(0);
    expect(summary.totalVariance).toBe(0);
    expect(summary.unallocatedOrderedTotal).toBe(0); // the line traced cleanly via ace_1
  });

  it("traces a vendor Invoice back to its PO's ACE category for Completed till date (B), with its partial Payment shown separately", async () => {
    const projectId = `proj_test_ctc_pay_${Math.random().toString(36).slice(2, 8)}`;
    const requisition = await createApprovedRequisition(projectId, 500); // ace_1 → category "civil", rate ₹68/kg
    const rfq = await createFinalizedRFQ({ vendorId: "vendor_1", rate: 100, requisition });
    const po = await purchaseOrdersAdapter.create({ rfqId: rfq.id, vendorId: "vendor_1" }, TEST_ACTOR);
    await purchaseOrdersAdapter.submit(po.id, TEST_ACTOR);
    await purchaseOrdersAdapter.decideLevel1(po.id, "approved", TEST_ACTOR);
    await purchaseOrdersAdapter.decideLevel2(po.id, "approved", TEST_ACTOR);
    await purchaseOrdersAdapter.release(po.id, TEST_ACTOR);
    await purchaseOrdersAdapter.issue(po.id, TEST_ACTOR); // Invoice can only be created against an issued PO

    const invoice = await invoiceAdapter.create(
      { purchaseOrderId: po.id, invoiceNumber: "TEST-INV-1", invoiceDate: "2026-01-01", invoiceAmount: 50_000 },
      TEST_ACTOR,
    );
    // Only partially paid — (B) should still reflect the full invoiced
    // amount (the owner's own "vendor invoices" wording), with the
    // smaller paid figure surfaced separately for transparency only.
    await paymentAdapter.create(
      { direction: "payment", projectId, invoiceId: invoice.id, amount: 30_000, paymentDate: "2026-01-05", mode: "bank_transfer" },
      TEST_ACTOR,
    );

    const summary = await costToCompleteAdapter.getSummary(projectId);
    const civilRow = summary.rows.find((r) => r.category === "civil");
    expect(civilRow).toBeDefined();

    // The PO's only line is 100% traceable to "civil" via ace_1, so the
    // whole invoice (and payment) amount apportions to that one category.
    expect(civilRow?.completedToDate).toBe(50_000); // invoice-traced, not payment-traced
    expect(civilRow?.completedToDateSource).toBe("invoices");
    expect(civilRow?.completedToDatePaid).toBe(30_000); // transparency-only, cash actually paid
    expect(summary.totalCompletedToDate).toBe(50_000);
    expect(summary.totalPaidToDate).toBe(30_000);
    expect(summary.unallocatedCompletedTotal).toBe(0); // the PO traced cleanly via ace_1, so nothing is unallocated
    expect(summary.unallocatedPaidTotal).toBe(0);
  });

  it("traces a vendor Invoice with no Payment yet — completedToDate reflects the full invoice, completedToDatePaid stays 0", async () => {
    const projectId = `proj_test_ctc_unpaid_${Math.random().toString(36).slice(2, 8)}`;
    const requisition = await createApprovedRequisition(projectId, 500);
    const rfq = await createFinalizedRFQ({ vendorId: "vendor_1", rate: 100, requisition });
    const po = await purchaseOrdersAdapter.create({ rfqId: rfq.id, vendorId: "vendor_1" }, TEST_ACTOR);
    await purchaseOrdersAdapter.submit(po.id, TEST_ACTOR);
    await purchaseOrdersAdapter.decideLevel1(po.id, "approved", TEST_ACTOR);
    await purchaseOrdersAdapter.decideLevel2(po.id, "approved", TEST_ACTOR);
    await purchaseOrdersAdapter.release(po.id, TEST_ACTOR);
    await purchaseOrdersAdapter.issue(po.id, TEST_ACTOR);

    await invoiceAdapter.create(
      { purchaseOrderId: po.id, invoiceNumber: "TEST-INV-2", invoiceDate: "2026-01-01", invoiceAmount: 50_000 },
      TEST_ACTOR,
    );
    // Deliberately no Payment created against this invoice.

    const summary = await costToCompleteAdapter.getSummary(projectId);
    const civilRow = summary.rows.find((r) => r.category === "civil");
    expect(civilRow?.completedToDate).toBe(50_000);
    expect(civilRow?.completedToDateSource).toBe("invoices");
    expect(civilRow?.completedToDatePaid).toBe(0);
    expect(summary.totalPaidToDate).toBe(0);
  });

  it("returns an empty report for a project with no CostEntry, ACEItem, or ordered PO activity at all", async () => {
    const projectId = `proj_test_ctc_empty_${Math.random().toString(36).slice(2, 8)}`;
    const summary = await costToCompleteAdapter.getSummary(projectId);
    expect(summary.rows).toHaveLength(0);
    expect(summary.totalOriginalEstimate).toBe(0);
    expect(summary.totalEstimatedValue).toBe(0);
    expect(summary.totalVariance).toBe(0);
  });

  it("adds a requisition line with no ACE reference (source: 'additional') to unallocatedOrderedTotal, not to any category row", async () => {
    const projectId = `proj_test_ctc_unalloc_${Math.random().toString(36).slice(2, 8)}`;
    const requisition = await requisitionsAdapter.create(
      { projectId, lines: [{ source: "additional", description: "Custom item", uom: "unit", quantity: 10 }] },
      TEST_ACTOR,
    );
    await requisitionsAdapter.submit(requisition.id, TEST_ACTOR);
    const approved = await requisitionsAdapter.decide(requisition.id, "approved", TEST_ACTOR);
    const rfq = await createFinalizedRFQ({ vendorId: "vendor_2", rate: 20, requisition: approved });
    const po = await purchaseOrdersAdapter.create({ rfqId: rfq.id, vendorId: "vendor_2" }, TEST_ACTOR);
    await purchaseOrdersAdapter.submit(po.id, TEST_ACTOR);
    await purchaseOrdersAdapter.decideLevel1(po.id, "approved", TEST_ACTOR);

    const summary = await costToCompleteAdapter.getSummary(projectId);
    expect(summary.rows).toHaveLength(0); // no traceable category — nothing to build a row from
    expect(summary.unallocatedOrderedTotal).toBe(10 * 20);
  });

  async function orderAgainstAce(projectId: string, nature: ACENature, category: "labour" | "civil", rate: number, aceQuantity: number) {
    const ace = await aceAdapter.create(
      { projectId, category, nature, itemDescription: `Test ${nature} item`, uom: "nos", rate, quantity: aceQuantity },
      { id: "test", name: "Test" },
    );
    const created = await requisitionsAdapter.create(
      { projectId, lines: [{ source: "predefined", aceItemId: ace.id, description: ace.itemDescription, uom: "nos", quantity: 500 }] },
      TEST_ACTOR,
    );
    await requisitionsAdapter.submit(created.id, TEST_ACTOR);
    const approved = await requisitionsAdapter.decide(created.id, "approved", TEST_ACTOR);
    const rfq = await createFinalizedRFQ({ vendorId: "vendor_1", rate: 100, requisition: approved });
    const po = await purchaseOrdersAdapter.create({ rfqId: rfq.id, vendorId: "vendor_1" }, TEST_ACTOR);
    await purchaseOrdersAdapter.submit(po.id, TEST_ACTOR);
    await purchaseOrdersAdapter.decideLevel1(po.id, "approved", TEST_ACTOR);
    return po;
  }

  it("counts an unfinished SERVICE order as ordered-but-not-completed, and takes (A) from the full ACE when there is no budget row", async () => {
    const projectId = `proj_test_ctc_service_${Math.random().toString(36).slice(2, 8)}`;
    await orderAgainstAce(projectId, "service", "labour", 100, 1000); // ACE full = 100 × 1000 = 1,00,000; ordered 500 × 100 = 50,000
    const summary = await costToCompleteAdapter.getSummary(projectId);
    const row = summary.rows.find((r) => r.category === "labour");
    expect(row?.originalEstimate).toBe(100_000);
    expect(row?.originalEstimateSource).toBe("accepted_cost_estimate");
    expect(row?.orderedServiceTotal).toBe(50_000);
    expect(row?.orderedNotCompleted).toBe(50_000);
    expect(row?.balanceToBeOrdered).toBe(50_000); // 1,00,000 − 0 completed − 50,000 in progress
    expect(row?.balanceToComplete).toBe(100_000);
    expect(row?.totalEstimatedValue).toBe(100_000);
    expect(row?.variance).toBe(0);
  });

  it("does NOT count an unreceived SUPPLY order as ordered-but-not-completed — it stays in the balance still to procure", async () => {
    const projectId = `proj_test_ctc_supply_${Math.random().toString(36).slice(2, 8)}`;
    await orderAgainstAce(projectId, "supply", "civil", 100, 1000); // ACE full 1,00,000; ordered 50,000 but nothing received/invoiced
    const summary = await costToCompleteAdapter.getSummary(projectId);
    const row = summary.rows.find((r) => r.category === "civil");
    expect(row?.originalEstimate).toBe(100_000);
    expect(row?.orderedTotal).toBe(50_000);
    expect(row?.orderedServiceTotal).toBe(0);
    expect(row?.orderedNotCompleted).toBe(0);
    expect(row?.balanceToBeOrdered).toBe(100_000);
    expect(row?.totalEstimatedValue).toBe(100_000); // forecast stays on the estimate — the order is not lost
  });

  it("uses the Project Cost Accounting budget as (A) when one exists, so both screens agree", async () => {
    const projectId = `proj_test_ctc_budget_${Math.random().toString(36).slice(2, 8)}`;
    await orderAgainstAce(projectId, "supply", "civil", 100, 1000); // ACE full would be 1,00,000
    await costAdapter.create({ projectId, category: "civil", budgetAmount: 900_000, actualAmount: 0 }, { id: "test", name: "Test" });
    const summary = await costToCompleteAdapter.getSummary(projectId);
    const row = summary.rows.find((r) => r.category === "civil");
    expect(row?.originalEstimate).toBe(900_000);
    expect(row?.originalEstimateSource).toBe("cost_entry_budget");
    expect(summary.totalOriginalEstimate).toBe(900_000);
  });
  it("a Purchase Order built from a comparison of two requisitions flows into the same category row (OPEN_QUESTIONS #105)", async () => {
    const projectId = `proj_test_ctc_multi_${Math.random().toString(36).slice(2, 8)}`;
    const ace = await aceAdapter.create(
      { projectId, category: "labour", nature: "service", itemDescription: "Test service item", uom: "nos", rate: 100, quantity: 1000 },
      { id: "test", name: "Test" },
    );
    const approve = async (quantity: number) => {
      const created = await requisitionsAdapter.create(
        { projectId, lines: [{ source: "predefined", aceItemId: ace.id, description: ace.itemDescription, uom: "nos", quantity }] },
        TEST_ACTOR,
      );
      await requisitionsAdapter.submit(created.id, TEST_ACTOR);
      return requisitionsAdapter.decide(created.id, "approved", TEST_ACTOR);
    };
    const reqA = await approve(200);
    const reqB = await approve(300);
    const rfq = await rfqAdapter.create({ requisitionIds: [reqA.id, reqB.id] }, TEST_ACTOR);
    for (const line of await rfqAdapter.listLines(rfq.id)) {
      await rfqAdapter.setVendorQuote(rfq.id, line.id, "vendor_1", 100, TEST_ACTOR);
      await rfqAdapter.selectVendor(rfq.id, line.id, "vendor_1", TEST_ACTOR);
    }
    await rfqAdapter.finalize(rfq.id, TEST_ACTOR);
    const po = await purchaseOrdersAdapter.create({ rfqId: rfq.id, vendorId: "vendor_1" }, TEST_ACTOR);
    await purchaseOrdersAdapter.submit(po.id, TEST_ACTOR);
    await purchaseOrdersAdapter.decideLevel1(po.id, "approved", TEST_ACTOR);

    const summary = await costToCompleteAdapter.getSummary(projectId);
    const row = summary.rows.find((r) => r.category === "labour");
    expect(summary.unallocatedOrderedTotal).toBe(0);
    expect(row?.orderedServiceTotal).toBe((200 + 300) * 100); // both requisitions' items traced to the ACE category
    expect(row?.originalEstimate).toBe(100_000);
  });
});
