"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Mail, Phone, UserCheck } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Select } from "@/components/ui/select";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { StatusBadge } from "@/components/domain/status-badge";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { ErrorState } from "@/components/domain/error-state";
import { ConfirmationDialog } from "@/components/domain/confirmation-dialog";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { findDemoUserById } from "@/lib/auth/mock-users";
import { useSession } from "@/components/providers/auth-provider";
import { useLead, useTransitionLead, useConvertLeadToCustomer } from "@/hooks/use-leads";
import { LEAD_SOURCE_CONFIG } from "@/components/leads/lead-source-config";
import { LEAD_STATUS_CONFIG, LEAD_STATUS_ORDER } from "@/components/leads/lead-status-config";
import { LeadActivityLog } from "@/components/leads/lead-activity-log";
import { ADMIN_ROUTES } from "@/lib/constants/routes";
import type { LeadStatus } from "@/types/domain/lead";

/**
 * Read-focused detail view for a single lead — status transitions and the
 * follow-up log happen here; editing name/contact/assignment routes to
 * `LeadForm` (see the parent page's "Edit" action) to keep this drawer from
 * becoming a second copy of the form.
 */
export function LeadDetailDrawer({
  leadId,
  onClose,
  onEdit,
  customerIdByLeadId,
}: {
  leadId: string | null;
  onClose: () => void;
  onEdit: (leadId: string) => void;
  /** See `LeadTable`'s identical prop — same leadId -> Customer.id lookup, same interconnection fix. */
  customerIdByLeadId?: Map<string, string>;
}) {
  const { status, error, lead, activities, refetch } = useLead(leadId);
  const { submit: transition, status: transitionStatus, error: transitionError } = useTransitionLead();
  const { submit: convertToCustomer, status: convertStatus, error: convertError } = useConvertLeadToCustomer();
  const { session } = useSession();
  const router = useRouter();
  const [pendingStatus, setPendingStatus] = useState<LeadStatus | null>(null);
  const [confirmingConvert, setConfirmingConvert] = useState(false);

  // BUG FIX: this used to call setPendingStatus(null) unconditionally,
  // closing the confirmation dialog even when `transition` failed — a
  // rejected status change looked identical to a successful one, since the
  // dialog vanished either way with no error ever shown. Now only closes on
  // success, matching every other confirm-then-mutate flow in this app
  // (docs/OPEN_QUESTIONS.md #45), and passes the hook's `error` into
  // ConfirmationDialog below so a failure stays visible instead.
  const handleConfirmTransition = async () => {
    if (!lead || !pendingStatus) return;
    const updated = await transition(lead.id, pendingStatus);
    if (updated) {
      setPendingStatus(null);
      refetch();
    }
  };

  // BUG FIX (interconnection audit, same class as LeadKanban's fix in
  // admin/leads/page.tsx): this drawer's own inline status <Select> let a
  // lead reach "converted" through the bare `transition()` confirmation
  // flow above, completely bypassing `useConvertLeadToCustomer` — which
  // the footer's dedicated "Convert to Customer" button (below) uses
  // correctly. A lead moved to "Converted" via this dropdown got no linked
  // Customer record at all, identical to the Kanban bug. Routed through
  // the same confirm-and-create flow instead of a second, divergent path
  // to the same status.
  const handleStatusSelectChange = (next: LeadStatus) => {
    if (next === lead?.status) return;
    if (next === "converted") {
      setConfirmingConvert(true);
      return;
    }
    setPendingStatus(next);
  };

  // See `useConvertLeadToCustomer` (`claude/REFERENCE_SITE_ADMIN_AUDIT.md`
  // gap #6) — on success, navigate straight to the new Customer record
  // rather than just refetching, since the lead itself leaves this drawer's
  // "actionable" state the moment it's converted.
  const handleConfirmConvert = async () => {
    if (!lead || !session) return;
    const customer = await convertToCustomer(lead, { id: session.user.id, name: session.user.name });
    if (customer) {
      setConfirmingConvert(false);
      onClose();
      router.push(`${ADMIN_ROUTES.contracts}?converted=${lead.id}`);
    }
  };

  return (
    <>
      <Sheet
        open={!!leadId}
        onClose={onClose}
        title={lead ? lead.name : "Lead"}
        description={lead ? LEAD_SOURCE_CONFIG[lead.source].label : undefined}
        footer={
          lead && (
            <PermissionGuard permission="leads:write">
              <div className="flex w-full gap-2">
                {lead.status !== "converted" && (
                  <Button className="flex-1" variant="secondary" onClick={() => setConfirmingConvert(true)}>
                    <UserCheck className="h-4 w-4" aria-hidden />
                    Convert to Customer
                  </Button>
                )}
                {lead.status === "converted" && customerIdByLeadId?.get(lead.id) && (
                  <Link
                    href={`${ADMIN_ROUTES.customers}/${customerIdByLeadId.get(lead.id)}`}
                    className={cn(buttonVariants({ variant: "secondary" }), "flex-1")}
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden />
                    View Customer
                  </Link>
                )}
                <Button className="flex-1" variant="outline" onClick={() => onEdit(lead.id)}>
                  Edit Lead
                </Button>
              </div>
            </PermissionGuard>
          )
        }
      >
        {status === "loading" && (
          <div className="flex flex-col gap-3">
            <LoadingSkeleton className="h-4 w-2/3" />
            <LoadingSkeleton className="h-4 w-1/2" />
            <LoadingSkeleton className="h-24 w-full" />
          </div>
        )}

        {status === "error" && (
          <ErrorState title="Could not load this lead" description={error ?? undefined} onRetry={refetch} />
        )}

        {status === "success" && lead && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={lead.status} config={LEAD_STATUS_CONFIG} />
              <PermissionGuard permission="leads:write">
                <Select
                  className="h-8 w-auto text-xs"
                  value={lead.status}
                  disabled={transitionStatus === "loading"}
                  onChange={(e) => handleStatusSelectChange(e.target.value as LeadStatus)}
                  aria-label="Change lead status"
                >
                  {LEAD_STATUS_ORDER.map((s) => (
                    <option key={s} value={s}>
                      {LEAD_STATUS_CONFIG[s].label}
                    </option>
                  ))}
                </Select>
              </PermissionGuard>
            </div>

            <dl className="grid grid-cols-1 gap-3 text-sm">
              <div className="flex items-center gap-2 text-ink">
                <Mail className="h-4 w-4 text-ink-muted" aria-hidden />
                <a href={`mailto:${lead.email}`} className="hover:underline">
                  {lead.email}
                </a>
              </div>
              <div className="flex items-center gap-2 text-ink">
                <Phone className="h-4 w-4 text-ink-muted" aria-hidden />
                <a href={`tel:${lead.phone}`} className="hover:underline">
                  {lead.phone}
                </a>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-muted">City</dt>
                <dd className="mt-0.5 text-ink">{lead.city || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-muted">Date of Receipt</dt>
                <dd className="mt-0.5 text-ink">
                  {lead.receivedDate
                    ? new Date(lead.receivedDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-muted">Subject</dt>
                <dd className="mt-0.5 text-ink">{lead.subject}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-muted">Message</dt>
                <dd className="mt-0.5 whitespace-pre-wrap text-ink">{lead.message}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-muted">Assigned To</dt>
                <dd className="mt-0.5 text-ink">
                  {lead.assignedTo ? findDemoUserById(lead.assignedTo)?.name ?? "—" : "Unassigned"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-ink-muted">Received</dt>
                <dd className="mt-0.5 text-ink">
                  {new Date(lead.createdAt).toLocaleString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </dd>
              </div>
            </dl>

            <div className="border-t border-border pt-4">
              <h3 className="mb-3 font-heading text-sm font-semibold text-ink">Follow-up Activity</h3>
              <LeadActivityLog leadId={lead.id} activities={activities} onActivityAdded={refetch} />
            </div>
          </div>
        )}
      </Sheet>

      <ConfirmationDialog
        open={!!pendingStatus}
        onClose={() => setPendingStatus(null)}
        onConfirm={handleConfirmTransition}
        title="Change lead status?"
        description={
          pendingStatus
            ? `This moves the lead to "${LEAD_STATUS_CONFIG[pendingStatus].label}" and logs it in the follow-up activity.`
            : undefined
        }
        confirmLabel="Change Status"
        loading={transitionStatus === "loading"}
        error={transitionError}
      />

      <ConfirmationDialog
        open={confirmingConvert}
        onClose={() => setConfirmingConvert(false)}
        onConfirm={handleConfirmConvert}
        title="Convert this lead to a Customer?"
        description={
          lead
            ? `Creates a Customer record for "${lead.name}" using this lead's name, email, and phone, marks the lead "Converted", and moves it to Contracts for contract conversion.`
            : undefined
        }
        confirmLabel="Convert"
        loading={convertStatus === "loading"}
        error={convertError}
      />
    </>
  );
}
