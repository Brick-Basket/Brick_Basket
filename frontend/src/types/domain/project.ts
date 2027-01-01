import type { ProjectProgressSource } from "./project-progress-log";

/**
 * Project — minimal shape for now.
 *
 * Purpose: gives the Part 3 application shell (ProjectSelector, project
 * context) something real to switch between. This is intentionally a thin
 * slice of the eventual `Project` entity — almost every later module
 * (Contracts, Documents, Vendors, Supply Chain, Store, Schedule/DPR,
 * Finance) references a project by ID, and each of those parts will extend
 * this file with the fields it needs rather than duplicating a parallel
 * type. Not tied to one owning part in docs/MODULES.md for that reason.
 *
 * `progressPercentage` added in the Customer Module pass — the owner's
 * three-item scope for that module ("Payments", "Progress percentage",
 * "Progress photographs", relayed via WhatsApp, see docs/CHANGELOG.md)
 * named a project-wide completion percentage with no existing field or
 * computed aggregate anywhere in the app to back it at the time.
 *
 * Robustness follow-up (this pass, see docs/OPEN_QUESTIONS.md): the field
 * itself is unchanged, but it is no longer *only* a bare manually-typed
 * number. `src/lib/utils/project-progress.ts` can now derive a suggested
 * value from the existing Schedule module's own activity/quantity data
 * (`ScheduleActivity`/`ScheduleProgressEntry`, duration-weighted), and
 * every write to this field — whether staff type a number directly or
 * accept the computed suggestion — is logged to `ProjectProgressLogEntry`
 * (`project-progress-log.ts`) via `ProjectsAdapter.update`/`listProgressLog`.
 * This field still always wins for display — the computed figure is a
 * suggestion surfaced alongside it, never silently substituted.
 *
 * Backend ownership: persistence and the authoritative field set are
 * backend-owned once a real Project module/API exists.
 */
export interface Project {
  id: string;
  name: string;
  location: string;
  /** Distinguishes "my projects" for a customer session in the portal shell. */
  customerId?: string;
  /**
   * 0–100. For a project with Schedule activities, this is written
   * automatically — `ScheduleAdapter.syncProjectProgress` recomputes it
   * from Schedule's own data and writes it through `ProjectsAdapter.update`
   * every time Schedule changes, no staff action needed (see that
   * method's doc comment and `project-progress.ts`'s automatic-sync pass
   * header note). A project with no Schedule activities at all keeps
   * relying on a staff member typing a number directly from the Customer
   * Module. Either way it's still a snapshot, not computed on every read —
   * it only changes when one of those two write paths actually fires.
   */
  progressPercentage?: number;

  // --- Fields below added for the standalone Projects module
  // (`/admin/projects`) — FRONTEND IMPLEMENTATION DECISION, this pass. See
  // `claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #1: this file was previously
  // "a thin slice" with no admin list/detail surface of its own — every
  // field below is new. None of it overlaps what `Contract` already owns
  // (contract value stays computed from `ContractLineItem`s via
  // `getContractValue`/a project-level sum, never duplicated here — see
  // `project-value.ts`) — this is genuinely project-level data (site
  // specs, schedule dates, who's assigned) that no other entity carries.

  /** Where this project currently stands. Drives the status chip on the list/detail pages. Defaults to `"planning"` for a newly created project. */
  status?: ProjectStatus;
  /** Plot size in square feet, as captured at project creation. */
  plotSizeSqft?: number;
  /** Built-up area in square feet, as captured at project creation. */
  builtUpAreaSqft?: number;
  /** Plain `YYYY-MM-DD`. When construction is expected to begin. */
  startDate?: string;
  /** Plain `YYYY-MM-DD`. When construction is expected to finish — distinct from any actual completion date, which this app doesn't track separately yet. */
  expectedCompletionDate?: string;
  /** Staff id (from `assignableStaffDirectory()`) of the engineer/PM assigned to run this project day-to-day. `undefined` means unassigned. */
  assignedEngineerId?: string;

  // --- Archive fields (added 1 Jan 2027, "Project edit / archive / delete"
  // pass). FRONTEND IMPLEMENTATION DECISION, not owner-confirmed — see
  // docs/OPEN_QUESTIONS.md #108. An archived project is hidden from the
  // topbar project selector and the default Projects list, but stays in
  // every historical record and report that references it, and can be
  // restored. It is NOT a lifecycle status: `status` keeps whatever it was.

  /** ISO timestamp. Present only while the project is archived. */
  archivedAt?: string;
  /** Staff id of whoever archived it. */
  archivedBy?: string;
  archivedByName?: string;
  /** Required free-text reason given when archiving. */
  archiveReason?: string;
}

/** A project's lifecycle stage — FRONTEND IMPLEMENTATION DECISION, this pass. Not owner-confirmed; revisit once a real Project API defines its own status machine. */
export type ProjectStatus = "planning" | "in_progress" | "on_hold" | "completed";

/** Payload for creating a project directly from the admin Projects module. Always starts life with `status: "planning"` unless the caller overrides it. */
export type CreateProjectInput = {
  name: string;
  location: string;
  customerId?: string;
  status?: ProjectStatus;
  plotSizeSqft?: number;
  builtUpAreaSqft?: number;
  startDate?: string;
  expectedCompletionDate?: string;
  assignedEngineerId?: string;
};

/** Fields `ProjectsAdapter.update` accepts. Broadened this pass (previously only `progressPercentage`) to cover the new Projects module's edit surface — `progressPercentage`'s audit-logging behavior (`source`/`reason`) is unchanged and only applies when that one field is part of the patch. */
export type UpdateProjectInput = Partial<
  Pick<
    Project,
    | "name"
    | "location"
    | "customerId"
    | "status"
    | "plotSizeSqft"
    | "builtUpAreaSqft"
    | "startDate"
    | "expectedCompletionDate"
    | "assignedEngineerId"
    | "progressPercentage"
  >
> & {
  /**
   * Where this update came from — stamped onto the resulting
   * `ProjectProgressLogEntry`. Defaults to `"manual"` when omitted, so
   * every pre-existing call site (none outside this pass) keeps behaving
   * exactly as before. Only meaningful when `progressPercentage` is part
   * of this same patch.
   */
  source?: ProjectProgressSource;
  /** Free-text justification, surfaced in the progress history. See `ProjectProgressLogEntry.reason`'s doc comment for when the UI requires it. */
  reason?: string;
};
