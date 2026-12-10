"use client";

import { useEffect, useState } from "react";
import { ErrorState } from "@/components/domain/error-state";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { PieChart } from "@/components/domain/pie-chart";
import { Select } from "@/components/ui/select";
import { usePermission } from "@/lib/permissions/use-permission";
import { useProjectContext } from "@/components/providers/project-provider";
import { useDashboardCharts, type DashboardCharts, type PlannedDone } from "@/hooks/use-dashboard-charts";
import { formatINR } from "@/lib/utils/format";

function plannedDoneSlices(pd: PlannedDone, doneLabel: string, remainderLabel = "Balance", overLabel = "Over plan") {
  const over = pd.done > pd.planned;
  return [
    { label: doneLabel, value: pd.done, tone: over ? ("over" as const) : ("accent" as const) },
    { label: over ? overLabel : remainderLabel, value: over ? 0 : Math.max(pd.planned - pd.done, 0), tone: "muted" as const, ...(over ? { valueText: formatINR(pd.done - pd.planned) } : {}) },
  ];
}

/** The four pies for one scope (one project, or all projects). */
function PieSet({ data }: { data: DashboardCharts }) {
  const p = data.project;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <PieChart
        compact
        title="Project value"
        subtitle={`${p.count} project${p.count === 1 ? "" : "s"} with an accepted contract`}
        headline={{ label: "Total project value", value: formatINR(p.total) }}
        slices={plannedDoneSlices({ planned: p.total, done: p.completed }, "Completed value", "Balance value", "Billed beyond contract value")}
      />
      <PieChart
        compact
        title="Purchase"
        subtitle="Accepted cost estimate vs. vendor invoices (supply and service)"
        headline={{ label: "Total planned", value: formatINR(data.purchase.planned) }}
        slices={plannedDoneSlices(data.purchase, "Purchase done")}
      />
      <PieChart
        compact
        title="Supply"
        subtitle="Supply planned in the cost estimate vs. material received (GRN)"
        headline={{ label: "Total planned", value: formatINR(data.supply.planned) }}
        slices={plannedDoneSlices(data.supply, "Supply completed")}
      />
      <PieChart
        compact
        title="Service"
        subtitle="Service planned in the cost estimate vs. vendor invoices booked"
        headline={{ label: "Total planned", value: formatINR(data.service.planned) }}
        slices={plannedDoneSlices(data.service, "Service completed")}
      />
    </div>
  );
}

/**
 * Dashboard pie charts — owner reply to Open Question #95: "pies should be
 * visible for individual project & all projects; half the page for the
 * individual project, half for the overall." The left half follows its own
 * project picker (starting from the project chosen in the top bar); the right
 * half always covers all projects. The rules behind every figure are in
 * `src/lib/utils/dashboard-charts.ts`.
 */
export function DashboardPies() {
  // The pies add up contracts, ACE, GRNs, invoices and vendors, so they are
  // shown only to a role that can read all five — the same rule the backend
  // will apply to each source call. Nothing is fetched otherwise.
  const allowed = [
    usePermission("contracts:read"),
    usePermission("ace:read"),
    usePermission("grn:read"),
    usePermission("finance:read"),
    usePermission("vendors:read"),
  ].every(Boolean);
  if (!allowed) return null;
  return <DashboardPiesBody />;
}

function DashboardPiesBody() {
  const { projects, selected } = useProjectContext();
  const { status, error, forProject, refetch } = useDashboardCharts();
  const [pickedId, setPickedId] = useState<string | null>(selected?.id ?? null);

  // Follow the top-bar selection when it changes.
  useEffect(() => {
    if (selected?.id) setPickedId(selected.id);
  }, [selected?.id]);

  const projectId = projects.some((p) => p.id === pickedId) ? pickedId! : (projects[0]?.id ?? null);
  const projectName = projects.find((p) => p.id === projectId)?.name;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="dash-pies-heading">
      <div>
        <h2 id="dash-pies-heading" className="font-heading text-lg font-semibold text-ink">
          Value &amp; progress overview
        </h2>
        <p className="text-sm text-ink-muted">Planned vs. done, in rupees — one project on the left, all projects on the right.</p>
      </div>
      {status === "loading" && (
        <div className="grid gap-6 xl:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <LoadingSkeleton key={i} className="h-96 w-full" />
          ))}
        </div>
      )}
      {status === "error" && <ErrorState title="Could not load the charts" description={error ?? undefined} onRetry={refetch} />}
      {status === "success" && (
        <div className="grid gap-6 xl:grid-cols-2">
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted/40 p-4" data-testid="pies-individual">
            <div className="flex min-h-[2.75rem] flex-wrap items-center justify-between gap-2">
              <h3 className="font-heading text-base font-semibold text-ink">Individual project</h3>
              <label className="flex items-center gap-2 text-sm text-ink-muted">
                <span className="sr-only sm:not-sr-only">Project</span>
                <Select aria-label="Project for the individual-project charts" value={projectId ?? ""} onChange={(e) => setPickedId(e.target.value)} className="min-w-[12rem]">
                  {projects.length === 0 && <option value="">No projects</option>}
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
            <PieSet data={forProject(projectId ?? "__none__")} key={projectName} />
          </div>
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted/40 p-4" data-testid="pies-overall">
            <div className="flex min-h-[2.75rem] items-center">
              <h3 className="font-heading text-base font-semibold text-ink">All projects</h3>
            </div>
            <PieSet data={forProject(undefined)} />
          </div>
        </div>
      )}
    </section>
  );
}
