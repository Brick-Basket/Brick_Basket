import { persisted } from "@/lib/api/adapters/persisted-state";
import type { CashBalanceEntry, CreateCashBalanceInput } from "@/types/domain/cash-balance";
import { mockCashBalanceEntries } from "@/data/mock/cash-balance";

/**
 * Adapter boundary for the manual cash-balance additions on Bank & Cash
 * Management. Components/hooks depend on this interface only — swapping to
 * a real backend means adding `cash-balance-adapter.rest.ts` implementing
 * the same interface.
 *
 * Backend contract — see docs/API_CONTRACTS.md:
 *   GET   /api/cash-balance-entries   — list (finance:read)
 *   POST  /api/cash-balance-entries   — add cash (finance:write)
 */
export interface CashBalanceActor {
  id: string;
  name: string;
}

export interface CashBalanceAdapter {
  list(): Promise<CashBalanceEntry[]>;
  create(input: CreateCashBalanceInput, actor: CashBalanceActor): Promise<CashBalanceEntry>;
}

class MockCashBalanceAdapter implements CashBalanceAdapter {
  private _items = persisted<CashBalanceEntry>("bank.cashBalance", mockCashBalanceEntries);
  private get items(): CashBalanceEntry[] {
    return this._items.get();
  }
  private set items(v: CashBalanceEntry[]) {
    this._items.set(v);
  }

  async list(): Promise<CashBalanceEntry[]> {
    await delay(200);
    return [...this.items].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt.localeCompare(a.createdAt)));
  }

  async create(input: CreateCashBalanceInput, actor: CashBalanceActor): Promise<CashBalanceEntry> {
    await delay(300);
    if (!(input.amount > 0)) throw new Error("Enter an amount greater than zero.");
    if (!input.source.trim()) throw new Error("Add the source of the money.");
    if (!input.date) throw new Error("Pick the date the cash was added.");
    const item: CashBalanceEntry = {
      id: `cash_${Math.random().toString(36).slice(2, 10)}`,
      date: input.date,
      amount: input.amount,
      source: input.source.trim(),
      notes: input.notes?.trim() || undefined,
      createdById: actor.id,
      createdByName: actor.name,
      createdAt: new Date().toISOString(),
    };
    this.items = [item, ...this.items];
    return item;
  }
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const cashBalanceAdapter: CashBalanceAdapter = new MockCashBalanceAdapter();
