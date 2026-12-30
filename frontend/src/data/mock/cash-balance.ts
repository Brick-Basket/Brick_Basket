import type { CashBalanceEntry } from "@/types/domain/cash-balance";

/** Mock/demo dataset only — never imported outside src/lib/api/adapters/cash-balance-adapter.ts. */
export const mockCashBalanceEntries: CashBalanceEntry[] = [
  {
    id: "cash_1",
    date: "2026-07-01",
    amount: 300_000,
    source: "Owner capital — opening cash in hand",
    createdById: "u_admin",
    createdByName: "Aditi Sharma",
    createdAt: "2026-07-01T05:00:00.000Z",
  },
  {
    id: "cash_2",
    date: "2026-08-12",
    amount: 50_000,
    source: "Bank withdrawal for site petty cash",
    createdById: "u_admin",
    createdByName: "Aditi Sharma",
    createdAt: "2026-08-12T05:00:00.000Z",
  },
];
