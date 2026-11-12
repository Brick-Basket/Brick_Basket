/**
 * Temporary admin-module toggles — NOT part of the owner's Master
 * Frontend Prompt / Owner Requirements writeup. All three modules below
 * trace back to `claude/REFERENCE_SITE_ADMIN_AUDIT.md` — an audit of a
 * demo site the user built themselves *before* the formal owner
 * requirements writeup existed, not an owner-supplied requirement — and
 * were turned off at the owner's request so the admin Dashboard/nav match
 * the writeup again. See `docs/OPEN_QUESTIONS.md` #92 and
 * `docs/CHANGELOG.md`'s matching entry for the full story.
 *
 * Nothing was deleted: every type, adapter, mock record, page component,
 * and nav entry for these three modules is still in the repo, intact —
 * each one is just skipped at render time while its flag below is
 * `false`. To bring a module back, flip its flag to `true`; nothing else
 * needs to change (every call site that checks one of these flags is
 * listed below each constant).
 */

/**
 * `/admin/reports` (Reports & Analytics). Checked in:
 *  - `src/components/shell/nav-config.ts` (nav item)
 *  - `src/app/(internal)/admin/reports/page.tsx` (page content)
 */
export const ADMIN_REPORTS_ENABLED = false;

/**
 * `/admin/notifications` (admin-composed broadcast notifications) and its
 * fold-in to the shared notification feed. Checked in:
 *  - `src/components/shell/nav-config.ts` (nav item)
 *  - `src/app/(internal)/admin/notifications/page.tsx` (page content)
 *  - `src/lib/api/adapters/notifications-adapter.ts` (the `BroadcastNotification`
 *    fold-in that otherwise surfaces sent broadcasts in the Topbar bell,
 *    `/dashboard`, `/dashboard/notifications`, and `/admin`'s own "Needs
 *    your attention" section — restoring the Dashboard to its pre-broadcast,
 *    writeup-era Part 19 behavior while this is `false`)
 */
export const ADMIN_NOTIFICATIONS_BROADCAST_ENABLED = false;

/**
 * `/admin/settings` nav item only — the page itself was never built
 * (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #7, still "not yet
 * implemented" when this flag was added), so there's no route content to
 * gate; this just stops the nav from linking to a route with nothing
 * behind it. Checked in:
 *  - `src/components/shell/nav-config.ts` (nav item)
 */
export const ADMIN_SETTINGS_ENABLED = false;
