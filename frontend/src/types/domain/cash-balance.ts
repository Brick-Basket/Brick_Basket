/**
 * Cash balance addition — Bank & Cash Management (§8C, owner Final Query).
 *
 * The owner (Pushkar Tiwari): "Cash balance has to be added manually by
 * adding date, value & source of money." Cash is not derived from any
 * other module, so each time money is put into the cash box (owner
 * capital, a bank withdrawal, cash received from a customer, …) it is
 * recorded here as one dated entry. Total Cash Balance = Σ these entries
 * + cash receipts − cash payments (see `bank-cash-ledger.ts`).
 *
 * **FRONTEND IMPLEMENTATION DECISION** — the three owner-named fields are
 * `date`, `amount` ("value") and `source`; `notes` is an optional extra.
 * See `docs/OPEN_QUESTIONS.md` #106.
 */
export interface CashBalanceEntry {
  id: string;
  /** Date the cash was added (YYYY-MM-DD). */
  date: string;
  /** "Value" — Rupees added to cash in hand. */
  amount: number;
  /** "Source of money" — free text, e.g. "Owner capital", "Bank withdrawal". */
  source: string;
  notes?: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
}

export type CreateCashBalanceInput = Pick<CashBalanceEntry, "date" | "amount" | "source" | "notes">;
