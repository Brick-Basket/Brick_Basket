"use client";

import { useMemo } from "react";
import { FolderKanban, Percent, PiggyBank, Wallet, BarChart3 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { MetricCard } from "@/components/domain/metric-card";
import { ErrorState } from "@/components/domain/error-state";
import { EmptyState } from "@/components/domain/empty-state";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { ADMIN_REPORTS_ENABLED } from "@/lib/constants/feature-flags";
import { useProjects } from "@/hooks/use-projects";
import { useContracts } from "@/hooks/use-contracts";
import { useCustomerReceipts } from "@/hooks/use-payments";
import { useLeads } from "@/hooks/use-leads";
import { useStaffDirectory } from "@/hooks/use-staff";
import { getPortfolioTotals } from "@/components/payments/payment-math";
import { PROJECT_STATUS_CONFIG } from "@/components/projects/project-status-config";
import { formatINR } from "@/lib/utils/format";
import type { ProjectStatus } from "@/types/domain/project";

const PROJECT_STATUS_ORDER = Object.keys(PROJECT_STATUS_CONFIG) as ProjectStatus[];
const LEADS_PAGE_SIZE = 200; // large enough to cover every lead at once (demo dataset only) — same KANBAN_PAGE_SIZE-style convention as the Leads module.
const CONTRACTS_PAGE_SIZE = 200;

/**
 * Admin Reports & Analytics page (`claude/REFERENCE_SITE_ADMIN_AUDIT.md`
 * gap #4): no `/admin/reports` route existed — `cost-management`,
 * `project-cost`, and `cost-to-complete` are all finance-specific, and
 * nothing gave a portfolio-wide read. Deliberately a light BI rollup, same
 * scope as the reference site's own Reports page (four stat cards, a
 * Project Status breakdown, a Staff Workload list) — no export, no
 * date-range filter, no report builder, since the reference site doesn't
 * have those either and nothing here asked for them.
 *
 * Built entirely from data this app already models and already fetches
 * elsewhere — no new types, adapters, or endpoints:
 *   - Total Contract Value / Collected: `getPortfolioTotals` (added for the
 *     Portfolio-Payments-view pass) over every accepted contract + receipt.
 *   - Active Projects: projects with `status === "in_progress"` — a
 *     FRONTEND IMPLEMENTATION DECISION on what "active" means (not
 *     `"planning"` or `"on_hold"`, both still pre-execution/paused).
 *   - Lead Conversion: `converted` leads ÷ every lead ever logged.
 *   - Staff Workload: reuses the exact `Project.assignedEngineerId`-count
 *     logic `/admin/staff`'s cards already show per staff member.
 */
export default function AdminReportsPage() {
  // Disabled 2026-11-12 — not part of the owner writeup, see
  // feature-flags.ts and docs/OPEN_QUESTIONS.md #92. Nothing below this
  // flag check was touched; flip ADMIN_REPORTS_ENABLED to restore it.
  if (!ADMIN_REPORTS_ENABLED) {
    return (
      <div className="p-6 md:p-8">
        <EmptyState
          icon={BarChart3}
          title="Reports & Analytics is currently unavailable"
          description="This module has been temporarily disabled by the admin team."
        />
      </div>
    );
  }

  return (
    <PermissionGuard
      permission="reports:read"
      fallback={
        <div className="p-6 md:p-8">
          <ErrorState variant="forbidden" title="You don't have access to Reports & Analytics" description="Ask an administrator for the reports:read permission." />
        </div>
      }
    >
      <AdminReportsContent />
    </PermissionGuard>
  );
}

function AdminReportsContent() {
  const { status: projectsStatus, error: projectsError, projects, refetch: refetchProjects } = useProjects();
  const contractsQuery = useContracts({ status: "accepted", pageSize: CONTRACTS_PAGE_SIZE });
  const receiptsQuery = useCustomerReceipts();
  const leadsQuery = useLeads({ page: 1, pageSize: LEADS_PAGE_SIZE, sortBy: "createdAt", sortDir: "desc" });
  const { status: staffStatus, staff } = useStaffDirectory();

  const loading =
    projectsStatus === "loading" || contractsQuery.status === "loading" || receiptsQuery.status === "loading" || leadsQuery.status === "loading" || staffStatus === "loading";
  const anyError = projectsError ?? contractsQuery.error ?? receiptsQuery.error ?? leadsQuery.error;

  const totals = useMemo(
    () => getPortfolioTotals(contractsQuery.result?.items ?? [], receiptsQuery.result?.items ?? []),
    [contractsQuery.result, receiptsQuery.result],
  );

  const activeProjectCount = useMemo(() => projects.filter((p) => (p.status ?? "planning") === "in_progress").length, [projects]);

  const leadConversion = useMemo(() => {
    const leads = leadsQuery.result?.items ?? [];
    if (leads.length === 0) return { rate: 0, converted: 0, total: 0 };
    const converted = leads.filter((l) => l.status === "converted").length;
    return { rate: Math.round((converted / leads.length) * 100), converted, total: leads.length };
  }, [leadsQuery.result]);

  const statusBreakdown = useMemo(
    () => PROJECT_STATUS_ORDER.map((s) => ({ status: s, count: projects.filter((p) => (p.status ?? "planning") === s).length })),
    [projects],
  );
  const maxStatusCount = Math.max(1, ...statusBreakdown.map((s) => s.count));

  const staffWorkload = useMemo(() => {
    return staff
      .map((member) => ({
        member,
        count: projects.filter((p) => p.assignedEngineerId === member.id).length,
      }))
      .sort((a, b) => b.count - a.count);
  }, [staff, projects]);
  const maxWorkloadCount = Math.max(1, ...staffWorkload.map((s) => s.count));

  if (loading) {
    return (
      <div className="flex flex-col gap-6 p-6 md:p-8">
        <LoadingSkeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <LoadingSkeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <LoadingSkeleton className="h-64 w-full" />
      </div>
    );
  }

  if (anyError) {
    return (
      <div className="p-6 md:p-8">
        <ErrorState title="Could not load the Reports page" description={anyError} onRetry={refetchProjects} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-6 md:p-8">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-ink">Reports & Analytics</h1>
        <p className="text-sm text-ink-muted">A portfolio-wide snapshot — revenue, active projects, lead conversion, and who&apos;s carrying the workload.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Total Contract Value" value={formatINR(totals.totalValue)} icon={Wallet} />
        <MetricCard label="Collected" value={formatINR(totals.totalReceived)} icon={PiggyBank} />
        <MetricCard label="Active Projects" value={String(activeProjectCount)} icon={FolderKanban} />
        <MetricCard label="Lead Conversion" value={`${leadConversion.rate}%`} icon={Percent} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-4 p-5">
          <h2 className="font-heading text-base font-semibold text-ink">Project Portfolio Status</h2>
          <div className="flex flex-col gap-3">
            {statusBreakdown.map(({ status, count }) => (
              <div key={status} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ink">{PROJECT_STATUS_CONFIG[status].label}</span>
                  <span className="font-medium text-ink">{count}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div className="h-full rounded-full bg-brand-red" style={{ width: `${(count / maxStatusCount) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-ink-muted">{projects.length} project{projects.length === 1 ? "" : "s"} total.</p>
        </Card>

        <Card className="flex flex-col gap-4 p-5">
          <h2 className="font-heading text-base font-semibold text-ink">Staff Workload</h2>
          {staffWorkload.length === 0 ? (
            <p className="text-sm text-ink-muted">No staff on record yet.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {staffWorkload.map(({ member, count }) => (
                <div key={member.id} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-ink">{member.name}</span>
                    <span className="font-medium text-ink">
                      {count} project{count === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div className="h-full rounded-full bg-brand-red" style={{ width: `${(count / maxWorkloadCount) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <p className="text-xs text-ink-muted">
        Lead conversion: {leadConversion.converted} of {leadConversion.total} lead{leadConversion.total === 1 ? "" : "s"} ever logged have reached &quot;Converted&quot;.
      </p>
    </div>
  );
}
