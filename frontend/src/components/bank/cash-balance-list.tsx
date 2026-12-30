"use client";

import { formatDate, formatINR } from "@/lib/utils/format";
import type { CashBalanceEntry } from "@/types/domain/cash-balance";

/** Cash additions made so far (date, value, source) — newest first. */
export function CashBalanceList({ entries }: { entries: CashBalanceEntry[] }) {
  if (entries.length === 0) return <p className="text-sm text-ink-muted">No cash has been added yet.</p>;
  return (
    <ul className="divide-y divide-border rounded-md border border-border" data-testid="cash-additions">
      {entries.map((e) => (
        <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
          <div>
            <p className="font-medium text-ink">{e.source}</p>
            <p className="text-xs text-ink-muted">
              {formatDate(e.date)} · added by {e.createdByName}
              {e.notes ? ` · ${e.notes}` : ""}
            </p>
          </div>
          <span className="font-semibold tabular-nums text-success">+{formatINR(e.amount)}</span>
        </li>
      ))}
    </ul>
  );
}
