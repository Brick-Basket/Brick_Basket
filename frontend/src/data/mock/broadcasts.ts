import type { BroadcastNotification } from "@/types/domain/broadcast";

/**
 * Seed data for the Broadcast Notifications module
 * (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #3/#6) — two examples so the
 * `/admin/notifications` sent-history list and the folded-in customer/staff
 * feeds aren't empty on first load. `createdByName` matches a real demo
 * persona (`mock-users.ts`) so "who sent this" reads as a real admin action.
 */
export const mockBroadcasts: BroadcastNotification[] = [
  {
    id: "broadcast_1",
    title: "Diwali office closure",
    message: "Our offices and site visits will be closed Nov 8–10 for Diwali. Site security and emergency contacts remain reachable as usual.",
    severity: "info",
    audience: "all",
    createdAt: "2026-11-02T09:00:00.000Z",
    createdByName: "Aditi Sharma",
  },
  {
    id: "broadcast_2",
    title: "New safety helmet policy at all sites",
    message: "Effective immediately, hard hats are mandatory for every site visit, including client walkthroughs. Please carry your own or collect one from the site office.",
    severity: "warning",
    audience: "staff",
    createdAt: "2026-10-20T06:30:00.000Z",
    createdByName: "Aditi Sharma",
  },
];
