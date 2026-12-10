"use client";

import { formatDateTime } from "@/lib/utils/format";
import type { ScheduleBasedProgress } from "@/lib/utils/project-progress";

/**
 * FEATURE ADDITION (owner follow-up on the Schedule page: "where will the
 * overall percentage be shown"). Read-only "whole project" progress
 * convenience, rendered above the Gantt/table on
 * `/admin/project-management/schedule`.
 *
 * Per-activity, Schedule already shows its own `percentComplete` (table +
 * Gantt bar fill), but nothing on this page ever rolled every activity up
 * into one "how far along is this project overall" figure — that number
 * already existed, just one screen away: `computeScheduleBasedProgress`
 * (`src/lib/utils/project-progress.ts`) reduces this exact same project's
 * `ScheduleActivity`/`ScheduleProgressEntry` data into a duration-weighted
 * completion percentage, and already powers both the Customer Detail
 * screen's `CustomerProjectProgress` editor (where staff accept or
 * override it as `Project.progressPercentage`) and the customer portal's
 * read-only `ProjectProgressSummary`.
 *
 * BUG FIX (owner report: every activity showed 100%/Completed on this page,
 * but this card still read 43%): this component used to fetch and compute
 * its own copy of the schedule/progress data via `useScheduleBasedProgress`,
 * entirely separate from `result.items`/`progressByActivity` that the
 * parent page already loads for the Gantt chart and table below. That
 * separate fetch only ran once, on mount / `projectId` change — it was
 * never told to refetch when a progress entry was added or edited on this
 * same page (`refetchProgress()` in the parent only refreshed its own
 * copy), so this card kept showing whatever the overall figure was on
 * first load, drifting further out of sync with the table every time
 * someone updated an activity's progress without reloading the page.
 * Fixed by making this a pure presentational component: the parent now
 * computes `progress` once, from the exact same `result.items` +
 * `progressByActivity` the table/Gantt already render, via
 * `computeScheduleBasedProgress` — so there is only ever one source of
 * truth on this page, and this card can never show a different number than
 * what's actually in the table beneath it.
 *
 * Purely a readout — no edit control, no "Use this value" action, no
 * write path. `Project.progressPercentage` (the number actually shown to
 * the customer) can only be changed from `CustomerProjectProgress`
 * (`customers:write`), unchanged by this addition; a schedule-only user
 * without `customers:write` can still see this card, but can't act on it,
 * matching this page's existing `schedule:read`/`schedule:write` split.
 */
export function ScheduleOverallProgress({ progress }: { progress: ScheduleBasedProgress | null }) {
  // `null` only when the project has no Schedule activities at all — the
  // page's own "No activities yet" empty state already covers that case,
  // so this renders nothing rather than a second, redundant empty message.
  if (!progress) return null;

  return (
    <div className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-ink">Overall Progress</p>
        {progress.asOf && <p className="text-xs text-ink-muted">Site data as of {formatDateTime(progress.asOf)}</p>}
      </div>
      <div className="flex items-center gap-3">
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-muted">
          <div
            className="h-full rounded-full bg-brand-red transition-[width]"
            style={{ width: `${Math.min(100, Math.max(0, progress.percentage))}%` }}
          />
        </div>
        <span className="w-14 text-right text-base font-semibold text-ink">{progress.percentage}%</span>
      </div>
      <p className="text-xs text-ink-muted">
        Duration-weighted across every activity below — the same figure shown on this project&apos;s Customer record.
      </p>
    </div>
  );
}
