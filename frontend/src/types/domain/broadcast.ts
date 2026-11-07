import type { Role } from "@/lib/permissions/permissions";
import type { NotificationSeverity } from "@/types/domain/notification";

/**
 * `BroadcastNotification` — Admin-composed broadcast notifications
 * (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #3/#6), the one deliberate
 * exception to `AppNotification`'s "nothing is ever persisted" rule (see
 * `types/domain/notification.ts`'s header comment). Where `AppNotification`
 * is a live, render-time derivation of existing records needing attention,
 * a `BroadcastNotification` is a genuine record an admin chose to write:
 * someone typed a title and message and decided who should see it. The two
 * concepts are complementary, not competing — see `NotificationsAdapter`'s
 * header comment for how a `BroadcastNotification` is folded into the same
 * `AppNotification[]` feed every other rule already contributes to, under
 * the new `"broadcast"` category.
 *
 * `"all" | "customers" | "staff"` cover the reference site's "Send To"
 * field at the two most useful granularities for a construction-company
 * admin (every customer, or every internal team member) without requiring
 * a per-user multi-select against a user directory this app doesn't have
 * (see `mock-users.ts`'s header comment — there's no backend user list to
 * pick from, only 8 demo personas). A specific `Role` narrows further —
 * e.g. only `site_engineer`s — for the case where "all staff" is too broad.
 */
export type BroadcastAudience = "all" | "customers" | "staff" | Role;

export interface BroadcastNotification {
  id: string;
  title: string;
  message: string;
  severity: NotificationSeverity;
  audience: BroadcastAudience;
  /** ISO timestamp this broadcast was sent — never edited after creation (there is no edit/recall affordance, matching the reference site's own "Send" being the only action). */
  createdAt: string;
  createdByName: string;
}

export interface CreateBroadcastInput {
  title: string;
  message: string;
  severity: NotificationSeverity;
  audience: BroadcastAudience;
}
