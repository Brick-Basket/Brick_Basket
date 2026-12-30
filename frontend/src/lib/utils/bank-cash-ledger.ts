import type { BankCashMode, BankTransaction } from "@/types/domain/bank-transaction";
import type { CashBalanceEntry } from "@/types/domain/cash-balance";
import type { Payment, PaymentMode } from "@/types/domain/payment";

/**
 * Bank & Cash ledger — one flat list that merges the two things the owner
 * wants the module to support:
 *
 *  - **Linked payments** — every `Payment` recorded in Payments & Receipts
 *    (money paid to a vendor against an invoice, money received from a
 *    customer against a contract). Read-only here; edited in Payments & Receipts.
 *  - **Manual entries** — `BankTransaction` records typed in by hand
 *    (including small purchases with no Payment behind them). These are
 *    always money going out ("Paid"); money coming in is only ever a linked
 *    customer receipt, per the owner's "Received: payments received and
 *    linked to the respective customer".
 *
 * A manual entry that references a `paymentId` replaces that Payment's
 * derived row (its richer tax/UTR/GSTIN detail wins) so nothing is counted twice.
 *
 * Pure functions only — no adapters, no React — so the maths is unit-tested
 * (`bank-cash-ledger.test.ts`).
 */
export type LedgerDirection = "received" | "paid";
export type LedgerSource = "linked" | "manual";

export interface LedgerRow {
  id: string;
  source: LedgerSource;
  direction: LedgerDirection;
  mode: BankCashMode;
  /** YYYY-MM-DD */
  date: string;
  /** Vendor code / customer name / free-text party. */
  party: string;
  /** Second line under the party — invoice number or reference. */
  reference: string;
  amount: number;
  projectId: string;
  yearOfExecution: number;
  state?: string;
  city?: string;
  taxAmount?: number;
  itcApplicable?: boolean;
  paymentId?: string;
  /** Present on manual rows (and linked rows overridden by a manual record) — the editable record. */
  transaction?: BankTransaction;
}

export interface LedgerLookups {
  vendorCodeById: Record<string, string>;
  customerNameById: Record<string, string>;
  invoiceNumberById: Record<string, string>;
}

/** Cash → cash; bank transfer / cheque / UPI / other all go through a bank account. */
export function paymentModeToLedgerMode(mode: PaymentMode): BankCashMode {
  return mode === "cash" ? "cash" : "bank";
}

export function buildLedger(transactions: BankTransaction[], payments: Payment[], lookups: LedgerLookups): LedgerRow[] {
  const manualPaymentIds = new Set(transactions.map((t) => t.paymentId).filter((id): id is string => !!id));

  const manual: LedgerRow[] = transactions.map((t) => ({
    id: t.id,
    source: "manual",
    direction: "paid",
    mode: t.mode,
    date: t.transactionDate,
    party: t.partyOrVendorCode,
    reference: t.invoiceNumber,
    amount: t.paymentAmount,
    projectId: t.projectId,
    yearOfExecution: t.yearOfExecution,
    state: t.state,
    city: t.city,
    taxAmount: t.taxAmount,
    itcApplicable: t.itcApplicable,
    paymentId: t.paymentId,
    transaction: t,
  }));

  const linked: LedgerRow[] = payments
    .filter((p) => !manualPaymentIds.has(p.id))
    .map((p) => {
      const received = p.direction === "receipt";
      const party = received
        ? (p.customerId && lookups.customerNameById[p.customerId]) || "Customer"
        : (p.vendorId && lookups.vendorCodeById[p.vendorId]) || "Vendor";
      const reference = received
        ? p.referenceNumber || "Customer receipt"
        : (p.invoiceId && lookups.invoiceNumberById[p.invoiceId]) || p.referenceNumber || "Vendor payment";
      return {
        id: `pay:${p.id}`,
        source: "linked" as const,
        direction: received ? ("received" as const) : ("paid" as const),
        mode: paymentModeToLedgerMode(p.mode),
        date: p.paymentDate,
        party,
        reference,
        amount: p.amount,
        projectId: p.projectId,
        yearOfExecution: Number(p.paymentDate.slice(0, 4)),
        paymentId: p.id,
      };
    });

  return [...manual, ...linked];
}

export interface LedgerFilter {
  search?: string;
  projectId?: string;
  /** Selected direction chips. Empty/undefined = no direction restriction. */
  directions?: LedgerDirection[];
  /** Selected mode chips. Empty/undefined = no mode restriction. */
  modes?: BankCashMode[];
}

/**
 * Chips are toggles: within one group they are OR'd (Received + Paid = everything),
 * across groups they are AND'd (Paid + Cash = cash payments).
 */
export function filterLedger(rows: LedgerRow[], f: LedgerFilter): LedgerRow[] {
  const q = f.search?.trim().toLowerCase();
  return rows.filter((r) => {
    if (f.projectId && r.projectId !== f.projectId) return false;
    if (f.directions && f.directions.length > 0 && !f.directions.includes(r.direction)) return false;
    if (f.modes && f.modes.length > 0 && !f.modes.includes(r.mode)) return false;
    if (q && !(r.party.toLowerCase().includes(q) || r.reference.toLowerCase().includes(q))) return false;
    return true;
  });
}

export interface CashBankOverview {
  /** Σ cash additions + cash receipts − cash payments. */
  cashBalance: number;
  /** Bank receipts − bank payments (no opening bank balance is captured). */
  bankBalance: number;
  totalReceipts: number;
  totalPayments: number;
  /** Cash + bank. */
  availableFunds: number;
  todayReceived: number;
  todayPaid: number;
}

const sum = (rows: { amount: number }[]) => rows.reduce((acc, r) => acc + r.amount, 0);

/** `today` is a YYYY-MM-DD string (passed in so the maths stays pure/testable). */
export function computeOverview(rows: LedgerRow[], cashAdditions: CashBalanceEntry[], today: string): CashBankOverview {
  const received = rows.filter((r) => r.direction === "received");
  const paid = rows.filter((r) => r.direction === "paid");
  const cashAdded = sum(cashAdditions);
  const cashBalance = cashAdded + sum(received.filter((r) => r.mode === "cash")) - sum(paid.filter((r) => r.mode === "cash"));
  const bankBalance = sum(received.filter((r) => r.mode === "bank")) - sum(paid.filter((r) => r.mode === "bank"));
  return {
    cashBalance,
    bankBalance,
    totalReceipts: sum(received),
    totalPayments: sum(paid),
    availableFunds: cashBalance + bankBalance,
    todayReceived: sum(received.filter((r) => r.date === today)),
    todayPaid: sum(paid.filter((r) => r.date === today)),
  };
}

export type LedgerSortKey = "date" | "amount";

export function sortLedger(rows: LedgerRow[], by: LedgerSortKey, dir: "asc" | "desc"): LedgerRow[] {
  const out = [...rows];
  out.sort((a, b) => {
    const av = by === "amount" ? a.amount : a.date;
    const bv = by === "amount" ? b.amount : b.date;
    const cmp = av < bv ? -1 : av > bv ? 1 : a.id.localeCompare(b.id);
    return dir === "asc" ? cmp : -cmp;
  });
  return out;
}

/** Flat record for the "Export to Excel" button — owner's §8C field list plus the new type/mode/entry columns. */
export function ledgerRowToExportRecord(r: LedgerRow): object {
  const t = r.transaction;
  return {
    date: r.date,
    direction: r.direction,
    mode: r.mode,
    source: r.source,
    partyOrVendorCode: r.party,
    invoiceNumberOrReference: r.reference,
    paymentAmount: r.amount,
    accountNumber: t?.accountNumber ?? "",
    utrNumber: t?.utrNumber ?? "",
    projectId: r.projectId,
    yearOfExecution: r.yearOfExecution,
    state: r.state ?? "",
    city: r.city ?? "",
    taxAmount: r.taxAmount ?? "",
    tdsDetails: t?.tdsDetails ?? "",
    gstin: t?.gstin ?? "",
    taxComponent: t?.taxComponent ?? "",
    itcApplicable: r.itcApplicable ?? "",
  };
}
