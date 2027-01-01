"use client";

import { useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { ProjectForm } from "@/components/projects/project-form";
import { useSession } from "@/components/providers/auth-provider";
import { useArchiveProject, useRestoreProject } from "@/hooks/use-projects";
import { useDeleteProject } from "@/hooks/use-project-lifecycle";
import { describeProjectLinks, type ProjectLinkSummary } from "@/lib/api/adapters/project-lifecycle";
import type { Project } from "@/types/domain/project";

/**
 * The three project-lifecycle dialogs on the admin Project detail page
 * (Edit, Archive, Delete) plus the Restore action — "Project edit / archive
 * / delete" pass, 1 Jan 2027, docs/OPEN_QUESTIONS.md #108.
 *
 * The rules they enforce (all frontend decisions, not owner-confirmed):
 *   - Edit: anyone with `projects:write`; the Customer is locked once the
 *     project has any linked record.
 *   - Archive / Restore: `projects:archive` (admin only by default); archive
 *     needs a reason; fully reversible.
 *   - Delete: `projects:delete` (admin only); only when nothing at all is
 *     linked, and only after typing the project's name.
 */

export function customerLockReason(links: ProjectLinkSummary | null): string | undefined {
  if (links === null) return "Checking what is linked to this project…";
  if (links.total === 0) return undefined;
  return `Locked — this project already has ${describeProjectLinks(links)}, and those records carry their own customer.`;
}

export function EditProjectDialog({
  open,
  onClose,
  project,
  links,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  project: Project;
  /** `null` while still checking. */
  links: ProjectLinkSummary | null;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Edit Project" description="Correct the project's details. Status and engineer can also be changed from the dropdowns on the page.">
      <ProjectForm
        project={project}
        customerLockedReason={customerLockReason(links)}
        onCancel={onClose}
        onSuccess={() => {
          onClose();
          onSaved();
        }}
      />
    </Dialog>
  );
}

export function ArchiveProjectDialog({
  open,
  onClose,
  project,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  project: Project;
  onDone: () => void;
}) {
  const { session } = useSession();
  const { submit, status, error } = useArchiveProject();
  const [reason, setReason] = useState("");
  const loading = status === "loading";

  const confirm = async () => {
    if (!session) return;
    const result = await submit(project.id, reason, { id: session.user.id, name: session.user.name });
    if (result) {
      setReason("");
      onClose();
      onDone();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Archive this project?"
      description="It will disappear from the project selector and the default Projects list. Nothing is deleted: every contract, payment and report that uses it stays as it is, and you can restore it any time."
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button size="sm" onClick={confirm} disabled={loading || !reason.trim()}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Archive project
          </Button>
        </>
      }
    >
      <FormField label="Reason" htmlFor="archive-reason" required hint="For example: finished and handed over, cancelled, or created by mistake.">
        <Textarea id="archive-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
      {error && (
        <p role="alert" className="mt-2 text-sm text-error">
          {error}
        </p>
      )}
    </Dialog>
  );
}

export function DeleteProjectDialog({
  open,
  onClose,
  project,
  links,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  project: Project;
  /** `null` while still checking. */
  links: ProjectLinkSummary | null;
  onDeleted: () => void;
}) {
  const { session } = useSession();
  const { submit, status, error } = useDeleteProject();
  const [typed, setTyped] = useState("");
  const loading = status === "loading";
  const blocked = links !== null && links.total > 0;
  const canDelete = links !== null && links.total === 0 && typed.trim() === project.name.trim();

  const confirm = async () => {
    if (!session) return;
    const ok = await submit(project.id, { id: session.user.id, name: session.user.name });
    if (ok) {
      setTyped("");
      onClose();
      onDeleted();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Delete this project permanently?"
      description={
        blocked
          ? "This project can't be deleted because other records still use it."
          : "This cannot be undone. Only projects that nothing else uses can be deleted — for example one created by mistake."
      }
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={loading}>
            {blocked ? "Close" : "Cancel"}
          </Button>
          {!blocked && (
            <Button size="sm" onClick={confirm} disabled={loading || !canDelete}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              Delete project
            </Button>
          )}
        </>
      }
    >
      {links === null && <p className="text-sm text-ink-muted">Checking what is linked to this project…</p>}

      {blocked && (
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-sm text-ink">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
            <span>It is still used by {describeProjectLinks(links)}. Deleting it would leave those records pointing at nothing. Archive the project instead — that hides it without losing anything.</span>
          </div>
          <ul className="grid gap-1 text-sm text-ink-muted sm:grid-cols-2">
            {links.items.map((i) => (
              <li key={i.key}>
                {i.label}: <span className="font-medium text-ink">{i.count}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {links !== null && links.total === 0 && (
        <FormField label={`Type "${project.name}" to confirm`} htmlFor="delete-project-name">
          <Input id="delete-project-name" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
        </FormField>
      )}

      {error && (
        <p role="alert" className="mt-2 text-sm text-error">
          {error}
        </p>
      )}
    </Dialog>
  );
}

/** Small hook-backed helper so the page doesn't need its own state for Restore. */
export function useRestoreAction(onDone: () => void) {
  const { session } = useSession();
  const { submit, status, error } = useRestoreProject();
  const restore = async (projectId: string) => {
    if (!session) return;
    const result = await submit(projectId, { id: session.user.id, name: session.user.name });
    if (result) onDone();
  };
  return { restore, restoring: status === "loading", restoreError: error };
}
