"use client";

import { CustomerLink } from "@/components/customers/customer-link";
import { useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { Archive, ArchiveRestore, ArrowLeft, Camera, FileText, LayoutGrid, Pencil, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/domain/status-badge";
import { EmptyState } from "@/components/domain/empty-state";
import { ErrorState } from "@/components/domain/error-state";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { PaymentTable } from "@/components/payments/payment-table";
import { DocumentTable } from "@/components/documents/document-table";
import { SiteUpdateCard } from "@/components/site-updates/site-update-card";
import { PROJECT_STATUS_CONFIG } from "@/components/projects/project-status-config";
import { CONTRACT_STATUS_CONFIG } from "@/components/contracts/contract-status-config";
import { useSession } from "@/components/providers/auth-provider";
import { useProjectContext } from "@/components/providers/project-provider";
import { useProject, useUpdateProject } from "@/hooks/use-projects";
import { useProjectLinks } from "@/hooks/use-project-lifecycle";
import { ArchiveProjectDialog, DeleteProjectDialog, EditProjectDialog, useRestoreAction } from "@/components/projects/project-lifecycle-dialogs";
import { useCustomer } from "@/hooks/use-customers";
import { useContracts } from "@/hooks/use-contracts";
import { usePayments } from "@/hooks/use-payments";
import { useDocuments } from "@/hooks/use-documents";
import { useSiteUpdates } from "@/hooks/use-site-updates";
import { getContractValue, getProjectValue } from "@/components/payments/payment-math";
import { assignableStaffDirectory, findDemoUserById } from "@/lib/auth/mock-users";
import { formatINR, formatDate } from "@/lib/utils/format";
import { ADMIN_ROUTES } from "@/lib/constants/routes";
import type { ProjectStatus } from "@/types/domain/project";

const CONTRACTS_PAGE_SIZE = 200;

/**
 * Standard 8-stage construction ladder shown on the Overview tab — display
 * only, derived from `progressPercentage`, never stored. FRONTEND
 * IMPLEMENTATION DECISION (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #1,
 * Part 1 §3): mirrors the reference site's fixed timeline, kept
 * deliberately separate from the Schedule module's real activity-level
 * tracking — this is a simple "where are we, roughly" ladder for anyone
 * glancing at the project, not a replacement for Schedule/DPR.
 */
const CONSTRUCTION_STAGES = [
  "Planning & Design",
  "Foundation",
  "Columns & Structure",
  "Walls & Brickwork",
  "Slab & Roofing",
  "Plumbing & Sanitary",
  "Finishing & Interiors",
  "Final Handover",
];

type Tab = "overview" | "progress" | "payments" | "documents";

export default function AdminProjectDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();

  return (
    <PermissionGuard
      permission="projects:read"
      fallback={
        <div className="p-6 md:p-8">
          <ErrorState variant="forbidden" title="You don't have access to Projects" />
        </div>
      }
    >
      <ProjectDetailContent projectId={params.id} onBack={() => router.push(ADMIN_ROUTES.projects)} />
    </PermissionGuard>
  );
}

function ProjectDetailContent({ projectId, onBack }: { projectId: string; onBack: () => void }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("overview");
  const { session } = useSession();
  // Interconnection fix: the topbar's shared Project Selector
  // (ProjectProvider) is what Site Updates' own list page seeds its filter
  // from on load — but "Open Site Updates module ->" below used to navigate
  // there with a bare router.push/<Link>, never syncing that shared
  // selection first. Reproduced live: viewing this project's detail page
  // while the topbar selector was on a DIFFERENT project, then clicking
  // through to Site Updates, landed on that OTHER project's updates, not
  // this one's — confusing, and indistinguishable from a broken link.
  // Syncing the shared selection to this project before navigating fixes
  // it for every entry point off this page, not just this one link.
  const { setSelectedId: setGlobalProjectId, refreshProjects } = useProjectContext();
  const { status, error, project, refetch } = useProject(projectId);
  const { customer } = useCustomer(project?.customerId ?? null);
  const { submit: updateProject } = useUpdateProject();

  // Edit / archive / delete (docs/OPEN_QUESTIONS.md #108). The "what is linked
  // to this project" check is only run while the Edit or Delete dialog is
  // open — it asks ~20 adapters, so it is not done on every page view.
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { links } = useProjectLinks(editOpen || deleteOpen ? projectId : null);
  const afterChange = () => {
    refetch();
    refreshProjects();
  };
  const { restore, restoring, restoreError } = useRestoreAction(afterChange);

  const { result: contractsResult } = useContracts({ page: 1, pageSize: CONTRACTS_PAGE_SIZE });
  const allContracts = contractsResult?.items ?? [];
  const projectContracts = allContracts.filter((c) => c.projectId === projectId);

  const { result: paymentsResult } = usePayments({ projectId, direction: "receipt", pageSize: 50, sortBy: "paymentDate", sortDir: "desc" });
  const receipts = paymentsResult?.items ?? [];

  const { status: siteUpdatesStatus, result: siteUpdatesResult } = useSiteUpdates({ projectId, sortDir: "desc", pageSize: 12 });
  const siteUpdates = siteUpdatesResult?.items ?? [];

  const { status: documentsStatus, result: documentsResult, refetch: refetchDocuments } = useDocuments({ projectId, pageSize: 200 });
  const documents = documentsResult?.items ?? [];

  if (status === "loading") {
    return (
      <div className="flex flex-col gap-4 p-6 md:p-8">
        <LoadingSkeleton className="h-10 w-48" />
        <LoadingSkeleton className="h-40 w-full" />
      </div>
    );
  }

  if (status === "error" || !project) {
    return (
      <div className="p-6 md:p-8">
        <ErrorState title="Could not load this project" description={error ?? "Project not found."} onRetry={refetch} />
      </div>
    );
  }

  const engineer = project.assignedEngineerId ? findDemoUserById(project.assignedEngineerId) : null;
  const projectValue = getProjectValue(projectId, allContracts);
  // `receipts` is already scoped to this project (`usePayments({ projectId,
  // direction: "receipt" })` above) — summing it directly is simpler and
  // more accurate here than re-deriving it through the contract chain
  // (`getProjectTotalReceived`), since `Payment.projectId` is its own
  // independently-set field, not always identical to its contract's.
  const totalReceived = receipts.reduce((sum, p) => sum + p.amount, 0);
  const outstanding = projectValue - totalReceived;
  const currentStageIndex = Math.min(
    CONSTRUCTION_STAGES.length - 1,
    Math.floor(((project.progressPercentage ?? 0) / 100) * CONSTRUCTION_STAGES.length),
  );

  const handleFieldUpdate = async (patch: Parameters<typeof updateProject>[1]) => {
    if (!session) return;
    const updated = await updateProject(projectId, patch, { id: session.user.id, name: session.user.name });
    if (updated) refetch();
  };

  return (
    <div className="flex flex-col gap-6 p-6 md:p-8">
      <Button variant="ghost" size="sm" className="w-fit" onClick={onBack}>
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back to Projects
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-2xl font-semibold text-ink">{project.name}</h1>
            <StatusBadge status={project.status ?? "planning"} config={PROJECT_STATUS_CONFIG} />
            {project.archivedAt && <Badge variant="warning">Archived</Badge>}
          </div>
          <p className="text-sm text-ink-muted">{project.location}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <PermissionGuard permission="projects:write">
          <div className="flex items-center gap-2">
            <Select
              className="w-auto"
              value={project.status ?? "planning"}
              onChange={(e) => handleFieldUpdate({ status: e.target.value as ProjectStatus })}
            >
              {(Object.keys(PROJECT_STATUS_CONFIG) as ProjectStatus[]).map((s) => (
                <option key={s} value={s}>
                  {PROJECT_STATUS_CONFIG[s].label}
                </option>
              ))}
            </Select>
            <Select
              className="w-auto"
              value={project.assignedEngineerId ?? ""}
              onChange={(e) => handleFieldUpdate({ assignedEngineerId: e.target.value || undefined })}
            >
              <option value="">Unassigned</option>
              {assignableStaffDirectory().map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="h-4 w-4" aria-hidden />
              Edit Project
            </Button>
          </div>
        </PermissionGuard>
        <PermissionGuard permission="projects:archive">
          {project.archivedAt ? (
            <Button variant="outline" size="sm" onClick={() => restore(projectId)} disabled={restoring}>
              <ArchiveRestore className="h-4 w-4" aria-hidden />
              Restore
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setArchiveOpen(true)}>
              <Archive className="h-4 w-4" aria-hidden />
              Archive
            </Button>
          )}
        </PermissionGuard>
        <PermissionGuard permission="projects:delete">
          <Button variant="outline" size="sm" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-4 w-4" aria-hidden />
            Delete
          </Button>
        </PermissionGuard>
        </div>
      </div>

      {project.archivedAt && (
        <div className="rounded-md border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-ink">
          <p className="font-medium">This project is archived.</p>
          <p className="text-ink-muted">
            Archived {formatDate(project.archivedAt)}
            {project.archivedByName ? ` by ${project.archivedByName}` : ""}
            {project.archiveReason ? ` — ${project.archiveReason}` : ""}. It is hidden from the project selector and the default Projects list, but all its records are kept.
          </p>
        </div>
      )}
      {restoreError && (
        <p role="alert" className="text-sm text-error">
          {restoreError}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Contract Value</p>
          <p className="mt-1 font-heading text-xl font-semibold text-ink">{projectValue > 0 ? formatINR(projectValue) : "—"}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Received</p>
          <p className="mt-1 font-heading text-xl font-semibold text-success">{formatINR(totalReceived)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Outstanding</p>
          <p className="mt-1 font-heading text-xl font-semibold text-ink">{outstanding > 0 ? formatINR(outstanding) : formatINR(0)}</p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        <Button variant={tab === "overview" ? "secondary" : "ghost"} size="sm" onClick={() => setTab("overview")} aria-pressed={tab === "overview"}>
          <LayoutGrid className="h-4 w-4" aria-hidden />
          Overview & Timeline
        </Button>
        <Button variant={tab === "progress" ? "secondary" : "ghost"} size="sm" onClick={() => setTab("progress")} aria-pressed={tab === "progress"}>
          <Camera className="h-4 w-4" aria-hidden />
          Progress Updates
        </Button>
        <Button variant={tab === "payments" ? "secondary" : "ghost"} size="sm" onClick={() => setTab("payments")} aria-pressed={tab === "payments"}>
          <Wallet className="h-4 w-4" aria-hidden />
          Payments
        </Button>
        <Button variant={tab === "documents" ? "secondary" : "ghost"} size="sm" onClick={() => setTab("documents")} aria-pressed={tab === "documents"}>
          <FileText className="h-4 w-4" aria-hidden />
          Documents ({documents.length})
        </Button>
      </div>

      {tab === "overview" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="flex flex-col gap-2 p-5">
            <p className="font-heading text-base font-semibold text-ink">Client Details</p>
            {customer ? (
              <div className="flex flex-col gap-1 text-sm text-ink-muted">
                <p className="text-ink">
                  <CustomerLink customerId={customer.id} name={customer.name} />
                </p>
                <p>{customer.phone}</p>
                <p>{customer.email}</p>
              </div>
            ) : (
              <p className="text-sm text-ink-muted">No customer linked yet.</p>
            )}
            <p className="mt-2 text-sm text-ink-muted">Engineer: {engineer ? engineer.name : "Unassigned"}</p>
          </Card>

          <Card className="flex flex-col gap-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-heading text-base font-semibold text-ink">Technical Specs</p>
              <PermissionGuard permission="projects:write">
                <Button variant="ghost" size="sm" onClick={() => setEditOpen(true)}>
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                  Edit
                </Button>
              </PermissionGuard>
            </div>
            <div className="flex flex-col gap-1 text-sm text-ink-muted">
              <p>Plot Size: {project.plotSizeSqft ? `${project.plotSizeSqft.toLocaleString("en-IN")} sq.ft` : "—"}</p>
              <p>Built-up Area: {project.builtUpAreaSqft ? `${project.builtUpAreaSqft.toLocaleString("en-IN")} sq.ft` : "—"}</p>
              <p>Start Date: {project.startDate ? formatDate(project.startDate) : "—"}</p>
              <p>Expected Completion: {project.expectedCompletionDate ? formatDate(project.expectedCompletionDate) : "—"}</p>
            </div>
          </Card>

          <Card className="flex flex-col gap-3 p-5 lg:col-span-2">
            <div className="flex items-center justify-between">
              <p className="font-heading text-base font-semibold text-ink">Construction Timeline</p>
              <span className="text-xs text-ink-muted">{project.progressPercentage ?? 0}% complete — kept in sync automatically from the Project Schedule (can be overridden from the Customer Module)</span>
            </div>
            <ol className="flex flex-col gap-2">
              {CONSTRUCTION_STAGES.map((stage, i) => {
                const reached = i < currentStageIndex;
                const current = i === currentStageIndex;
                return (
                  <li key={stage} className="flex items-center gap-3">
                    <span
                      className={
                        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold " +
                        (reached
                          ? "bg-success/15 text-success"
                          : current
                            ? "bg-brand-red/15 text-brand-red"
                            : "bg-surface-muted text-ink-muted")
                      }
                    >
                      {i + 1}
                    </span>
                    <span className={reached || current ? "text-sm text-ink" : "text-sm text-ink-muted"}>{stage}</span>
                    {current && <Badge variant="brand">Current</Badge>}
                  </li>
                );
              })}
            </ol>
          </Card>
        </div>
      )}

      {tab === "progress" && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-ink-muted">Daily/weekly site photos and updates logged against this project.</p>
            <Link
              href={ADMIN_ROUTES.siteUpdates}
              onClick={() => setGlobalProjectId(projectId)}
              className="text-sm font-medium text-brand-red hover:underline"
            >
              Open Site Updates module →
            </Link>
          </div>
          {siteUpdatesStatus === "loading" && <LoadingSkeleton className="h-32 w-full" />}
          {siteUpdatesStatus === "success" && siteUpdates.length === 0 && (
            <EmptyState icon={Camera} title="No progress updates yet" description="Updates logged against this project in Site Updates will show up here." />
          )}
          {siteUpdatesStatus === "success" && siteUpdates.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {siteUpdates.map((u) => (
                <SiteUpdateCard
                  key={u.id}
                  update={u}
                  showVisibilityBadge
                  onClick={() => {
                    setGlobalProjectId(projectId);
                    router.push(ADMIN_ROUTES.siteUpdates);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "payments" && (
        <div className="flex flex-col gap-5">
          <div>
            <p className="font-heading text-base font-semibold text-ink">Contracts on this project</p>
            {projectContracts.length === 0 ? (
              <p className="mt-2 text-sm text-ink-muted">No contract has been linked to this project yet.</p>
            ) : (
              <div className="mt-2 flex flex-col divide-y divide-border rounded-card border border-border">
                {projectContracts.map((c) => (
                  <Link
                    key={c.id}
                    href={`${ADMIN_ROUTES.contracts}/${c.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm hover:bg-surface-muted"
                  >
                    <span className="font-medium text-ink">{c.contractNumber}</span>
                    <StatusBadge status={c.status} config={CONTRACT_STATUS_CONFIG} />
                    <span className="text-ink-muted">{formatINR(getContractValue(c))}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="font-heading text-base font-semibold text-ink">Receipts recorded</p>
            {receipts.length === 0 ? (
              <p className="mt-2 text-sm text-ink-muted">No receipt recorded against this project yet.</p>
            ) : (
              <div className="mt-2">
                <PaymentTable payments={receipts} onSortChange={() => {}} />
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "documents" && (
        <div className="flex flex-col gap-3">
          {documentsStatus === "loading" && <LoadingSkeleton className="h-40 w-full" />}
          {documentsStatus === "success" && documents.length === 0 && (
            <EmptyState icon={FileText} title="No documents uploaded yet" description="Documents attached to this project's contract(s) will appear here." />
          )}
          {documentsStatus === "success" && documents.length > 0 && (
            <DocumentTable
              documents={documents}
              onSortChange={() => {}}
              onView={(d) => router.push(`${ADMIN_ROUTES.documents}/${d.contractId}`)}
            />
          )}
          <Button variant="outline" size="sm" className="w-fit" onClick={() => refetchDocuments()}>
            Refresh
          </Button>
        </div>
      )}

      <EditProjectDialog open={editOpen} onClose={() => setEditOpen(false)} project={project} links={links} onSaved={afterChange} />
      <ArchiveProjectDialog open={archiveOpen} onClose={() => setArchiveOpen(false)} project={project} onDone={afterChange} />
      <DeleteProjectDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        project={project}
        links={links}
        onDeleted={() => {
          refreshProjects();
          router.push(ADMIN_ROUTES.projects);
        }}
      />
    </div>
  );
}
