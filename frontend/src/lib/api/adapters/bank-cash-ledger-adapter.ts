import { bankTransactionAdapter } from "@/lib/api/adapters/bank-adapter";
import { cashBalanceAdapter } from "@/lib/api/adapters/cash-balance-adapter";
import { paymentAdapter } from "@/lib/api/adapters/payments-adapter";
import { vendorsAdapter } from "@/lib/api/adapters/vendors-adapter";
import { customersAdapter } from "@/lib/api/adapters/customers-adapter";
import { invoiceAdapter } from "@/lib/api/adapters/invoices-adapter";
import { buildLedger, type LedgerRow } from "@/lib/utils/bank-cash-ledger";
import type { CashBalanceEntry } from "@/types/domain/cash-balance";

/**
 * Loads everything the Bank & Cash screen needs in one go — manual entries,
 * linked Payments & Receipts, manual cash additions — and merges them into
 * ledger rows. Reads other modules only through their adapters.
 *
 * Backend contract: `GET /api/bank-cash/ledger` returning `{ rows, cashAdditions }`
 * (see docs/API_CONTRACTS.md); until then the merge happens client-side.
 */
export interface BankCashLedgerData {
  rows: LedgerRow[];
  cashAdditions: CashBalanceEntry[];
}

export async function loadBankCashLedger(): Promise<BankCashLedgerData> {
  const [tx, payments, vendors, customers, invoices, cashAdditions] = await Promise.all([
    bankTransactionAdapter.list({ page: 1, pageSize: 100000 }),
    paymentAdapter.list({ page: 1, pageSize: 100000 }),
    vendorsAdapter.list({ page: 1, pageSize: 100000 }),
    customersAdapter.list(),
    invoiceAdapter.list({ page: 1, pageSize: 100000 }),
    cashBalanceAdapter.list(),
  ]);
  const rows = buildLedger(tx.items, payments.items, {
    vendorCodeById: Object.fromEntries(vendors.items.map((v) => [v.id, v.vendorCode])),
    customerNameById: Object.fromEntries(customers.map((c) => [c.id, c.name])),
    invoiceNumberById: Object.fromEntries(invoices.items.map((i) => [i.id, i.invoiceNumber])),
  });
  return { rows, cashAdditions };
}
