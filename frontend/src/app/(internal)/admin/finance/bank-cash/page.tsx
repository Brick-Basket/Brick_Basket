"use client";

import { ExportExcelButton } from "@/components/domain/export-excel-button";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/domain/empty-state";
import { ErrorState } from "@/components/domain/error-state";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { Pagination } from "@/components/domain/pagination";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { usePermission } from "@/lib/permissions/use-permission";
import { useBankCashLedger } from "@/hooks/use-bank-cash-ledger";
import { useProjectContext } from "@/components/providers/project-provider";
import { BankTransactionFilters } from "@/components/bank/bank-transaction-filters";
import { BankTransactionTable } from "@/components/bank/bank-transaction-table";
import { BankTransactionForm } from "@/components/bank/bank-transaction-form";
import { BankCashOverview } from "@/components/bank/bank-cash-overview";
import { CashBalanceForm } from "@/components/bank/cash-balance-form";
import { CashBalanceList } from "@/components/bank/cash-balance-list";
import { computeOverview, filterLedger, ledgerRowToExportRecord, sortLedger, type LedgerFilter, type LedgerRow, type LedgerSortKey } from "@/lib/utils/bank-cash-ledger";
import { formatDate } from "@/lib/utils/format";
import type { BankTransaction } from "@/types/domain/bank-transaction";

const PAGE_SIZE = 10;

/**
 * Bank & Cash Management (§8C) — supports BOTH linked payments (everything
 * recorded in Payments & Receipts) and manual transaction entries, shows the
 * Cash & Bank Overview, and lets cash balance be added manually (date, value,
 * source). See `bank-cash-ledger.ts` for how the two kinds of rows are merged
 * and `docs/OPEN_QUESTIONS.md` #106 for the assumptions.
 */
export default function AdminBankCashPage() {
  return (
    <PermissionGuard
      permission="finance:read"
      fallback={
        <div className="p-6 md:p-8">
          <ErrorState variant="forbidden" title="You don't have access to Bank & Cash Management" description="Ask an administrator for the finance:read permission." />
        </div>
      }
    >
      <AdminBankCashContent />
    </PermissionGuard>
  );
}

function AdminBankCashContent() {
  const canWrite = usePermission("finance:write");
  const router = useRouter();
  const [filters, setFilters] = useState<LedgerFilter>({ directions: [], modes: [] });
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ by: LedgerSortKey; dir: "asc" | "desc" }>({ by: "date", dir: "desc" });
  const [showForm, setShowForm] = useState(false);
  const [showCashForm, setShowCashForm] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<BankTransaction | null>(null);
  const { status, error, data, refetch } = useBankCashLedger();

  // BrickBasket "everything interconnected" connectivity fix: follow the shared Global Project Selector.
  const { selected } = useProjectContext();
  const userOverrodeProjectRef = useRef(false);
  useEffect(() => {
    if (userOverrodeProjectRef.current) return;
    if (selected) {
      setFilters((prev) => (prev.projectId === selected.id ? prev : { ...prev, projectId: selected.id }));
    }
  }, [selected]);
  const handleFiltersChange = (next: LedgerFilter) => {
    if (next.projectId !== filters.projectId) userOverrodeProjectRef.current = true;
    setFilters(next);
    setPage(1);
  };

  const today = new Date().toISOString().slice(0, 10);
  // The overview is company-wide (cash and bank accounts belong to the business) — it ignores the search/chip/project filters.
  const overview = useMemo(() => (data ? computeOverview(data.rows, data.cashAdditions, today) : null), [data, today]);
  const visible = useMemo(() => (data ? sortLedger(filterLedger(data.rows, filters), sort.by, sort.dir) : []), [data, filters, sort]);
  const pageSize = PAGE_SIZE;
  const pageRows = visible.slice((page - 1) * pageSize, page * pageSize);

  const handleSortChange = (key: string) => {
    const by = key as LedgerSortKey;
    setSort((prev) => ({ by, dir: prev.by === by && prev.dir === "asc" ? "desc" : "asc" }));
    setPage(1);
  };

  const handleRowClick = (row: LedgerRow) => {
    if (row.source === "linked") {
      // Linked rows are owned by Payments & Receipts — edit them there.
      router.push("/admin/finance/payments");
      return;
    }
    if (canWrite && row.transaction) {
      setEditingTransaction(row.transaction);
      setShowForm(true);
    }
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingTransaction(null);
  };

  return (
    <div className="flex flex-col gap-6 p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold text-ink">Bank & Cash Management</h1>
          <p className="text-sm text-ink-muted">
            Every payment made and received — linked from Payments & Receipts or entered manually — with party/vendor code, account and UTR, project and location, and tax/TDS/GSTIN/ITC fields.
          </p>
        </div>
        <PermissionGuard permission="finance:write">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setShowCashForm(true)} data-testid="add-cash-balance">
              <Wallet className="h-4 w-4" aria-hidden />
              Add Cash Balance
            </Button>
            <Button onClick={() => setShowForm(true)}>
              <Plus className="h-4 w-4" aria-hidden />
              Add Entry
            </Button>
          </div>
        </PermissionGuard>
      </div>

      {overview && <BankCashOverview overview={overview} asOf={formatDate(today)} />}

      <div className="flex justify-end">
        <ExportExcelButton
          filename="bank-cash"
          sheetName="Bank & Cash"
          fetchRecords={async () => visible.map(ledgerRowToExportRecord)}
        />
      </div>

      <BankTransactionFilters value={filters} onChange={handleFiltersChange} />

      {status === "loading" && (
        <div className="flex flex-col gap-3">
          <LoadingSkeleton className="h-10 w-full" />
          <LoadingSkeleton className="h-64 w-full" />
        </div>
      )}

      {status === "error" && <ErrorState title="Could not load bank & cash entries" description={error ?? undefined} onRetry={refetch} />}

      {status === "success" && visible.length === 0 && (
        <EmptyState title="No entries match these filters" description="Try clearing a filter, or add a new entry." />
      )}

      {status === "success" && visible.length > 0 && (
        <>
          <BankTransactionTable rows={pageRows} sortBy={sort.by} sortDir={sort.dir} onSortChange={handleSortChange} onRowClick={handleRowClick} />
          <Pagination page={page} pageSize={pageSize} total={visible.length} onPageChange={setPage} />
        </>
      )}

      {status === "success" && data && (
        <section className="flex flex-col gap-2" aria-label="Cash balance additions">
          <h2 className="font-heading text-lg font-semibold text-ink">Cash Balance Additions</h2>
          <p className="text-xs text-ink-muted">Cash is added manually — date, value and source of money. Cash received and cash paid above (linked or manual) adjust it automatically.</p>
          <CashBalanceList entries={data.cashAdditions} />
        </section>
      )}

      <Dialog
        open={showForm}
        onClose={closeForm}
        title={editingTransaction ? "Edit Bank & Cash Entry" : "Add Bank & Cash Entry"}
        description="A manual entry for money paid out or received. Customer receipts against contracts and vendor payments come in automatically from Payments & Receipts."
      >
        <BankTransactionForm
          mode={editingTransaction ? "edit" : "create"}
          transaction={editingTransaction ?? undefined}
          onCancel={closeForm}
          onSuccess={() => {
            closeForm();
            refetch();
          }}
        />
      </Dialog>

      <Dialog open={showCashForm} onClose={() => setShowCashForm(false)} title="Add Cash Balance" description="Record money added to cash in hand — date, value and source.">
        <CashBalanceForm
          onCancel={() => setShowCashForm(false)}
          onSuccess={() => {
            setShowCashForm(false);
            refetch();
          }}
        />
      </Dialog>
    </div>
  );
}
