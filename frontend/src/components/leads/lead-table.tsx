"use client";

import { Mail, Phone, UserCheck } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/domain/data-table";
import { StatusBadge } from "@/components/domain/status-badge";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { findDemoUserById } from "@/lib/auth/mock-users";
import { cn } from "@/lib/utils/cn";
import { LEAD_SOURCE_CONFIG } from "@/components/leads/lead-source-config";
import { LEAD_STATUS_CONFIG } from "@/components/leads/lead-status-config";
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
}: {
  leads: Lead[];
  sortBy?: string;
  sortDir?: "asc" | "desc";
  onSortChange: (key: string) => void;
  onView: (lead: Lead) => void;
  onEdit: (lead: Lead) => void;
  /** "Convert to Customer" quick action (gap #6) — hidden once the lead is already converted. */
  onConvert: (lead: Lead) => void;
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
