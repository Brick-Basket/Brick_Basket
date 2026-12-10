"use client";

import { ExportExcelButton } from "@/components/domain/export-excel-button";
import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/domain/empty-state";
import { ErrorState } from "@/components/domain/error-state";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { useStaffDirectory } from "@/hooks/use-staff";
import { useProjects } from "@/hooks/use-projects";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffForm } from "@/components/staff/staff-form";
import { STAFF_ROLES, type Role } from "@/lib/permissions/permissions";
import { ROLE_LABELS } from "@/lib/permissions/role-labels";
import type { StaffMember } from "@/types/domain/staff";
import type { Project } from "@/types/domain/project";

/**
 * Staff Management module (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap
 * #2/#4) — the admin roster this app was missing: a card grid (name,
 * role badges, email, phone, assigned-project count) plus an "Add Staff
 * Member" form, built on a new `StaffMember` entity kept deliberately
 * separate from the login/auth fixture (see `types/domain/staff.ts`'s
 * header comment). "Assigning staff to a project" is the existing
 * `/admin/projects/[id]` inline "Assigned Engineer" selector — this page
 * doesn't duplicate that with a second assignment UI, just reads from the
 * same `Project.assignedEngineerId` field to show each staff member's
 * current workload.
 */
export default function AdminStaffPage() {
  return (
    <PermissionGuard
      permission="staff:read"
      fallback={
        <div className="p-6 md:p-8">
          <ErrorState variant="forbidden" title="You don't have access to Staff Management" description="Ask an administrator for the staff:read permission." />
        </div>
      }
    >
      <AdminStaffContent />
    </PermissionGuard>
  );
}

function AdminStaffContent() {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<Role | "">("");
  const [formState, setFormState] = useState<{ mode: "create" | "edit"; staff?: StaffMember } | null>(null);

  const { status, error, staff, refetch } = useStaffDirectory();
  const { projects } = useProjects();

  const assignedProjectsByStaffId = useMemo(() => {
    const map = new Map<string, Project[]>();
    for (const project of projects) {
      if (!project.assignedEngineerId) continue;
      map.set(project.assignedEngineerId, [...(map.get(project.assignedEngineerId) ?? []), project]);
    }
    return map;
  }, [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((s) => {
      if (roleFilter && !s.roles.includes(roleFilter)) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
    });
  }, [staff, search, roleFilter]);

  return (
    <>
      <div className="flex flex-col gap-6 p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-semibold text-ink">Staff Management</h1>
            <p className="text-sm text-ink-muted">Everyone on the team, their roles, and how many projects they&apos;re currently assigned to.</p>
          </div>
          <PermissionGuard permission="staff:write">
            <Button onClick={() => setFormState({ mode: "create" })}>
              <Plus className="h-4 w-4" aria-hidden />
              Add Staff Member
            </Button>
          </PermissionGuard>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <Input
              placeholder="Search by name or email…"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex justify-end">
            <ExportExcelButton filename="staff" sheetName="Staff" fetchRecords={async () => filtered as object[]} />
          </div>
          <Select className="w-full max-w-[200px]" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as Role | "")}>
            <option value="">All roles</option>
            {STAFF_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        </div>

        {status === "loading" && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <LoadingSkeleton key={i} className="h-40 w-full" />
            ))}
          </div>
        )}

        {status === "error" && <ErrorState title="Could not load staff" description={error ?? undefined} onRetry={refetch} />}

        {status === "success" && filtered.length === 0 && (
          <EmptyState title="No staff match these filters" description="Try clearing a filter, or add a new staff member." />
        )}

        {status === "success" && filtered.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((member) => (
              <StaffCard
                key={member.id}
                staff={member}
                assignedProjects={assignedProjectsByStaffId.get(member.id) ?? []}
                onEdit={(s) => setFormState({ mode: "edit", staff: s })}
              />
            ))}
          </div>
        )}
      </div>

      <Dialog
        open={!!formState}
        onClose={() => setFormState(null)}
        title={formState?.mode === "edit" ? "Edit Staff Member" : "Add Staff Member"}
        description={formState?.mode === "edit" ? "Update contact details or roles." : "Add a new team member and the roles they hold."}
      >
        {formState && (
          <StaffForm
            mode={formState.mode}
            staff={formState.staff}
            onCancel={() => setFormState(null)}
            onSuccess={() => {
              setFormState(null);
              refetch();
            }}
          />
        )}
      </Dialog>
    </>
  );
}
