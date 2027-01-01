"use client";

import { CustomerLink } from "@/components/customers/customer-link";
import Link from "next/link";
import { MapPin, User, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/domain/status-badge";
import { PROJECT_STATUS_CONFIG } from "@/components/projects/project-status-config";
import { formatINR, formatDate } from "@/lib/utils/format";
import { findDemoUserById } from "@/lib/auth/mock-users";
import { ADMIN_ROUTES } from "@/lib/constants/routes";
import type { Project } from "@/types/domain/project";
import type { Customer } from "@/types/domain/customer";

/**
 * One card in the `/admin/projects` grid — reference-site parity item
 * (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #1), card grid rather than a
 * `DataTable` since a project's identity is visual (name/client/location)
 * more than tabular, same reasoning `SiteUpdateCard` documents for its own
 * module.
 */
export function ProjectCard({
  project,
  customer,
  computedValue,
}: {
  project: Project;
  customer?: Customer;
  /** `getProjectValue` result — passed in, not computed here, so this stays a pure render component. */
  computedValue: number;
}) {
  const engineer = project.assignedEngineerId ? findDemoUserById(project.assignedEngineerId) : null;
  const status = project.status ?? "planning";

  return (
    <Card className={"flex flex-col gap-4 p-5" + (project.archivedAt ? " opacity-75" : "")}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-heading text-lg font-semibold text-ink">{project.name}</p>
          <p className="flex items-center gap-1 text-xs text-ink-muted">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden />
            {project.location}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusBadge status={status} config={PROJECT_STATUS_CONFIG} />
          {project.archivedAt && <Badge variant="warning">Archived</Badge>}
        </div>
      </div>

      <div className="flex flex-col gap-1.5 text-sm text-ink-muted">
        <p className="flex items-center gap-1.5">
          <User className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {customer ? <CustomerLink customerId={customer.id} name={customer.name} /> : "No customer yet"}
        </p>
        <p className="flex items-center gap-1.5">
          <Wallet className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {computedValue > 0 ? formatINR(computedValue) : "No accepted contract yet"}
        </p>
        <p>Engineer: {engineer ? engineer.name : <span className="italic">Unassigned</span>}</p>
        {project.expectedCompletionDate && <p>Due {formatDate(project.expectedCompletionDate)}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span>Progress</span>
          <span>{project.progressPercentage ?? 0}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
          <div className="h-full rounded-full bg-brand-red" style={{ width: `${project.progressPercentage ?? 0}%` }} />
        </div>
      </div>

      <Link href={`${ADMIN_ROUTES.projects}/${project.id}`} className="mt-1">
        <Button variant="outline" size="sm" className="w-full">
          View Details
        </Button>
      </Link>
    </Card>
  );
}
