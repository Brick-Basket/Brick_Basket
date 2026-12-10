# Reference Site Audit — brickbasket.vercel.app (admin panel)

**Purpose:** `brickbasket.vercel.app` (admin login `admin@brickbasket.in`) is a demo site the user built themselves, before the formal owner requirements writeup existed — not something the client/owner supplied as a reference. The user asked for a full walkthrough of its admin panel — Lead Management onward — followed by a list of things worth considering for *our* current Next.js build. This is an input document only. Nothing here has been implemented; the user will decide what to act on.

**Method:** Part 1 was reviewed via 27 screenshots the user captured from their own logged-in session (Claude does not enter credentials on live, non-local hosted sites — see note at the end), covering every sidebar section. Part 2 then went back into our actual codebase (routes, types, adapters, page components) to confirm which of those observations are real gaps versus already covered, so this isn't just a visual comparison.

---

## Status update (2026-11-07) — gap-closing pass

The user decided to act on most of this list. The items below are now built, type-checked, lint-clean, and live-verified against the running app; each is marked ✅ **IMPLEMENTED** inline where it's discussed, with the commit and the module/doc that covers it. Nothing in the original Part 1/Part 2 text below was removed or rewritten — this is additive, so the audit itself stays intact as a record of what was found. The one item still open for an explicit owner decision is #9 (Document Management scope — see that section).

Closed this pass, in build order: **#1** Projects module (`b54815e`) → **#6** Convert Lead to Customer + Leads quick row actions (`4c64339`) → **#7** Portfolio Payments dashboard (`edc3659`) → **#2** Staff Management (`19af7cf`) → **#4** Reports & Analytics (`355c45c`) → **#3** Admin-composed broadcast notifications (`f148f50`). **#5** (Admin Settings) is in progress next. **#8** (auto-generated milestone payment schedule) and the dashboard trend-chart item are not yet started. **#9** (Documents scope) and **#12** (real backend file storage) remain open, by design — they need an owner decision or a backend, not more frontend work.

---

## Part 2 — Confirmed against our actual code (do this part first)

Read in this order: these are no longer "worth checking," they're verified by reading `routes.ts`, the domain types, and the relevant page/component files.

### Real structural gaps — nothing exists yet

1. **No standalone Project entity or admin module.** `src/types/domain/project.ts` is explicitly "a thin slice" — `{id, name, location, customerId?, progressPercentage?}`. No plot size, built-up area, total cost, start/completion dates, assigned engineer, or status live on it. There is no `/admin/projects` route at all (confirmed against `ADMIN_ROUTES` in `src/lib/constants/routes.ts`) — no project list, no project detail page with tabs for Overview/Progress/Payments/Documents the way the reference site has. Today a "project" is just the thing Contracts, Documents, Schedule, DPR etc. each separately reference by `projectId` — there's no single page that pulls all of that together into one project record. **This is the single biggest structural gap found**, and most of the other items below are really facets of it.

   ✅ **IMPLEMENTED** (`b54815e`, Projects-module pass, pre-dating this pass) — `/admin/projects` (list) and `/admin/projects/[id]` (detail: Overview & Timeline / Progress Updates / Payments / Documents tabs). `Project` gained status, assigned-engineer, and dates; `reports:read` and `staff:read`/`staff:write` permission keys were reserved in this same pass for gaps #4 and #2 below. See `docs/MODULES.md` row 2a.

2. **No Staff Management module.** No `/admin/staff` route, no staff list/add-staff page, no "assign staff to project" flow anywhere in the codebase (confirmed by route table + repo-wide search). Engineers/contractors exist only as demo user accounts with roles, with no admin UI to list them, see their workload, or assign them to a project.

   ✅ **IMPLEMENTED** (`19af7cf`, Staff-module pass) — new `StaffMember` entity (deliberately separate from the `DEMO_USERS` login fixture), `/admin/staff` card grid with search/role filter and "Add Staff Member," per-card assigned-project count. "Assign staff to a project" stayed the existing `/admin/projects/[id]` inline single-assignee selector rather than a second multi-select modal. See `docs/MODULES.md` row 11a, `docs/DATA_MODELS.md`'s `StaffMember` section.

3. **No admin broadcast-notification tool.** No `/admin/notifications` route. We do have a notification *feed* (`useNotifications`, shared by the Ops Dashboard's "Needs your attention" list, the topbar bell, and the customer portal) — but that's read-only and system-generated. There is no admin screen to compose an arbitrary message with a severity/type and push it to some or all customers.

   ✅ **IMPLEMENTED** (`f148f50`, Notifications-module pass) — new `BroadcastNotification` entity (the one persisted record in an otherwise fully computed module), `/admin/notifications` compose screen (Send To: Everyone / All Customers / All Staff / a specific role; Notification Type: Info/Success/Warning/Alert; Title; Message) plus a sent-history list. A sent broadcast is folded straight into the existing `AppNotification` feed for every targeted viewer — verified live that an "all"-audience broadcast reaches a customer persona's dashboard while a "staff"-only one correctly doesn't. See `docs/NOTIFICATIONS.md`.

4. **No Reports/Analytics page.** No `/admin/reports` route. `cost-management`, `project-cost`, and `cost-to-complete` exist but are finance-specific — there's no portfolio-wide view (project-status breakdown, lead-conversion rate, staff workload).

   ✅ **IMPLEMENTED** (`355c45c`, Reports-module pass) — `/admin/reports`: Total Contract Value, Collected, Active Projects, and Lead Conversion stat cards, plus a Project Portfolio Status breakdown and a Staff Workload panel (both bar-charted). Built entirely from data already modeled elsewhere (no new entity or adapter). See `docs/MODULES.md` row 11b.

5. **No admin Settings page.** No self-service profile / notification-preferences / change-password screen for staff accounts.

   🔲 **Not yet implemented** — next in priority order as of this update.

6. **No automatic "Convert Lead to Customer."** Confirmed in `src/app/(internal)/admin/customers/new/page.tsx`, which literally says "Create a customer profile directly, **without first converting a lead**." `"converted"` is only a status value a lead can be manually set to (`lead-status-config.ts`) — nothing auto-creates a Customer record or carries over name/phone/email from the Lead. Today, converting a lead means re-typing their details into a brand-new Customer form by hand.

   ✅ **IMPLEMENTED** (`4c64339`) — `useConvertLeadToCustomer()` pre-fills and creates a `Customer` from the Lead's name/email/phone (stamped with `leadId`) and transitions the Lead to `"converted"`, reachable from both the Leads table row and the detail drawer, routing straight to the new Customer's page on success.

7. **No portfolio-wide Customer Payments dashboard.** `/admin/finance/payments` (checked directly) has no Total Revenue / Collected / Pending / Overdue stat cards and no per-project rollup with a progress bar. It's a payment/receipt ledger, filterable by project/invoice/contract/customer. The `OutstandingContractsPanel` added this session (on the Receipts tab) is related but narrower — it only surfaces *accepted contracts with a balance still owed*, not a full portfolio status view across every project.

   ✅ **IMPLEMENTED** (`edc3659`) — new "Portfolio" tab on `/admin/finance/payments`: Total Contract Value / Collected / Outstanding stat cards plus one row per project (customer, progress bar, value/received/outstanding, status), including a synthetic "Not linked to a project" row for accepted contracts with no `projectId`. Verified against hand-computed totals from the mock data.

8. **No auto-generated milestone payment schedule.** `Contract`/`ContractLineItem` (`contract.ts`) is fully manual, line-item-by-line-item — there's no "generate 6 standard milestones as a % of contract value" convenience the way the reference site auto-builds a payment schedule the instant a project is created.

   🔲 **Not yet implemented** — lower priority (see Summary, item 10); layered on top of the existing manual Contract flow as a convenience, not a replacement, whenever it's picked up.

### A real but deliberate tradeoff — confirm it's still wanted

9. **Document Management is contract-scoped only, by design.** `admin/documents/page.tsx`'s own header comment cites an explicit owner correction: "document uploading permission shall be routed through respective contract only." So you click into one contract to see/upload its documents — there is no single flat, searchable, category-filterable table of *every* document across *every* contract (Agreements/Plans/Receipts/Certificates/Government/Other) the way the reference site's `/admin-documents` page has. This was a deliberate decision at the time, not an oversight — worth a yes/no: do you still want documents locked to contract-by-contract browsing, or would a global cross-contract index (in addition to, not instead of, the per-contract view) be useful for things like "show me every Soil Test Report on file"?

   🔲 **Still open** — unchanged by this pass; needs an explicit yes/no before any build, per the note above.

### Checked and corrected — not actually gaps (ours is already ahead here)

- **Leads already have `source` and `assignedTo` fields** (`lead-table.tsx`) — the reference site's Leads list has neither. My first-pass note in Part 1 was wrong to flag this as a shared gap.
- **Leads already have a Kanban pipeline view** (`lead-kanban.tsx`) with drag-style status transitions, in addition to the table — more capable than the reference site's flat table + dropdown menu. The one real gap here is narrower than I first described: the **table view's row action is just "Edit"** (click-through required for a quick status change or to email/call), where the reference site has instant inline actions on every row. Worth a lighter touch-up — add quick status-transition / call / email affordances to the table row, not a bigger leads rebuild — rather than the "Leads module" item I originally flagged.

  ✅ **IMPLEMENTED** (`4c64339`, bundled with Convert Lead to Customer) — the table's row actions now render real `tel:`/`mailto:` Call/Email links plus a "Convert" button (hidden once already converted) alongside "Edit"; the detail drawer got the same "Convert to Customer" action.

- **Role/permission model (8 granular roles: admin, customer, project_manager, site_engineer, purchaser, store_personnel, finance, approver) is already well ahead** of the reference site's 3 (Admin/Engineer/Contractor).
- **The Ops Dashboard (`admin/page.tsx`) is action-oriented**, not vanity-metric-oriented: it's a cross-module work-queue (new leads, contracts pending acceptance, requisitions/POs awaiting approval, issued POs without GRN, overdue tax, projects over estimate, schedule activities behind), not just totals. That's arguably more useful day-to-day than the reference site's revenue/enquiry trend charts — but it does mean we have **no trend-over-time visualization** (revenue or enquiry volume by month, with a % change) and no simple "business health at a glance" numbers (total revenue, active project count) for an owner-level monthly view. That's the one genuine gap on the dashboard side, not the dashboard's overall design.

  🔲 **Not yet implemented** — the "business health at a glance" numbers are now covered by the new `/admin/reports` page (gap #4 above); the trend-over-time *chart* itself (month-by-month revenue/enquiry with % change) is still open — see Summary, item 9.

---

## Part 1 — Full walkthrough of the reference site (context for the above)

### 1. Dashboard
Greeting header; six stat cards (Total Users, Active Projects, New Enquiries, Pending Payments with "Action Needed", Total Revenue, Today's Updates); a Monthly Enquiries bar chart; a Monthly Revenue line chart with a "+8% vs last month" callout; a Project Status Breakdown donut; a Recent Activity feed.

### 2. Leads
Flat table — Name, Phone, City, Budget (free-text range), Type, Status, Date — with a per-row **⋮ menu**: Call, Email, Mark as Contacted, Mark as Qualified, Convert to Customer, Reject, all one click.

### 3. Projects
Card grid (name, client, location, assigned staff, due date, status, progress %, value). "New Project" is one modal capturing Project Details + Timeline + Customer Details together — creates the customer inline, no separate conversion/contract step. Detail page has four tabs: **Overview & Timeline** (client card, technical-specs card, fixed 8-stage construction timeline), **Progress Updates** (the project's photo-update feed), **Payments** (a 6-milestone schedule auto-generated from Total Cost, each with target/paid amount, status, due/paid dates), **Documents** (project-scoped list).

### 4. Staff
Card grid (name, role badge, email, phone, assigned-project count). "Add Staff Member" captures name/email/phone/role (Engineer/Contractor/Admin only). A separate "Assign Staff" modal on each project is a simple multi-select checklist.

### 5. Upload Progress
One combined form — project picker, title, description, stage dropdown, completion-% slider, drag-and-drop photo upload (up to 10, 5MB each) — single submit. This is their DPR/site-update equivalent.

### 6. Payments (portfolio-level)
Stat cards (Total Revenue, Collected, Pending, Overdue) across every project, then one row per project (customer, project, total/paid/remaining, progress bar, status). Drilling in shows the same 6-milestone schedule plus a transaction history (date, amount, method, ID, recorded by).

### 7. Documents (global)
`/admin-documents` — a single cross-project library, not nested per project. Search + category filter (Agreements/Plans/Receipts/Certificates/Government/Other); table of document/project/category/details/actions. Files are genuinely stored (Supabase storage URLs visible), not session-only mocks.

### 8. Notifications
Pure outbound broadcast composer — Send To, Notification Type (Info/Success/Warning/Alert, color-coded), Title, Message, Send — writes into each customer's notification bell. Not an activity/audit log.

### 9. Reports
Light BI rollup: four top stat cards (Total Revenue, Collected, Active Projects, Lead Conversion), a Project Portfolio Status breakdown, a Staff Workload card (active-project count per engineer/contractor). No export, no date-range filter, no report builder.

### 10. Settings
Three tabs — Profile Information (name, locked email, phone, locked role), Notifications (Email Alerts / SMS toggles), Security (Change Password accordion). Nothing org-wide — no numbering config, no integrations, no permission editor.

---

## Summary — candidates worth the owner's consideration

In rough priority order (how much it would move the needle, weighed against how cheaply it could be added given what already exists):

1. ✅ **IMPLEMENTED** (`b54815e`) — **A real Project entity + `/admin/projects` module** (list + detail with Overview/Progress/Payments/Documents in one place) — this is the foundation the other gaps sit on top of; worth deciding first since it may change the shape of the rest.
2. ✅ **IMPLEMENTED** (`4c64339`) — **Automatic "Convert Lead to Customer"** — pre-fill/auto-create a Customer from a Lead's existing name/phone/email/city instead of manual re-entry. Small, high-frequency-action payoff.
3. ✅ **IMPLEMENTED** (`edc3659`) — **Portfolio-level Customer Payments dashboard** — Total/Collected/Pending/Overdue + per-project rollup, buildable largely from what `getOutstandingContracts` and the Payment adapter already expose.
4. ✅ **IMPLEMENTED** (`19af7cf`) — **Staff Management module** — list, add, and a fast "assign to project" checklist, plus the Staff Workload view under Reports.
5. ✅ **IMPLEMENTED** (`355c45c`) — **Admin Reports/Analytics page** — project-status breakdown, lead-conversion rate, staff workload; a genuinely new page, not an extension of an existing one.
6. ✅ **IMPLEMENTED** (`f148f50`) — **Admin-composed broadcast notifications**, as a complement to the existing automatic notification feed (different concept, both useful).
7. 🔲 **Not yet implemented — next up** — **Admin Settings page** for staff self-service (profile, notification prefs, password) — currently doesn't exist at all.
8. ✅ **IMPLEMENTED** (`4c64339`) — **Quick inline row actions on the Leads table** (status, call, email) — smaller than the above, but closes the one real gap in an otherwise-ahead Leads module.
9. 🔲 **Not yet implemented** — **Dashboard trend-over-time chart(s)** (revenue/enquiry by month with % change) added alongside the existing work-queue metrics, not replacing them.
10. 🔲 **Not yet implemented** — **Optional auto-generated milestone payment schedule from contract value**, layered on top of the existing manual line-item Contract flow as a convenience, not a replacement.
11. 🔲 **Still open — needs an owner yes/no** — **Global, filterable, cross-contract Documents index** — flagged as a tradeoff, not a flat gap, since the contract-scoped design was a deliberate earlier owner correction; worth a direct yes/no before touching it.
12. 🔲 **Still open — needs a real backend** — **Real backend file storage** for Document Management — already a known, tracked limitation (`docs/FILE_UPLOADS.md`), not new information, but the reference site is a concrete example (Supabase storage) of the kind of backend needed once this moves off mocks.

Everything above is a *candidate*, not a recommendation to build — this is the list for you to tell me what to do and what not to do with. 6 of 12 are now built; #7 (Settings) is next, and #9/#11/#12 need either your decision or a real backend before they can move.

**Note on method:** Claude does not enter login credentials into live, non-local hosted sites even when supplied directly by the user — this is a hard platform safety rule, not a judgment call. That's why Part 1 was done via the user's own logged-in screenshots rather than Claude logging in directly.
