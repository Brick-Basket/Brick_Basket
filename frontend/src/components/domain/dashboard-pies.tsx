"use client";

import { ErrorState } from "@/components/domain/error-state";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { PieChart } from "@/components/domain/pie-chart";
import { useProjectContext } from "@/components/providers/project-provider";
import { useDashboardCharts, type PlannedDone } from "@/hooks/use-dashboard-charts";
import { formatINR } from "@/lib/utils/format";

function plannedDoneSlices(pd: PlannedDone, doneLabel: string) {
  const over = pd.done > pd.planned && pd.planned > 0;
  return [
    { label: doneLabel, value: pd.done, tone: over ? ("over" as const) : ("accent" as const) },
    { label: over ? "Over plan" : "Balance", value: over ? 0 : Math.max(pd.planned - pd.done, 0), tone: "muted" as const },
  ];
}

/** Final Query #11 — Dashboard pie charts. Follows the topbar project selector (all projects when none is selected). */
export function DashboardPies() {
  const { selected } = useProjectContext();
  const { status, error, data, refetch } = useDashboardCharts(selected?.id);
  const scope = selected ? selected.name : "all projects";

  return (
    <section className="flex flex-col gap-3" aria-labelledby="dash-pies-heading">
      <div>
        <h2 id="dash-pies-heading" className="font-heading text-lg font-semibold text-ink">
          Value &amp; progress overview
        </h2>
        <p className="text-sm text-ink-muted">Planned vs. done, for {scope}. Figures are in rupees.</p>
      </div>
      {status === "loading" && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <LoadingSkeleton key={i} className="h-56 w-full" />
          ))}
        </div>
      )}
      {status === "error" && <ErrorState title="Could not load the charts" description={error ?? undefined} onRetry={refetch} />}
      {status === "success" && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <PieChart
            title="Project value"
            subtitle={`${data.project.count} project${data.project.count === 1 ? "" : "s"} under way (accepted contract value)`}
            headline={{ label: "Total under progress", value: formatINR(data.project.total) }}
            slices={[
              { label: "Completed value", value: data.project.completed, tone: "accent" },
              { label: "Balance value", value: data.project.balance, tone: "muted" },
            ]}
          />
          <PieChart
            title="Purchase"
            subtitle="Accepted cost estimate vs. purchase orders issued"
            headline={{ label: "Total planned", value: formatINR(data.purchase.planned) }}
            slices={plannedDoneSlices(data.purchase, "Purchase done")}
          />
          <PieChart
            title="Supply"
            subtitle="Supply POs issued vs. material received (GRN)"
            headline={{ label: "Total planned", value: formatINR(data.supply.planned) }}
            slices={plannedDoneSlices(data.supply, "Supply completed")}
          />
          <PieChart
            title="Service"
            subtitle="Service POs issued vs. invoiced"
            headline={{ label: "Total planned", value: formatINR(data.service.planned) }}
            slices={plannedDoneSlices(data.service, "Service completed")}
          />
        </div>
      )}
    </section>
  );
}
