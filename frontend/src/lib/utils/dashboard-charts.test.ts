import { describe, expect, it } from "vitest";
import { computeDashboardCharts, type DashboardRawData } from "@/lib/utils/dashboard-charts";

const li = (quantity: number, rate: number) => ({ id: "x", quantity, rate }) as never;

const raw = {
  contracts: [
    { id: "c1", projectId: "p1", status: "accepted", lineItems: [li(10, 1000), li(1, 5000)] }, // 15,000
    { id: "c2", projectId: "p1", status: "draft", lineItems: [li(1, 99999)] }, // ignored
    { id: "c3", projectId: "p2", status: "accepted", lineItems: [li(2, 10000)] }, // 20,000
    { id: "c4", projectId: "p2", status: "declined", lineItems: [li(1, 777)] }, // ignored
  ],
  ace: [
    { projectId: "p1", category: "civil", rate: 100, quantity: 10 }, // supply 1,000
    { projectId: "p1", category: "labour", rate: 50, quantity: 20 }, // service 1,000 (category default)
    { projectId: "p1", category: "civil", nature: "service", rate: 10, quantity: 10 }, // explicit service 100
    { projectId: "p2", category: "finishing", rate: 200, quantity: 5 }, // supply 1,000
  ],
  grns: [
    { id: "g1", projectId: "p1", vendorId: "vs" },
    { id: "g2", projectId: "p2", vendorId: "vs" },
    { id: "g3", projectId: "p1", vendorId: "vsvc" }, // service vendor: not supply
  ],
  grnLines: [
    { grnId: "g1", receivedQuantity: 4, rate: 100 }, // 400
    { grnId: "g2", receivedQuantity: 1, rate: 300 }, // 300
    { grnId: "g3", receivedQuantity: 9, rate: 9 },
  ],
  invoices: [
    { projectId: "p1", vendorId: "vs", invoiceAmount: 500 },
    { projectId: "p1", vendorId: "vsvc", invoiceAmount: 700 },
    { projectId: "p2", vendorId: "vsvc", invoiceAmount: 200 },
  ],
  vendors: [
    { id: "vs", nature: "supply" },
    { id: "vsvc", nature: "service" },
  ],
} as unknown as DashboardRawData;

describe("computeDashboardCharts", () => {
  it("one project: accepted contracts only, completed = GRN supply + service invoices, balance = difference", () => {
    const d = computeDashboardCharts(raw, "p1");
    expect(d.project).toEqual({ total: 15000, completed: 400 + 700, balance: 15000 - 1100, count: 1 });
  });

  it("purchase planned = all ACE lines, purchase done = all vendor invoices", () => {
    const d = computeDashboardCharts(raw, "p1");
    expect(d.purchase).toEqual({ planned: 1000 + 1000 + 100, done: 1200 });
  });

  it("supply/service planned follow the ACE nature (explicit wins, else category default)", () => {
    const d = computeDashboardCharts(raw, "p1");
    expect(d.supply.planned).toBe(1000);
    expect(d.service.planned).toBe(1100);
  });

  it("supply done = GRN value of non-service vendors; service done = service-vendor invoices", () => {
    const d = computeDashboardCharts(raw, "p1");
    expect(d.supply.done).toBe(400);
    expect(d.service.done).toBe(700);
  });

  it("all projects = sum across projects", () => {
    const d = computeDashboardCharts(raw);
    expect(d.project).toEqual({ total: 35000, completed: 700 + 900, balance: 35000 - 1600, count: 2 });
    expect(d.purchase).toEqual({ planned: 3100, done: 1400 });
  });

  it("balance goes negative when billing exceeds contract value", () => {
    const d = computeDashboardCharts({ ...raw, invoices: [{ projectId: "p1", vendorId: "vsvc", invoiceAmount: 50000 } as never] }, "p1");
    expect(d.project.balance).toBeLessThan(0);
  });

  it("an unknown project yields zeros", () => {
    expect(computeDashboardCharts(raw, "nope").project.total).toBe(0);
  });
});
