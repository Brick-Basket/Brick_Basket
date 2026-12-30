import { describe, expect, it } from "vitest";
import { rfqAdapter } from "./rfq-adapter";
import { requisitionsAdapter } from "./requisitions-adapter";
import { purchaseOrdersAdapter } from "./purchase-orders-adapter";
import { createApprovedRequisition, TEST_ACTOR } from "./test-fixtures";

describe("rfqAdapter — quote → comparison → finalize workflow", () => {
  it("builds comparison lines from an approved requisition, records vendor quotes, and finalizes once every line has a selected vendor", async () => {
    const requisition = await createApprovedRequisition();
    const rfq = await rfqAdapter.create({ requisitionId: requisition.id }, TEST_ACTOR);
    expect(rfq.status).toBe("draft");

    const lines = await rfqAdapter.listLines(rfq.id);
    expect(lines).toHaveLength(1);
    const [line] = lines;
    if (!line) throw new Error("Expected the RFQ to have at least one line.");

    await rfqAdapter.setVendorQuote(rfq.id, line.id, "vendor_1", 100, TEST_ACTOR);
    await rfqAdapter.setVendorQuote(rfq.id, line.id, "vendor_2", 90, TEST_ACTOR);
    const quotes = await rfqAdapter.listVendorQuotes(rfq.id);
    expect(quotes).toHaveLength(2);

    const selected = await rfqAdapter.selectVendor(rfq.id, line.id, "vendor_2", TEST_ACTOR);
    expect(selected.selectedVendorId).toBe("vendor_2");

    const finalized = await rfqAdapter.finalize(rfq.id, TEST_ACTOR);
    expect(finalized.status).toBe("finalized");
    expect(finalized.finalizedAt).not.toBeNull();
  });

  it("refuses to finalize while any line has no selected vendor", async () => {
    const requisition = await createApprovedRequisition();
    const rfq = await rfqAdapter.create({ requisitionId: requisition.id }, TEST_ACTOR);
    await expect(rfqAdapter.finalize(rfq.id, TEST_ACTOR)).rejects.toThrow();
  });

  it("caps vendor quotes at 3 distinct vendors per line", async () => {
    const requisition = await createApprovedRequisition();
    const rfq = await rfqAdapter.create({ requisitionId: requisition.id }, TEST_ACTOR);
    const [line] = await rfqAdapter.listLines(rfq.id);
    if (!line) throw new Error("Expected the RFQ to have at least one line.");

    await rfqAdapter.setVendorQuote(rfq.id, line.id, "vendor_1", 100, TEST_ACTOR);
    await rfqAdapter.setVendorQuote(rfq.id, line.id, "vendor_2", 95, TEST_ACTOR);
    await rfqAdapter.setVendorQuote(rfq.id, line.id, "vendor_3", 98, TEST_ACTOR);
    await expect(rfqAdapter.setVendorQuote(rfq.id, line.id, "vendor_4", 97, TEST_ACTOR)).rejects.toThrow();
  });

  it("only allows creating an RFQ from an approved requisition, and refuses a second RFQ for the same requisition", async () => {
    const draft = await requisitionsAdapter.create(
      { projectId: "proj_luxury_villa", lines: [{ source: "additional", description: "X", uom: "unit", quantity: 1 }] },
      TEST_ACTOR,
    );
    await expect(rfqAdapter.create({ requisitionId: draft.id }, TEST_ACTOR)).rejects.toThrow();

    const requisition = await createApprovedRequisition();
    await rfqAdapter.create({ requisitionId: requisition.id }, TEST_ACTOR);
    await expect(rfqAdapter.create({ requisitionId: requisition.id }, TEST_ACTOR)).rejects.toThrow();
  });

  it("finalizes item by item: ordered items lock, the rest stay open, and a PO can be raised from the finalized one", async () => {
    const created = await requisitionsAdapter.create(
      {
        projectId: "proj_luxury_villa",
        notes: "Two-item requisition for item-by-item finalization",
        lines: [
          { source: "predefined", aceItemId: "ace_1", description: "TMT Steel (Fe 500), 12mm", uom: "kg", quantity: 100 },
          { source: "predefined", aceItemId: "ace_2", description: "Cement", uom: "bag", quantity: 50 },
        ],
      },
      TEST_ACTOR,
    );
    await requisitionsAdapter.submit(created.id, TEST_ACTOR);
    const requisition = await requisitionsAdapter.decide(created.id, "approved", TEST_ACTOR);
    const rfq = await rfqAdapter.create({ requisitionId: requisition.id }, TEST_ACTOR);
    const [first, second] = await rfqAdapter.listLines(rfq.id);
    if (!first || !second) throw new Error("Expected two comparison lines.");

    // Only the first item has a quote and a selected vendor.
    await rfqAdapter.setVendorQuote(rfq.id, first.id, "vendor_1", 100, TEST_ACTOR);
    await rfqAdapter.selectVendor(rfq.id, first.id, "vendor_1", TEST_ACTOR);

    // Finalizing everything is still refused while the second item has no vendor...
    await expect(rfqAdapter.finalize(rfq.id, TEST_ACTOR)).rejects.toThrow();
    // ...but the first item can be finalized on its own.
    const partial = await rfqAdapter.finalize(rfq.id, TEST_ACTOR, [first.id]);
    expect(partial.status).toBe("partially_finalized");
    const afterPartial = await rfqAdapter.listLines(rfq.id);
    expect(afterPartial.find((l) => l.id === first.id)?.finalizedAt).toBeTruthy();
    expect(afterPartial.find((l) => l.id === second.id)?.finalizedAt).toBeFalsy();

    // The finalized item is locked; the open one can still be quoted.
    await expect(rfqAdapter.selectVendor(rfq.id, first.id, null, TEST_ACTOR)).rejects.toThrow();
    await expect(rfqAdapter.setVendorQuote(rfq.id, first.id, "vendor_2", 90, TEST_ACTOR)).rejects.toThrow();
    await expect(rfqAdapter.update(rfq.id, { taxPercent: 5 }, TEST_ACTOR)).rejects.toThrow();
    await rfqAdapter.setVendorQuote(rfq.id, second.id, "vendor_2", 300, TEST_ACTOR);
    await rfqAdapter.selectVendor(rfq.id, second.id, "vendor_2", TEST_ACTOR);

    // A PO can already be raised for the finalized item; the open one is not orderable yet.
    const po = await purchaseOrdersAdapter.create({ rfqId: rfq.id, vendorId: "vendor_1" }, TEST_ACTOR);
    expect(po.rfqId).toBe(rfq.id);
    expect(await purchaseOrdersAdapter.listLineItems(po.id)).toHaveLength(1);
    await expect(purchaseOrdersAdapter.create({ rfqId: rfq.id, vendorId: "vendor_2" }, TEST_ACTOR)).rejects.toThrow();

    // Finalizing the last item completes the comparison, and its vendor can now get a PO.
    const done = await rfqAdapter.finalize(rfq.id, TEST_ACTOR, [second.id]);
    expect(done.status).toBe("finalized");
    const po2 = await purchaseOrdersAdapter.create({ rfqId: rfq.id, vendorId: "vendor_2" }, TEST_ACTOR);
    expect(await purchaseOrdersAdapter.listLineItems(po2.id)).toHaveLength(1);
    expect((await purchaseOrdersAdapter.listClaimedRfqLineIds(rfq.id)).sort()).toEqual([first.id, second.id].sort());
  });
  it("compares items picked from several requisitions of one project, each item in only one comparison (OPEN_QUESTIONS #105)", async () => {
    const projectId = `proj_test_multi_${Math.random().toString(36).slice(2, 8)}`;
    const make = async (lines: { description: string; quantity: number }[]) => {
      const created = await requisitionsAdapter.create(
        { projectId, lines: lines.map((l) => ({ source: "additional" as const, description: l.description, uom: "nos", quantity: l.quantity })) },
        TEST_ACTOR,
      );
      await requisitionsAdapter.submit(created.id, TEST_ACTOR);
      return requisitionsAdapter.decide(created.id, "approved", TEST_ACTOR);
    };
    const reqA = await make([{ description: "Item A1", quantity: 10 }, { description: "Item A2", quantity: 20 }]);
    const reqB = await make([{ description: "Item B1", quantity: 30 }]);
    const otherProject = await createApprovedRequisition("proj_luxury_villa");
    const [a1, a2] = await requisitionsAdapter.listLines(reqA.id);
    const [b1] = await requisitionsAdapter.listLines(reqB.id);
    if (!a1 || !a2 || !b1) throw new Error("Expected seeded lines.");

    // Requisitions of two different projects cannot share a comparison.
    await expect(
      rfqAdapter.create({ requisitionIds: [reqA.id, otherProject.id] }, TEST_ACTOR),
    ).rejects.toThrow(/same project/);

    // One item from requisition A and the item of requisition B.
    const rfq = await rfqAdapter.create({ requisitionIds: [reqA.id, reqB.id], materialRequirementIds: [a1.id, b1.id] }, TEST_ACTOR);
    expect(rfq.requisitionIds).toEqual([reqA.id, reqB.id]);
    expect(rfq.requisitionId).toBe(reqA.id);
    expect(rfq.projectId).toBe(projectId);
    const lines = await rfqAdapter.listLines(rfq.id);
    expect(lines.map((l) => [l.description, l.requisitionId])).toEqual([
      ["Item A1", reqA.id],
      ["Item B1", reqB.id],
    ]);
    // Both requisitions list this comparison.
    expect((await rfqAdapter.list({ requisitionId: reqA.id })).items.map((r) => r.id)).toContain(rfq.id);
    expect((await rfqAdapter.list({ requisitionId: reqB.id })).items.map((r) => r.id)).toContain(rfq.id);

    // Claimed items cannot be compared twice...
    await expect(rfqAdapter.create({ requisitionIds: [reqA.id], materialRequirementIds: [a1.id, a2.id] }, TEST_ACTOR)).rejects.toThrow(/already in another/);
    // ...but the requisition's remaining item can go in a second comparison.
    const second = await rfqAdapter.create({ requisitionIds: [reqA.id] }, TEST_ACTOR);
    expect((await rfqAdapter.listLines(second.id)).map((l) => l.description)).toEqual(["Item A2"]);
    const claims = await rfqAdapter.listClaims();
    expect(claims.find((c) => c.materialRequirementId === a2.id)?.rfqId).toBe(second.id);
    // Nothing left of requisition A or B to compare.
    await expect(rfqAdapter.create({ requisitionId: reqA.id }, TEST_ACTOR)).rejects.toThrow(/already in a quote comparison/);

    // One vendor wins items from both requisitions → one PO carrying both.
    for (const line of lines) {
      await rfqAdapter.setVendorQuote(rfq.id, line.id, "vendor_1", 50, TEST_ACTOR);
      await rfqAdapter.selectVendor(rfq.id, line.id, "vendor_1", TEST_ACTOR);
    }
    await rfqAdapter.finalize(rfq.id, TEST_ACTOR);
    const po = await purchaseOrdersAdapter.create({ rfqId: rfq.id, vendorId: "vendor_1" }, TEST_ACTOR);
    expect(po.requisitionIds).toEqual([reqA.id, reqB.id]);
    expect(await purchaseOrdersAdapter.listLineItems(po.id)).toHaveLength(2);
  });
});
