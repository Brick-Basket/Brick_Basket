import type { BadgeProps } from "@/components/ui/badge";
import type { ProjectStatus } from "@/types/domain/project";

/**
 * CONFIGURABLE — FRONTEND IMPLEMENTATION DECISION, this pass. Not
 * owner-confirmed; revisit once a real Project API defines its own status
 * machine (see `project.ts`'s `ProjectStatus` doc comment).
 */
export const PROJECT_STATUS_CONFIG: Record<ProjectStatus, { label: string; tone: BadgeProps["variant"] }> = {
  planning: { label: "Planning", tone: "neutral" },
  in_progress: { label: "In Progress", tone: "brand" },
  on_hold: { label: "On Hold", tone: "warning" },
  completed: { label: "Completed", tone: "success" },
};
