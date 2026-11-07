import type { Role } from "@/lib/permissions/permissions";

/**
 * Human-readable label for each `Role` — shared by the login persona
 * picker (`login-form.tsx`), the signed-in user menu (`user-menu.tsx`),
 * and the Staff module (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #4).
 * Extracted from two independent copies of the same map found while
 * building the Staff module — a third call site made the duplication
 * worth collapsing into one source of truth. CONFIGURABLE — same demo
 * role vocabulary as the rest of this app (see `docs/OPEN_QUESTIONS.md` #2).
 */
export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  customer: "Customer",
  project_manager: "Project Manager",
  site_engineer: "Site Engineer",
  purchaser: "Purchaser",
  store_personnel: "Store Personnel",
  finance: "Finance",
  approver: "Approver",
};
