"use client";

import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { FilterBar } from "@/components/domain/filter-bar";

export interface CustomerFiltersValue {
  search?: string;
  /** "lead" (has a `leadId`) | "direct" (no `leadId`) | undefined = all sources. Resolved by `CustomersAdapter.listPaged`. */
  source?: "lead" | "direct";
}

/**
 * Filter bar for `/admin/customers`. Like `VendorFilters`, these values are
 * sent to the adapter (`CustomersAdapter.listPaged`) — the list page does no
 * in-memory filtering of its own.
 */
export function CustomerFilters({ value, onChange }: { value: CustomerFiltersValue; onChange: (next: CustomerFiltersValue) => void }) {
  return (
    <FilterBar>
      <SearchInput
        placeholder="Search name, email, or phone…"
        defaultValue={value.search}
        onChange={(e) => onChange({ ...value, search: e.target.value })}
        className="w-full sm:w-64"
        aria-label="Search customers"
      />
      <Select
        value={value.source ?? ""}
        onChange={(e) => onChange({ ...value, source: (e.target.value as "lead" | "direct") || undefined })}
        className="w-full sm:w-48"
        aria-label="Filter by source"
      >
        <option value="">All sources</option>
        <option value="lead">From Lead</option>
        <option value="direct">Direct</option>
      </Select>
    </FilterBar>
  );
}
