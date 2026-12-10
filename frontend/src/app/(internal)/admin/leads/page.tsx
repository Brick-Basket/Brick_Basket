"use client";

import { ExportExcelButton } from "@/components/domain/export-excel-button";
import { leadsAdapter } from "@/lib/api/adapters/leads-adapter";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutGrid, Plus, Table as TableIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/domain/empty-state";
import { ErrorState } from "@/components/domain/error-state";
import { ConfirmationDialog } from "@/components/domain/confirmation-dialog";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { Pagination } from "@/components/domain/pagination";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { useSession } from "@/components/providers/auth-provider";
import { useLeads, useTransitionLead, useConvertLeadToCustomer } from "@/hooks/use-leads";
import { useLeadContractLinks } from "@/hooks/use-lead-contract-links";
import { useCustomers } from "@/hooks/use-customers";
import { LeadFilters } from "@/components/leads/lead-filters";
import { LeadTable } from "@/components/leads/lead-table";
import { LeadKanban } from "@/components/leads/lead-kanban";
import { LeadForm } from "@/components/leads/lead-form";
import { LeadDetailDrawer } from "@/components/leads/lead-detail-drawer";
import { ADMIN_ROUTES } from "@/lib/constants/routes";
import type { Lead, LeadStatus } from "@/types/domain/lead";
import type { LeadListParams } from "@/lib/api/adapters/leads-adapter";

type ViewMode = "table" | "kanban";

const PAGE_SIZE = 10;
const KANBAN_PAGE_SIZE = 200; // large enough to show every lead across every column at once (demo dataset only)

export default function LeadsPage() {
  return (
    <PermissionGuard
      permission="leads:read"
      fallback={
        <div className="p-6 md:p-8">
          <ErrorState
            variant="forbidden"
            title="You don't have access to Lead Management"
            description="Ask an administrator for the leads:read permission."
          />
        </div>
      }
    >
      <LeadsPageContent />
    </PermissionGuard>
  );
}

function LeadsPageContent() {
  const [view, setView] = useState<ViewMode>("table");
  const [filters, setFilters] = useState<LeadListParams>({
    page: 1,
    pageSize: PAGE_SIZE,
    sortBy: "createdAt",
    sortDir: "desc",
  });
  const [formState, setFormState] = useState<{ mode: "create" | "edit"; lead?: Lead } | null>(null);
  const [detailLeadId, setDetailLeadId] = useState<string | null>(null);
  // Deep link (OPEN_QUESTIONS #90/#94b): `/admin/leads?leadId=<id>` — used by the
  // Customer page's "Originating Lead" link — opens that lead's detail drawer.
  // Read from window.location once on mount (no useSearchParams, which would
  // force a Suspense boundary for static builds).
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("leadId");
    if (id) setDetailLeadId(id);
  }, []);
  const [busyLeadId, setBusyLeadId] = useState<string | null>(null);
  const [convertingLead, setConvertingLead] = useState<Lead | null>(null);
  const router = useRouter();
  const { session } = useSession();

  const listParams: LeadListParams =
    view === "table" ? filters : { ...filters, page: 1, pageSize: KANBAN_PAGE_SIZE };
  const { status, error, result, refetch } = useLeads(listParams);
  const { submit: transition, error: transitionError } = useTransitionLead();
  const { submit: convertToCustomer, status: convertStatus, error: convertError } = useConvertLeadToCustomer();
  // Interconnection fix (see LeadTable/LeadDetailDrawer's `customerIdByLeadId`
  // prop doc comments): a converted lead used to dead-end with no way back
  // to the Customer record it became. Built once here from the full
  // customer list's `leadId` reverse-pointer and handed down to both views.
  const { customers: allCustomers, refetch: refetchCustomers } = useCustomers();
  const { byLeadId: contractLinks } = useLeadContractLinks();
  const customerIdByLeadId = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of allCustomers) {
      if (c.leadId) map.set(c.leadId, c.id);
    }
    return map;
  }, [allCustomers]);

  const handleSortChange = (key: string) => {
    setFilters((prev) => ({
      ...prev,
      sortBy: key as LeadListParams["sortBy"],
      sortDir: prev.sortBy === key && prev.sortDir === "asc" ? "desc" : "asc",
    }));
  };

  const handleKanbanStatusChange = async (lead: Lead, next: LeadStatus) => {
    if (next === lead.status) return;
    // BUG FIX (interconnection audit): the Kanban's status <Select> used to
    // route a move to "converted" through the same bare `transition()` call
    // as every other status, which only flips `Lead.status` — unlike the
    // Table row/Detail Drawer's dedicated "Convert" action
    // (useConvertLeadToCustomer, below), it never created the linked
    // Customer record. A lead could reach "Converted" from the board with
    // no Customer ever existing for it — reproduced live: a lead moved to
    // "Converted" via this dropdown had no matching row anywhere in
    // Customers/Contracts/Projects. Fixed by routing that one transition
    // through the identical confirm-and-create flow the Table/Drawer use,
    // instead of a second, divergent path to the same status.
    if (next === "converted") {
      setConvertingLead(lead);
      return;
    }
    setBusyLeadId(lead.id);
    // BUG FIX: this used to call refetch() unconditionally, regardless of
    // whether `transition` actually succeeded. useTransitionLead() follows
    // this codebase's catch-and-return-null-on-failure convention — a
    // rejected transition resolved to `null` with zero visible error, and
    // the Kanban's status <Select> (controlled by `lead.status`) just
    // reverted to its old value with no indication a click did anything.
    // Gated on the result the same way po-detail.tsx/contract-detail.tsx's
    // mutations already are (docs/OPEN_QUESTIONS.md #45), and the hook's
    // `error` is now surfaced below the board on failure.
    const result = await transition(lead.id, next);
    setBusyLeadId(null);
    if (result) refetch();
  };

  // See `useConvertLeadToCustomer` (`claude/REFERENCE_SITE_ADMIN_AUDIT.md`
  // gap #6) — on success, go straight to the new Customer record rather
  // than just refetching the leads list, since that's the thing the admin
  // actually wants to look at next.
  const handleConfirmConvert = async () => {
    if (!convertingLead || !session) return;
    const customer = await convertToCustomer(convertingLead, { id: session.user.id, name: session.user.name });
    if (customer) {
      setConvertingLead(null);
      refetchCustomers();
      router.push(`${ADMIN_ROUTES.contracts}?converted=${convertingLead.id}`);
    }
  };

  return (
    <>
      <div className="flex flex-col gap-6 p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-semibold text-ink">Lead Management</h1>
            <p className="text-sm text-ink-muted">
              Enquiries from the website, social media, calls/WhatsApp, and personal referrals.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-md border border-border p-0.5">
              <Button
                variant={view === "table" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setView("table")}
                aria-pressed={view === "table"}
              >
                <TableIcon className="h-4 w-4" aria-hidden />
                Table
              </Button>
              <Button
                variant={view === "kanban" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setView("kanban")}
                aria-pressed={view === "kanban"}
              >
                <LayoutGrid className="h-4 w-4" aria-hidden />
                Pipeline
              </Button>
            </div>
            <PermissionGuard permission="leads:write">
              <Button onClick={() => setFormState({ mode: "create" })}>
                <Plus className="h-4 w-4" aria-hidden />
                New Lead
              </Button>
            </PermissionGuard>
          </div>
        </div>

        <div className="flex justify-end">

          <ExportExcelButton

            filename="leads"

            sheetName="Leads"

            fetchRecords={() => leadsAdapter.list({ ...filters, page: 1, pageSize: 100000 }).then((r) => r.items as object[])}

          />

        </div>

        <LeadFilters value={filters} onChange={setFilters} />

        {status === "loading" && (
          <div className="flex flex-col gap-3">
            <LoadingSkeleton className="h-10 w-full" />
            <LoadingSkeleton className="h-64 w-full" />
          </div>
        )}

        {status === "error" && (
          <ErrorState title="Could not load leads" description={error ?? undefined} onRetry={refetch} />
        )}

        {status === "success" && result && result.items.length === 0 && (
          <EmptyState
            title="No leads match these filters"
            description="Try clearing a filter, or check back once new enquiries come in."
          />
        )}

        {status === "success" && result && result.items.length > 0 && view === "table" && (
          <>
            <LeadTable
              leads={result.items}
              sortBy={filters.sortBy}
              sortDir={filters.sortDir}
              onSortChange={handleSortChange}
              onView={(lead) => setDetailLeadId(lead.id)}
              onEdit={(lead) => setFormState({ mode: "edit", lead })}
              onConvert={(lead) => setConvertingLead(lead)}
              customerIdByLeadId={customerIdByLeadId}
              contractLinks={contractLinks}
            />
            <Pagination
              page={result.page}
              pageSize={result.pageSize}
              total={result.total}
              onPageChange={(page) => setFilters((prev) => ({ ...prev, page }))}
            />
          </>
        )}

        {status === "success" && result && result.items.length > 0 && view === "kanban" && (
          <>
            {transitionError && (
              <p role="alert" className="text-sm text-error">
                {transitionError}
              </p>
            )}
            <LeadKanban
              leads={result.items}
              onStatusChange={handleKanbanStatusChange}
              onView={(lead) => setDetailLeadId(lead.id)}
              busyLeadId={busyLeadId}
            />
          </>
        )}
      </div>

      <LeadDetailDrawer
        leadId={detailLeadId}
        onClose={() => setDetailLeadId(null)}
        onEdit={(leadId) => {
          const lead = result?.items.find((l) => l.id === leadId);
          setDetailLeadId(null);
          if (lead) setFormState({ mode: "edit", lead });
        }}
        customerIdByLeadId={customerIdByLeadId}
      />

      <Dialog
        open={!!formState}
        onClose={() => setFormState(null)}
        title={formState?.mode === "edit" ? "Edit Lead" : "New Lead"}
        description={
          formState?.mode === "edit"
            ? "Update contact details, notes, or assignment."
            : "Log a lead captured manually — e.g. a phone call or walk-in."
        }
      >
        {formState && (
          <LeadForm
            mode={formState.mode}
            lead={formState.lead}
            onCancel={() => setFormState(null)}
            onSuccess={() => {
              setFormState(null);
              refetch();
            }}
          />
        )}
      </Dialog>

      <ConfirmationDialog
        open={!!convertingLead}
        onClose={() => setConvertingLead(null)}
        onConfirm={handleConfirmConvert}
        title="Convert this lead to a Customer?"
        description={
          convertingLead
            ? `Creates a Customer record for "${convertingLead.name}" using this lead's name, email, and phone, marks the lead "Converted", and moves it to Contracts for contract conversion.`
            : undefined
        }
        confirmLabel="Convert"
        loading={convertStatus === "loading"}
        error={convertError}
      />
    </>
  );
}
