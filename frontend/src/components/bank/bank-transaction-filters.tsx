"use client";

import { useProjectContext } from "@/components/providers/project-provider";
import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { FilterBar } from "@/components/domain/filter-bar";
import { useProjects } from "@/hooks/use-projects";
import { cn } from "@/lib/utils/cn";
import type { LedgerDirection, LedgerFilter } from "@/lib/utils/bank-cash-ledger";
import type { BankCashMode } from "@/types/domain/bank-transaction";

/**
 * Search + the four owner-specified filter chips + project filter for
 * `/admin/finance/bank-cash`:
 *   Received (green) — payments received and linked to the respective customer
 *   Paid (red)       — both linked and unlinked payment transactions
 *   Bank (black)     — payments made through the bank
 *   Cash (black)     — payments made in cash
 * Chips are toggles: pick none for everything, or combine them (e.g. Paid + Cash).
 */
const CHIPS: { key: string; label: string; kind: "direction" | "mode"; value: LedgerDirection | BankCashMode; active: string; hint: string }[] = [
  { key: "received", label: "Received", kind: "direction", value: "received", active: "border-success bg-success text-white", hint: "Payments received and linked to the respective customer" },
  { key: "paid", label: "Paid", kind: "direction", value: "paid", active: "border-error bg-error text-white", hint: "Both linked and unlinked payment transactions" },
  { key: "bank", label: "Bank", kind: "mode", value: "bank", active: "border-ink bg-ink text-surface", hint: "Payments made through the bank" },
  { key: "cash", label: "Cash", kind: "mode", value: "cash", active: "border-ink bg-ink text-surface", hint: "Payments made in cash" },
];

const INACTIVE: Record<string, string> = {
  received: "border-success/50 text-success hover:bg-success/10",
  paid: "border-error/50 text-error hover:bg-error/10",
  bank: "border-border text-ink hover:bg-surface-muted",
  cash: "border-border text-ink hover:bg-surface-muted",
};

export function BankTransactionFilters({ value, onChange }: { value: LedgerFilter; onChange: (next: LedgerFilter) => void }) {
  const { selected: selectedProject } = useProjectContext();
  const { projects: allProjects } = useProjects();

  const toggle = (kind: "direction" | "mode", v: LedgerDirection | BankCashMode) => {
    if (kind === "direction") {
      const cur = value.directions ?? [];
      const next = cur.includes(v as LedgerDirection) ? cur.filter((d) => d !== v) : [...cur, v as LedgerDirection];
      onChange({ ...value, directions: next });
    } else {
      const cur = value.modes ?? [];
      const next = cur.includes(v as BankCashMode) ? cur.filter((m) => m !== v) : [...cur, v as BankCashMode];
      onChange({ ...value, modes: next });
    }
  };

  const isActive = (kind: "direction" | "mode", v: string) =>
    kind === "direction" ? (value.directions ?? []).includes(v as LedgerDirection) : (value.modes ?? []).includes(v as BankCashMode);

  return (
    <FilterBar>
      <SearchInput
        placeholder="Search party/vendor code or invoice number…"
        defaultValue={value.search}
        onChange={(e) => onChange({ ...value, search: e.target.value })}
        className="w-full sm:w-72"
        aria-label="Search bank & cash entries"
      />
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by type and mode">
        {CHIPS.map((c) => {
          const on = isActive(c.kind, c.value);
          return (
            <button
              key={c.key}
              type="button"
              title={c.hint}
              aria-pressed={on}
              data-testid={`chip-${c.key}`}
              onClick={() => toggle(c.kind, c.value)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40",
                on ? c.active : INACTIVE[c.key],
              )}
            >
              {c.label}
            </button>
          );
        })}
      </div>
      {/* Final Query #6: the project is chosen ONCE, in the top bar — module filters no longer ask again. */}
      {!selectedProject && (
        <Select
          value={value.projectId ?? ""}
          onChange={(e) => onChange({ ...value, projectId: e.target.value || undefined })}
          className="w-full sm:w-48"
          aria-label="Filter by project"
        >
          <option value="">All projects</option>
          {allProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      )}
    </FilterBar>
  );
}
