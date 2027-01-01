"use client";

import { ExportExcelButton } from "@/components/domain/export-excel-button";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/domain/empty-state";
import { ErrorState } from "@/components/domain/error-state";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { useProjects } from "@/hooks/use-projects";
import { useProjectContext } from "@/components/providers/project-provider";
import { Checkbox } from "@/components/ui/checkbox";
import { useContracts } from "@/hooks/use-contracts";
import { useCustomers } from "@/hooks/use-customers";
import { ProjectCard } from "@/components/projects/project-card";
import { ProjectForm } from "@/components/projects/project-form";
import { PROJECT_STATUS_CONFIG } from "@/components/projects/project-status-config";
import { getProjectValue } from "@/components/payments/payment-math";
import { ADMIN_ROUTES } from "@/lib/constants/routes";
import type { ProjectStatus } from "@/types/domain/project";

const PROJECT_STATUS_ORDER = Object.keys(PROJECT_STATUS_CONFIG) as ProjectStatus[];
const CONTRACTS_PAGE_SIZE = 200; // large enough to cover every contract across every project at once (demo dataset only) — same pattern as lead-kanban's KANBAN_PAGE_SIZE.

/**
 * Admin Projects module (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #1) —
 * the standalone list this app was missing: a real `Project` entity gets
 * its own list + detail surface here, pulling together what Contracts,
 * Payments, Documents, and Site Updates already track per-project into one
 * place, rather than leaving "a project" as only an implicit `projectId`
 * other modules filter by.
 */
export default function AdminProjectsPage() {
  return (
    <PermissionGuard
      permission="projects:read"
      fallback={
        <div className="p-6 md:p-8">
          <ErrorState variant="forbidden" title="You don't have access to Projects" />
        </div>
      }
    >
      <AdminProjectsContent />
    </PermissionGuard>
  );
}

function AdminProjectsContent() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | "">("");
  const [formOpen, setFormOpen] = useState(false);
  // Archived projects are hidden unless asked for (docs/OPEN_QUESTIONS.md #108).
  const [includeArchived, setIncludeArchived] = useState(false);
  const { refreshProjects } = useProjectContext();

  const { status, error, projects, refetch } = useProjects();
  const { customers } = useCustomers();
  const { result: contractsResult } = useContracts({ page: 1, pageSize: CONTRACTS_PAGE_SIZE });
  const contracts = contractsResult?.items ?? [];

  const customersById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (!includeArchived && p.archivedAt) return false;
      if (statusFilter && (p.status ?? "planning") !== statusFilter) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.location.toLowerCase().includes(q);
    });
  }, [projects, search, statusFilter, includeArchived]);
  const archivedCount = useMemo(() => projects.filter((p) => p.archivedAt).length, [projects]);

  return (
    <>
      <div className="flex flex-col gap-6 p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-semibold text-ink">Projects</h1>
            <p className="text-sm text-ink-muted">Every active and past project, in one place — client, value, staffing, and progress.</p>
          </div>
          <PermissionGuard permission="projects:write">
            <Button onClick={() => setFormOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden />
              New Project
            </Button>
          </PermissionGuard>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <Input
              placeholder="Search by name or location…"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex justify-end">
            <ExportExcelButton filename="projects" sheetName="Projects" fetchRecords={async () => filtered as object[]} />
          </div>
          <Select className="w-full max-w-[200px]" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as ProjectStatus | "")}>
            <option value="">All status</option>
            {PROJECT_STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {PROJECT_STATUS_CONFIG[s].label}
              </option>
            ))}
          </Select>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
            <Checkbox checked={includeArchived} onChange={(e) => setIncludeArchived(e.target.checked)} />
            Include archived{archivedCount > 0 ? ` (${archivedCount})` : ""}
          </label>
        </div>

        {status === "loading" && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <LoadingSkeleton key={i} className="h-56 w-full" />
            ))}
          </div>
        )}

        {status === "error" && <ErrorState title="Could not load projects" description={error ?? undefined} onRetry={refetch} />}

        {status === "success" && filtered.length === 0 && (
          <EmptyState title="No projects match these filters" description="Try clearing a filter, or create a new project." />
        )}

        {status === "success" && filtered.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                customer={project.customerId ? customersById.get(project.customerId) : undefined}
                computedValue={getProjectValue(project.id, contracts)}
              />
            ))}
          </div>
        )}
      </div>

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} title="New Project" description="Create a project record — contracts, payments, documents, and site updates can all be linked to it afterward.">
        <ProjectForm
          onCancel={() => setFormOpen(false)}
          onSuccess={(created) => {
            setFormOpen(false);
            refetch();
            refreshProjects();
            router.push(`${ADMIN_ROUTES.projects}/${created.id}`);
          }}
        />
      </Dialog>
    </>
  );
}
