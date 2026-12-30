"use client";

import { Banknote, Landmark, ArrowDownToLine, ArrowUpFromLine, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatINR } from "@/lib/utils/format";
import type { CashBankOverview } from "@/lib/utils/bank-cash-ledger";

/**
 * "Cash & Bank Overview" card (owner reference, "Live Overview — Financial
 * position"): Total Cash Balance, Total Bank Balance, Total Receipts, Total
 * Payments and Total Available Funds (cash + all bank accounts). Company-wide —
 * cash and bank accounts belong to the business, not to one project.
 */
export function BankCashOverview({ overview, asOf }: { overview: CashBankOverview; asOf: string }) {
  const tiles = [
    { key: "cash", label: "Total Cash Balance", value: overview.cashBalance, icon: Banknote, tone: "text-ink" },
    {
      key: "bank",
      label: "Total Bank Balance",
      value: overview.bankBalance,
      icon: Landmark,
      tone: "text-ink",
      sub: `Today: ${formatINR(overview.todayReceived)} received · ${formatINR(overview.todayPaid)} paid`,
    },
    { key: "receipts", label: "Total Receipts", value: overview.totalReceipts, icon: ArrowDownToLine, tone: "text-success" },
    { key: "payments", label: "Total Payments", value: overview.totalPayments, icon: ArrowUpFromLine, tone: "text-error" },
    { key: "available", label: "Total Available Funds", value: overview.availableFunds, icon: Wallet, tone: "text-ink", sub: "Cash + all bank accounts" },
  ];
  return (
    <Card className="p-5" data-testid="cash-bank-overview">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-heading text-lg font-semibold text-ink">Cash &amp; Bank Overview</h2>
          <p className="text-xs text-ink-muted">Financial position · {asOf} · all projects</p>
        </div>
        <span className="rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success">Live Overview</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {tiles.map((t) => {
          const Icon = t.icon;
          return (
            <div key={t.key} className="rounded-md border border-border bg-surface-muted p-3" data-testid={`overview-${t.key}`}>
              <div className="flex items-center gap-2 text-xs text-ink-muted">
                <Icon className="h-4 w-4" aria-hidden />
                {t.label}
              </div>
              <p className={`mt-1 text-xl font-semibold tabular-nums ${t.tone}`}>{formatINR(t.value)}</p>
              {t.sub && <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">{t.sub}</p>}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
