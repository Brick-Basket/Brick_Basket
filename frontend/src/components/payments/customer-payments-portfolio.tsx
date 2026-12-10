"use client";

import { CustomerLink } from "@/components/customers/customer-link";
import { AlertTriangle, PiggyBank, Wallet } from "lucide-react";
import { MetricCard } from "@/components/domain/metric-card";
import { StatusBadge } from "@/components/domain/status-badge";
import { useProjects } from "@/hooks/use-projects";
import { useCustomers } from "@/hooks/use-customers";
import { getPortfolioTotals, getProjectPaymentsSummaries } from "@/components/payments/payment-math";
import { formatINR } from "@/lib/utils/format";
import type { BadgeProps } from "@/components/ui/badge";
import type { Contract } from "@/types/domain/contract";
import type { Payment } from "@/types/domain/payment";

type RowStatus = "no_contract" | "unpaid" | "partially_paid" | "paid";

const ROW_STATUS_CONFIG: Record<RowStatus, { label: string; tone: BadgeProps["variant"] }> = {
  no_contract: { label: "No Contract Yet", tone: "neutral" },
  unpaid: { label: "Unpaid", tone: "error" },
  partially_paid: { label: "Partially Paid", tone: "warning" },
  paid: { label: "Fully Paid", tone: "success" },
};

function rowStatus(contractValue: number, totalReceived: number, outstandingAmount: number): RowStatus {
  if (contractValue <= 0) return "no_contract";
  if (totalReceived <= 0) return "unpaid";
  if (outstandingAmount <= 0) return "paid";
  return "partially_paid";
}

/**
 * Portfolio-wide Customer Payments view (`claude/REFERENCE_SITE_ADMIN_AUDIT.md`
 * gap #3) — renders as a third tab on `/admin/finance/payments`, alongside
 * the existing Invoices & Payments / Receipts tabs, rather than a new route:
 * same page, same underlying `Payment` entity, just a portfolio-level
 * rollup instead of a ledger. Total Contract Value / Collected / Outstanding
 * stat cards, then one row per Project with its own value/received/
 * outstanding and a progress bar — same shape as the reference site's
 * portfolio Payments page, built entirely from `getPortfolioTotals`/
 * `getProjectPaymentsSummaries` (`payment-math.ts`) over data this page's
 * Receipts tab already fetches (every accepted Contract + every receipt).
 * Self-fetches `useProjects`/`useCustomers` for names, same pattern as
 * `OutstandingContractsPanel`.
 */
export function CustomerPaymentsPortfolio({ contracts, payments }: { contracts: Contract[]; payments: Payment[] }) {
  const { projects } = useProjects();
  const { customers } = useCustomers();

  const totals = getPortfolioTotals(contracts, payments);
  const summaries = getProjectPaymentsSummaries(projects, contracts, payments);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard label="Total Contract Value" value={formatINR(totals.totalValue)} icon={Wallet} />
        <MetricCard label="Collected" value={formatINR(totals.totalReceived)} icon={PiggyBank} />
        <MetricCard
          label="Outstanding"
          value={formatINR(totals.totalOutstanding)}
          icon={AlertTriangle}
          tone={totals.totalOutstanding > 0 ? "attention" : "neutral"}
        />
      </div>

      {summaries.length === 0 ? (
        <p className="rounded-card border border-dashed border-border p-6 text-center text-sm text-ink-muted">
          No projects yet — this fills in once a project exists.
        </p>
      ) : (
        <div className="flex flex-col divide-y divide-border rounded-card border border-border">
          {summaries.map((s) => {
            const customer = s.customerId ? customers.find((c) => c.id === s.customerId) : undefined;
            const progress = s.contractValue > 0 ? Math.min(100, Math.round((s.totalReceived / s.contractValue) * 100)) : 0;
            const status = rowStatus(s.contractValue, s.totalReceived, s.outstandingAmount);
            return (
              <div key={s.projectId ?? "unlinked"} className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="min-w-[160px]">
                  <p className="text-sm font-medium text-ink">{s.projectName}</p>
                  <p className="text-xs text-ink-muted">
                    {customer ? (
                      <CustomerLink customerId={customer.id} name={customer.name} />
                    ) : s.customerId ? (
                      "Unknown customer"
                    ) : s.projectId ? (
                      "Unassigned"
                    ) : (
                      "Multiple customers"
                    )}
                  </p>
                </div>
                <div className="flex min-w-[140px] flex-1 flex-col gap-1">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div className="h-full rounded-full bg-brand-red" style={{ width: `${progress}%` }} />
                  </div>
                  <p className="text-xs text-ink-muted">{progress}% collected</p>
                </div>
                <div className="flex gap-6 text-right">
                  <div>
                    <p className="text-xs text-ink-muted">Value</p>
                    <p className="text-sm font-medium text-ink">{formatINR(s.contractValue)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-ink-muted">Received</p>
                    <p className="text-sm font-medium text-ink">{formatINR(s.totalReceived)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-ink-muted">Outstanding</p>
                    <p className="text-sm font-medium text-ink">{formatINR(s.outstandingAmount)}</p>
                  </div>
                </div>
                <StatusBadge status={status} config={ROW_STATUS_CONFIG} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
