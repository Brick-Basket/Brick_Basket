"use client";

import Link from "next/link";
import { ExternalLink, FileSignature, Mail, Phone, UserCheck } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/domain/data-table";
import { StatusBadge } from "@/components/domain/status-badge";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { findDemoUserById } from "@/lib/auth/mock-users";
import { cn } from "@/lib/utils/cn";
import { LEAD_SOURCE_CONFIG } from "@/components/leads/lead-source-config";
import { LEAD_STATUS_CONFIG } from "@/components/leads/lead-status-config";
import { CONTRACT_STATUS_CONFIG } from "@/components/contracts/contract-status-config";
import type { LeadContractLink } from "@/hooks/use-lead-contract-links";
import { ADMIN_ROUTES } from "@/lib/constants/routes";
import type { Lead } from "@/types/domain/lead";

/**
 * Table-row quick actions (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #8,
 * confirmed against the actual code: the only row action here used to be
 * "Edit" — no one-tap Call/Email, and converting a lead required opening
 * the detail drawer and changing status manually rather than an explicit
 * "Convert to Customer" action). Call/Email render as real `<a href="tel:…"
 * /mailto:…">` anchors styled via `buttonVariants` directly rather than
 * `<Button>` — `Button` always renders a literal `<button>` (see its own
 * header comment: no `asChild`/polymorphic support), and a `tel:`/`mailto:`
 * action needs to be a genuine link, not a button with an imperative
 * `location.href` side effect.
 */
export function LeadTable({
  leads,
  sortBy,
  sortDir,
  onSortChange,
  onView,
  onEdit,
  onConvert,
  customerIdByLeadId,
  contractLinks,
}: {
  leads: Lead[];
  sortBy?: string;
  sortDir?: "asc" | "desc";
  onSortChange: (key: string) => void;
  onView: (lead: Lead) => void;
  onEdit: (lead: Lead) => void;
  /** "Convert to Customer" quick action (gap #6) — hidden once the lead is already converted. */
  onConvert: (lead: Lead) => void;
  /**
   * leadId -> Customer.id, for converted leads whose resulting Customer
   * record can be found (built by the parent from `useCustomers()`'s
   * `leadId` reverse-pointer — see docs/OPEN_QUESTIONS.md). Interconnection
   * fix: a "Converted" lead used to dead-end here with only an "Edit"
   * action and no way back to the Customer record it became — the admin
   * had to go search `/admin/customers` by name. Optional because a
   * converted seed lead with no matching mock customer (or while the
   * customers list is still loading) should fall back to no link rather
   * than a broken one.
   */
  customerIdByLeadId?: Map<string, string>;
  /**
   * leadId -> lead/customer/contract chain (Final Query #2): a converted
   * lead shows its contract's number + status here once contract conversion
   * has started, or a "Create Contract" shortcut while it is still pending.
   */
  contractLinks?: Map<string, LeadContractLink>;
}) {
  const columns: DataTableColumn<Lead>[] = [
    {
      key: "name",
      header: "Lead",
      sortKey: "name",
      render: (lead) => (
        <div>
          <p className="font-medium text-ink">{lead.name}</p>
          <p className="text-xs text-ink-muted">{lead.email}</p>
        </div>
      ),
    },
    {
      key: "city",
      header: "City",
      sortKey: "city",
      render: (lead) => <span className="line-clamp-1">{lead.city || "—"}</span>,
    },
    {
      key: "source",
      header: "Source",
      render: (lead) => LEAD_SOURCE_CONFIG[lead.source].label,
    },
    {
      key: "status",
      header: "Status",
      sortKey: "status",
      render: (lead) => <StatusBadge status={lead.status} config={LEAD_STATUS_CONFIG} />,
    },
    {
      key: "assignedTo",
      header: "Assigned To",
      render: (lead) => {
        const staff = lead.assignedTo ? findDemoUserById(lead.assignedTo) : null;
        return staff ? staff.name : <span className="text-ink-muted">Unassigned</span>;
      },
    },
    {
      key: "receivedDate",
      header: "Date of Receipt",
      sortKey: "receivedDate",
      render: (lead) =>
        lead.receivedDate
          ? new Date(lead.receivedDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
          : "—",
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={leads}
      keyFor={(lead) => lead.id}
      sortBy={sortBy}
      sortDir={sortDir}
      onSortChange={onSortChange}
      onRowClick={onView}
      rowActions={(lead) => (
        <div className="flex items-center justify-end gap-1.5">
          <a
            href={`tel:${lead.phone}`}
            className={cn(buttonVariants({ variant: "outline", size: "icon" }), "h-8 w-8")}
            aria-label={`Call ${lead.name}`}
            title={`Call ${lead.phone}`}
          >
            <Phone className="h-3.5 w-3.5" aria-hidden />
          </a>
          <a
            href={`mailto:${lead.email}`}
            className={cn(buttonVariants({ variant: "outline", size: "icon" }), "h-8 w-8")}
            aria-label={`Email ${lead.name}`}
            title={`Email ${lead.email}`}
          >
            <Mail className="h-3.5 w-3.5" aria-hidden />
          </a>
          {lead.status === "converted" && contractLinks?.get(lead.id)?.latest && (
            <Link
              href={`${ADMIN_ROUTES.contracts}/${contractLinks.get(lead.id)!.latest!.id}`}
              onClick={(e) => e.stopPropagation()}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              title={`Contract ${contractLinks.get(lead.id)!.latest!.contractNumber}`}
            >
              <FileSignature className="h-3.5 w-3.5" aria-hidden />
              Contract: {CONTRACT_STATUS_CONFIG[contractLinks.get(lead.id)!.latest!.status].label}
            </Link>
          )}
          {lead.status === "converted" && contractLinks?.get(lead.id) && !contractLinks.get(lead.id)!.latest && (
            <PermissionGuard permission="contracts:write">
              <Link
                href={`${ADMIN_ROUTES.contracts}/new?leadId=${lead.id}`}
                onClick={(e) => e.stopPropagation()}
                className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
              >
                <FileSignature className="h-3.5 w-3.5" aria-hidden />
                Create Contract
              </Link>
            </PermissionGuard>
          )}
          {lead.status === "converted" && customerIdByLeadId?.get(lead.id) && (
            <Link
              href={`${ADMIN_ROUTES.customers}/${customerIdByLeadId.get(lead.id)}`}
              onClick={(e) => e.stopPropagation()}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              View Customer
            </Link>
          )}
          <PermissionGuard permission="leads:write">
            {lead.status !== "converted" && (
              <Button variant="outline" size="sm" onClick={() => onConvert(lead)}>
                <UserCheck className="h-3.5 w-3.5" aria-hidden />
                Convert
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => onEdit(lead)}>
              Edit
            </Button>
          </PermissionGuard>
        </div>
      )}
    />
  );
}
