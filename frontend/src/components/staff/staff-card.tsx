"use client";

import { useState } from "react";
import Link from "next/link";
import { Briefcase, ChevronDown, Mail, MapPin, Pencil, Phone } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { ROLE_LABELS } from "@/lib/permissions/role-labels";
import { PROJECT_STATUS_CONFIG } from "@/components/projects/project-status-config";
import { ADMIN_ROUTES } from "@/lib/constants/routes";
import type { StaffMember } from "@/types/domain/staff";
import type { Project } from "@/types/domain/project";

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
  assignedProjects,
  onEdit,
}: {
  staff: StaffMember;
  /** Projects whose `assignedEngineerId` is this staff member — shown as an expandable list under the count. */
  assignedProjects: Project[];
  onEdit: (staff: StaffMember) => void;
}) {
  const [open, setOpen] = useState(false);
  const assignedProjectCount = assignedProjects.length;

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
        {assignedProjectCount === 0 ? (
          <p className="flex items-center gap-1.5">
            <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden />
            Not assigned to any project
          </p>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-controls={`staff-projects-${staff.id}`}
              className="flex w-full items-center gap-1.5 rounded text-left font-medium text-ink hover:text-brand-red focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
            >
              <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {`Assigned to ${assignedProjectCount} project${assignedProjectCount === 1 ? "" : "s"}`}
              <ChevronDown className={`ml-auto h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {open && (
              <ul id={`staff-projects-${staff.id}`} className="flex flex-col gap-2 border-t border-border pt-2">
                {assignedProjects.map((project) => {
                  const status = project.status ? PROJECT_STATUS_CONFIG[project.status] : null;
                  return (
                    <li key={project.id}>
                      <Link
                        href={`${ADMIN_ROUTES.projects}/${project.id}`}
                        className="flex flex-col gap-1 rounded-md border border-border p-2.5 hover:border-brand-red hover:bg-brand-red/5"
                      >
                        <span className="flex items-start justify-between gap-2">
                          <span className="font-medium text-ink">{project.name}</span>
                          {status && <Badge variant={status.tone}>{status.label}</Badge>}
                        </span>
                        <span className="flex items-center gap-1 text-xs text-ink-muted">
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                          {project.location}
                          {typeof project.progressPercentage === "number" && ` · ${project.progressPercentage}% complete`}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
