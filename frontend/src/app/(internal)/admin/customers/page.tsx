"use client";

import { ExportExcelButton } from "@/components/domain/export-excel-button";
import { customersAdapter } from "@/lib/api/adapters/customers-adapter";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/domain/empty-state";
import { ErrorState } from "@/components/domain/error-state";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { Pagination } from "@/components/domain/pagination";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { useCustomersPage } from "@/hooks/use-customers";
import { CustomerFilters, type CustomerFiltersValue } from "@/components/customers/customer-filters";
import { CustomerTable } from "@/components/customers/customer-table";
import { ADMIN_ROUTES } from "@/lib/constants/routes";
import type { CustomerListParams } from "@/lib/api/adapters/customers-adapter";

const PAGE_SIZE = 10;

export default function AdminCustomersPage() {
  return (
    <PermissionGuard
      permission="customers:read"
      fallback={
        <div className="p-6 md:p-8">
          <ErrorState variant="forbidden" title="You don't have access to the Customer Module" />
        </div>
      }
    >
      <AdminCustomersContent />
    </PermissionGuard>
  );
}

function AdminCustomersContent() {
  const router = useRouter();
  const [filtersValue, setFiltersValue] = useState<CustomerFiltersValue>({});
  const [sortBy, setSortBy] = useState<NonNullable<CustomerListParams["sortBy"]>>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  // Search/source filter, sort and pagination are resolved by the adapter
  // (`CustomersAdapter.listPaged`), the same server-shaped contract as Vendors.
  const { status, error, result, refetch } = useCustomersPage({
    search: filtersValue.search,
    source: filtersValue.source,
    sortBy,
    sortDir,
    page,
    pageSize: PAGE_SIZE,
  });
  const pageItems = result?.items ?? [];
  const total = result?.total ?? 0;

  const handleFiltersChange = (next: CustomerFiltersValue) => {
    setFiltersValue(next);
    setPage(1);
  };

  const handleSortChange = (key: string) => {
    const next = key as NonNullable<CustomerListParams["sortBy"]>;
    if (sortBy === next) {
      setSortDir((prevDir) => (prevDir === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(next);
      setSortDir("asc");
    }
  };

  return (
    <div className="flex flex-col gap-6 p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold text-ink">Customers</h1>
          <p className="text-sm text-ink-muted">Customer profiles, payments, and project progress — see docs/MODULES.md.</p>
        </div>
        <PermissionGuard permission="customers:write">
          <Button onClick={() => router.push(`${ADMIN_ROUTES.customers}/new`)}>
            <Plus className="h-4 w-4" aria-hidden />
            New Customer
          </Button>
        </PermissionGuard>
      </div>

      <div className="flex justify-end">
        <ExportExcelButton filename="customers" sheetName="Customers" fetchRecords={() => customersAdapter.listPaged({ search: filtersValue.search, source: filtersValue.source, sortBy, sortDir, page: 1, pageSize: 100000 }).then((r) => r.items as object[])} />
      </div>
      <CustomerFilters value={filtersValue} onChange={handleFiltersChange} />

      {status === "loading" && (
        <div className="flex flex-col gap-3">
          <LoadingSkeleton className="h-10 w-full" />
          <LoadingSkeleton className="h-64 w-full" />
        </div>
      )}

      {status === "error" && <ErrorState title="Could not load customers" description={error ?? undefined} onRetry={refetch} />}

      {status === "success" && total === 0 && (
        <EmptyState title="No customers match these filters" description="Try clearing a filter, or add a new customer." />
      )}

      {status === "success" && total > 0 && (
        <>
          <CustomerTable
            customers={pageItems}
            sortBy={sortBy}
            sortDir={sortDir}
            onSortChange={handleSortChange}
            onView={(customer) => router.push(`${ADMIN_ROUTES.customers}/${customer.id}`)}
          />
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
