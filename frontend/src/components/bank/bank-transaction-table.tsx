"use client";

import { DataTable, type DataTableColumn } from "@/components/domain/data-table";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatINR } from "@/lib/utils/format";
import { useProjects } from "@/hooks/use-projects";
import type { LedgerRow } from "@/lib/utils/bank-cash-ledger";

/**
 * Unified Bank & Cash ledger table. Manual rows open the edit dialog (finance:write);
 * linked rows come from Payments & Receipts and open that module instead.
 */
export function BankTransactionTable({
  rows,
  sortBy,
  sortDir,
  onSortChange,
  onRowClick,
}: {
  rows: LedgerRow[];
  sortBy?: string;
  sortDir?: "asc" | "desc";
  onSortChange: (key: string) => void;
  onRowClick?: (row: LedgerRow) => void;
}) {
  const { projects: allProjects } = useProjects();
  const columns: DataTableColumn<LedgerRow>[] = [
    { key: "date", header: "Date", sortKey: "date", render: (r) => formatDate(r.date) },
    {
      key: "direction",
      header: "Type",
      render: (r) => (r.direction === "received" ? <Badge variant="success">Received</Badge> : <Badge variant="error">Paid</Badge>),
    },
    {
      key: "mode",
      header: "Mode",
      render: (r) => (
        <span className="inline-flex items-center rounded-full border border-ink bg-ink px-2.5 py-0.5 text-xs font-medium text-surface">
          {r.mode === "bank" ? "Bank" : "Cash"}
        </span>
      ),
    },
    {
      key: "party",
      header: "Party/Vendor Code",
      render: (r) => (
        <div>
          <p className="font-medium text-ink">{r.party}</p>
          <p className="text-xs text-ink-muted">{r.reference}</p>
        </div>
      ),
    },
    { key: "project", header: "Project", render: (r) => allProjects.find((p) => p.id === r.projectId)?.name ?? "—" },
    { key: "location", header: "State/City", hideOnMobile: true, render: (r) => (r.city && r.state ? `${r.city}, ${r.state}` : "—") },
    {
      key: "amount",
      header: "Amount",
      sortKey: "amount",
      align: "right",
      render: (r) => (
        <span className={r.direction === "received" ? "font-medium text-success" : "font-medium text-error"}>
          {r.direction === "received" ? "+" : "−"}
          {formatINR(r.amount)}
        </span>
      ),
    },
    { key: "tax", header: "Tax", hideOnMobile: true, align: "right", render: (r) => (r.taxAmount === undefined ? "—" : formatINR(r.taxAmount)) },
    {
      key: "itc",
      header: "ITC",
      hideOnMobile: true,
      render: (r) =>
        r.itcApplicable === undefined ? "—" : r.itcApplicable ? <Badge variant="success">Applicable</Badge> : <Badge variant="neutral">Not Applicable</Badge>,
    },
    {
      key: "source",
      header: "Entry",
      render: (r) => (r.source === "linked" ? <Badge variant="brand">Linked</Badge> : <Badge variant="neutral">Manual</Badge>),
    },
  ];

  return (
    <DataTable columns={columns} rows={rows} keyFor={(r) => r.id} sortBy={sortBy} sortDir={sortDir} onSortChange={onSortChange} onRowClick={onRowClick} />
  );
}
