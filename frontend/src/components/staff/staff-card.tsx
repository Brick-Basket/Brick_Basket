"use client";

import { Briefcase, Mail, Pencil, Phone } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { ROLE_LABELS } from "@/lib/permissions/role-labels";
import type { StaffMember } from "@/types/domain/staff";

/**
 * One card in the `/admin/staff` grid — reference-site parity item
 * (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #2/#4): name, role badge(s),
 * email, phone, and assigned-project count. `assignedProjectCount` is
 * passed in rather than computed here (same "stay a pure render
 * component" convention `ProjectCard` follows for its own computed value)
 * — it's a count of `Project.assignedEngineerId` matches, this app's
 * existing single-assignee model (see `/admin/projects/[id]`'s inline
 * "Assigned Engineer" selector, task that shipped the Projects module) —
 * there is no separate multi-select "Assign Staff" modal here the way the
 * reference site has one, since that would need a one-to-many
 * project↔staff model this app doesn't have.
 */
export function StaffCard({
  staff,
  assignedProjectCount,
  onEdit,
}: {
  staff: StaffMember;
  assignedProjectCount: number;
  onEdit: (staff: StaffMember) => void;
}) {
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="font-heading text-base font-semibold text-ink">{staff.name}</p>
        <PermissionGuard permission="staff:write">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onEdit(staff)} aria-label={`Edit ${staff.name}`}>
            <Pencil className="h-3.5 w-3.5" aria-hidden />
          </Button>
        </PermissionGuard>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {staff.roles.map((role) => (
          <Badge key={role} variant="brand">
            {ROLE_LABELS[role]}
          </Badge>
        ))}
      </div>

      <div className="flex flex-col gap-1.5 text-sm text-ink-muted">
        <a href={`mailto:${staff.email}`} className="flex items-center gap-1.5 hover:underline">
          <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {staff.email}
        </a>
        {staff.phone && (
          <a href={`tel:${staff.phone}`} className="flex items-center gap-1.5 hover:underline">
            <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {staff.phone}
          </a>
        )}
        <p className="flex items-center gap-1.5">
          <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {assignedProjectCount === 0
            ? "Not assigned to any project"
            : `Assigned to ${assignedProjectCount} project${assignedProjectCount === 1 ? "" : "s"}`}
        </p>
      </div>
    </Card>
  );
}
