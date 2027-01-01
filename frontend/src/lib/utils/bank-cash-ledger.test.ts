import { describe, expect, it } from "vitest";
import { buildLedger, computeOverview, filterLedger, ledgerRowToExportRecord, paymentModeToLedgerMode, sortLedger, type LedgerLookups } from "@/lib/utils/bank-cash-ledger";
import { todayLocalIso } from "@/lib/utils/format";
import type { BankTransaction } from "@/types/domain/bank-transaction";
import type { CashBalanceEntry } from "@/types/domain/cash-balance";
import type { Payment } from "@/types/domain/payment";

const lookups: LedgerLookups = {
  vendorCodeById: { v1: "300002" },
  customerNameById: { c1: "Rohit Malhotra" },
  invoiceNumberById: { inv1: "VINV-1" },
};

function pay(over: Partial<Payment> & Pick<Payment, "id" | "direction" | "amount" | "mode">): Payment {
  return { projectId: "p1", paymentDate: "2026-08-01", createdAt: "", updatedAt: "", ...over };
}

function tx(over: Partial<BankTransaction> & Pick<BankTransaction, "id" | "paymentAmount" | "mode">): BankTransaction {
  return {
    partyOrVendorCode: "Local Store",
    invoiceNumber: "CASH-1",
    projectId: "p1",
    yearOfExecution: 2026,
    state: "MH",
    city: "Pune",
    taxAmount: 0,
    itcApplicable: false,
    transactionDate: "2026-08-02",
    direction: "paid",
    createdAt: "",
    updatedAt: "",
    ...over,
  };
}

const cash: CashBalanceEntry[] = [
  { id: "c1", date: "2026-07-01", amount: 100_000, source: "Owner capital", createdById: "u", createdByName: "U", createdAt: "" },
];

describe("bank-cash-ledger", () => {
  it("maps payment modes to bank/cash", () => {
    expect(paymentModeToLedgerMode("cash")).toBe("cash");
    for (const m of ["bank_transfer", "cheque", "upi", "other"] as const) expect(paymentModeToLedgerMode(m)).toBe("bank");
  });

  it("builds linked rows with vendor code / customer name and manual rows as paid", () => {
    const rows = buildLedger(
      [tx({ id: "m1", paymentAmount: 500, mode: "cash" })],
      [
        pay({ id: "a", direction: "payment", amount: 1000, mode: "bank_transfer", vendorId: "v1", invoiceId: "inv1" }),
        pay({ id: "b", direction: "receipt", amount: 4000, mode: "upi", customerId: "c1" }),
      ],
      lookups,
    );
    expect(rows).toHaveLength(3);
    const a = rows.find((r) => r.id === "pay:a")!;
    expect(a).toMatchObject({ source: "linked", direction: "paid", mode: "bank", party: "300002", reference: "VINV-1" });
    const b = rows.find((r) => r.id === "pay:b")!;
    expect(b).toMatchObject({ direction: "received", mode: "bank", party: "Rohit Malhotra" });
    expect(rows.find((r) => r.id === "m1")).toMatchObject({ source: "manual", direction: "paid", mode: "cash" });
  });

  it("does not double count a payment that a manual entry already references", () => {
    const rows = buildLedger(
      [tx({ id: "m1", paymentId: "a", paymentAmount: 1000, mode: "bank" })],
      [pay({ id: "a", direction: "payment", amount: 1000, mode: "bank_transfer", vendorId: "v1", invoiceId: "inv1" })],
      lookups,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.source).toBe("manual");
  });

  it("filters: chips are OR within a group and AND across groups", () => {
    const rows = buildLedger(
      [tx({ id: "m1", paymentAmount: 500, mode: "cash" })],
      [
        pay({ id: "a", direction: "payment", amount: 1000, mode: "bank_transfer", vendorId: "v1", invoiceId: "inv1" }),
        pay({ id: "b", direction: "receipt", amount: 4000, mode: "upi", customerId: "c1" }),
        pay({ id: "c", direction: "receipt", amount: 700, mode: "cash", customerId: "c1" }),
      ],
      lookups,
    );
    expect(filterLedger(rows, {})).toHaveLength(4);
    expect(filterLedger(rows, { directions: ["received"] }).map((r) => r.id).sort()).toEqual(["pay:b", "pay:c"]);
    expect(filterLedger(rows, { directions: ["paid"] })).toHaveLength(2);
    expect(filterLedger(rows, { directions: ["received", "paid"] })).toHaveLength(4);
    expect(filterLedger(rows, { modes: ["cash"] }).map((r) => r.id).sort()).toEqual(["m1", "pay:c"]);
    expect(filterLedger(rows, { directions: ["paid"], modes: ["cash"] }).map((r) => r.id)).toEqual(["m1"]);
    expect(filterLedger(rows, { search: "rohit" })).toHaveLength(2);
    expect(filterLedger(rows, { projectId: "other" })).toHaveLength(0);
  });

  it("computes the overview figures", () => {
    const rows = buildLedger(
      [tx({ id: "m1", paymentAmount: 500, mode: "cash", transactionDate: "2026-12-30" })],
      [
        pay({ id: "a", direction: "payment", amount: 1000, mode: "bank_transfer", vendorId: "v1", invoiceId: "inv1" }),
        pay({ id: "b", direction: "receipt", amount: 4000, mode: "upi", customerId: "c1", paymentDate: "2026-12-30" }),
        pay({ id: "c", direction: "receipt", amount: 700, mode: "cash", customerId: "c1" }),
      ],
      lookups,
    );
    const o = computeOverview(rows, cash, "2026-12-30");
    expect(o.totalReceipts).toBe(4700);
    expect(o.totalPayments).toBe(1500);
    expect(o.cashBalance).toBe(100_000 + 700 - 500);
    expect(o.bankBalance).toBe(4000 - 1000);
    expect(o.availableFunds).toBe(o.cashBalance + o.bankBalance);
    expect(o.todayReceived).toBe(4000);
    expect(o.todayPaid).toBe(500);
  });

  it("sorts by date and amount", () => {
    const rows = buildLedger(
      [tx({ id: "m1", paymentAmount: 500, mode: "cash", transactionDate: "2026-01-01" }), tx({ id: "m2", paymentAmount: 900, mode: "cash", transactionDate: "2026-03-01" })],
      [],
      lookups,
    );
    expect(sortLedger(rows, "date", "desc").map((r) => r.id)).toEqual(["m2", "m1"]);
    expect(sortLedger(rows, "amount", "asc").map((r) => r.id)).toEqual(["m1", "m2"]);
  });
  it("treats a manual received entry as money in: row, chips, overview and export", () => {
    const rows = buildLedger(
      [
        tx({ id: "r1", paymentAmount: 2500, mode: "bank", direction: "received", partyOrVendorCode: "Bank interest", invoiceNumber: "INT-DEC" }),
        tx({ id: "r2", paymentAmount: 400, mode: "cash", direction: "received", transactionDate: "2026-08-05" }),
        tx({ id: "m1", paymentAmount: 500, mode: "cash" }),
      ],
      [],
      lookups,
    );
    expect(rows.find((r) => r.id === "r1")).toMatchObject({ source: "manual", direction: "received", mode: "bank", amount: 2500 });
    expect(filterLedger(rows, { directions: ["received"] }).map((r) => r.id).sort()).toEqual(["r1", "r2"]);
    expect(filterLedger(rows, { directions: ["received"], modes: ["cash"] }).map((r) => r.id)).toEqual(["r2"]);
    const o = computeOverview(rows, cash, "2026-08-05");
    expect(o.bankBalance).toBe(2500);
    expect(o.cashBalance).toBe(100_000 + 400 - 500);
    expect(o.totalReceipts).toBe(2900);
    expect(o.totalPayments).toBe(500);
    expect(o.todayReceived).toBe(400);
    expect(ledgerRowToExportRecord(rows.find((r) => r.id === "r1")!)).toMatchObject({ direction: "received", source: "manual" });
  });

  it("reads a manual entry saved without a direction as paid", () => {
    const legacy = tx({ id: "old", paymentAmount: 100, mode: "bank" });
    delete (legacy as Partial<BankTransaction>).direction;
    expect(buildLedger([legacy], [], lookups)[0]).toMatchObject({ direction: "paid" });
  });

  it("keeps the five overview tiles consistent across a mixed real-world ledger", () => {
    // linked: customer receipts (bank + cash), vendor payments (bank + cash, one replaced by a manual row)
    const payments = [
      pay({ id: "r1", direction: "receipt", amount: 1_000_000, mode: "bank_transfer", customerId: "c1", paymentDate: "2026-12-30" }),
      pay({ id: "r2", direction: "receipt", amount: 20_000, mode: "cash", customerId: "c1", paymentDate: "2027-01-01" }),
      pay({ id: "p1", direction: "payment", amount: 300_000, mode: "cheque", vendorId: "v1", invoiceId: "inv1", paymentDate: "2027-01-01" }),
      pay({ id: "p2", direction: "payment", amount: 5_000, mode: "cash", vendorId: "v1", paymentDate: "2026-12-29" }),
      pay({ id: "p3", direction: "payment", amount: 100_000, mode: "upi", vendorId: "v1", paymentDate: "2026-12-29" }),
    ];
    const transactions = [
      // replaces linked payment p3 (same money, richer detail, a corrected amount) — must not be counted twice
      tx({ id: "t1", paymentId: "p3", paymentAmount: 110_000, mode: "bank", direction: "paid", transactionDate: "2027-01-01" }),
      // stand-alone manual rows
      tx({ id: "t2", paymentAmount: 2_500, mode: "bank", direction: "received", transactionDate: "2027-01-01" }),
      tx({ id: "t3", paymentAmount: 400, mode: "cash", direction: "received", transactionDate: "2026-12-28" }),
      tx({ id: "t4", paymentAmount: 1_000, mode: "cash", direction: "paid", transactionDate: "2027-01-01" }),
    ];
    const rows = buildLedger(transactions, payments, lookups);
    // 5 payments + 4 manual − 1 replaced = 8 rows
    expect(rows).toHaveLength(8);
    expect(rows.filter((r) => r.paymentId === "p3")).toHaveLength(1);

    const o = computeOverview(rows, cash, "2027-01-01");
    // received: 1,000,000 bank + 20,000 cash + 2,500 bank + 400 cash
    expect(o.totalReceipts).toBe(1_022_900);
    // paid: 300,000 bank + 5,000 cash + 110,000 bank (the manual override) + 1,000 cash
    expect(o.totalPayments).toBe(416_000);
    // bank = (1,000,000 + 2,500) − (300,000 + 110,000)
    expect(o.bankBalance).toBe(592_500);
    // cash = 100,000 added + (20,000 + 400) − (5,000 + 1,000)
    expect(o.cashBalance).toBe(114_400);
    expect(o.availableFunds).toBe(706_900);
    // today (1 Jan 2027): received 20,000 + 2,500; paid 300,000 + 110,000 + 1,000
    expect(o.todayReceived).toBe(22_500);
    expect(o.todayPaid).toBe(411_000);

    // the identities the handbook promises
    const cashAdded = cash.reduce((a, c) => a + c.amount, 0);
    expect(o.availableFunds).toBe(o.cashBalance + o.bankBalance);
    expect(o.availableFunds).toBe(o.totalReceipts - o.totalPayments + cashAdded);
  });

  it("is not affected by the chips or project filter (the overview uses every row)", () => {
    const rows = buildLedger([tx({ id: "t1", paymentAmount: 700, mode: "cash", direction: "received", projectId: "p2" })], [pay({ id: "a", direction: "payment", amount: 200, mode: "cash" })], lookups);
    const allOverview = computeOverview(rows, [], "2026-08-01");
    const shown = filterLedger(rows, { projectId: "p1", directions: ["paid"] });
    expect(shown).toHaveLength(1);
    // computing from the full list, not the filtered table, gives the company-wide figures
    expect(allOverview.totalReceipts).toBe(700);
    expect(allOverview.cashBalance).toBe(500);
  });

  it("todayLocalIso uses the local calendar day, not UTC", () => {
    expect(todayLocalIso(new Date(2027, 0, 1, 1, 30))).toBe("2027-01-01");
    expect(todayLocalIso(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
  });
});
