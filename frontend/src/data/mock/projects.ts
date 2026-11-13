import type { Project } from "@/types/domain/project";

/**
 * Mock/demo only — reuses the names from the public Portfolio page for
 * continuity. `customerId` on `proj_commercial_complex`/`proj_modern_residence`
 * added alongside the Documents module's move to contract-scoped uploads
 * (owner corrections) — every document now needs a real contract behind
 * it, and a contract needs a customer, so these two projects (previously
 * customer-less demo rows) were given one each. See `mock/customers.ts`
 * and `mock/contracts.ts`'s `contract_7`/`contract_8`, and docs/OPEN_QUESTIONS.md.
 *
 * `progressPercentage` added in the Customer Module pass — manually-set
 * demo values only, see `Project.progressPercentage`'s doc comment.
 *
 * `status`/`plotSizeSqft`/`builtUpAreaSqft`/`startDate`/
 * `expectedCompletionDate`/`assignedEngineerId` added for the standalone
 * Projects module this pass (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap
 * #1) — demo values only, chosen to give the list/detail pages a plausible
 * spread of statuses and one unassigned project to exercise that state.
 */
export const mockProjects: Project[] = [
  {
    id: "proj_commercial_complex",
    name: "Commercial Complex",
    location: "Jharsuguda, Odisha",
    customerId: "cust_rohit_malhotra",
    progressPercentage: 42,
    status: "in_progress",
    plotSizeSqft: 18000,
    builtUpAreaSqft: 12000,
    startDate: "2026-03-01",
    expectedCompletionDate: "2027-02-28",
    assignedEngineerId: "u_pm",
  },
  {
    id: "proj_luxury_villa",
    name: "Luxury Villa",
    location: "Vadodara, Gujarat",
    customerId: "u_customer",
    progressPercentage: 68,
    status: "in_progress",
    plotSizeSqft: 4500,
    builtUpAreaSqft: 3200,
    startDate: "2025-11-10",
    expectedCompletionDate: "2026-12-15",
    assignedEngineerId: "u_engineer",
  },
  {
    id: "proj_modern_residence",
    name: "Modern Residence",
    location: "Lucknow, UP",
    customerId: "cust_modern_residence",
    // Seeded to match this project's Schedule-computed figure (43% across its
    // 8 seeded activities as of 11 Sept 2026) — Schedule now writes through to
    // this field on every edit, so a lower stale seed here would only disagree
    // with the Schedule page until someone happened to edit an activity.
    progressPercentage: 43,
    status: "in_progress",
    plotSizeSqft: 4800,
    builtUpAreaSqft: 3600,
    startDate: "2026-06-01",
    expectedCompletionDate: "2027-06-30",
    assignedEngineerId: "u_engineer",
  },
  // Added for broader demo coverage (not owner-named projects) — gives the
  // Global Project Selector, and the ACE → Requisition → RFQ → PO → GRN →
  // Stores chain, three more projects in three more states/cities to
  // filter real data by. See `mock/customers.ts`'s `cust_priya_deshmukh`/
  // `cust_devendra_rathore`/`cust_suresh_yadav`, and the matching rows
  // across every other supply-chain mock file.
  {
    id: "proj_riverside_apartments",
    name: "Riverside Apartments",
    location: "Pune, Maharashtra",
    customerId: "cust_priya_deshmukh",
    progressPercentage: 35,
    status: "in_progress",
    plotSizeSqft: 22000,
    builtUpAreaSqft: 16500,
    startDate: "2026-01-15",
    expectedCompletionDate: "2027-07-31",
    // Intentionally unassigned — exercises the "unassigned engineer" state on the list/detail pages.
  },
  {
    id: "proj_heritage_resort",
    name: "Heritage Resort",
    location: "Jaipur, Rajasthan",
    customerId: "cust_devendra_rathore",
    progressPercentage: 22,
    status: "on_hold",
    plotSizeSqft: 35000,
    builtUpAreaSqft: 21000,
    startDate: "2026-02-01",
    expectedCompletionDate: "2027-10-31",
    assignedEngineerId: "u_pm",
  },
  {
    id: "proj_gorakhpur_business_park",
    name: "Gorakhpur Business Park",
    location: "Gorakhpur, Uttar Pradesh",
    customerId: "cust_suresh_yadav",
    progressPercentage: 12,
    status: "planning",
    plotSizeSqft: 40000,
    builtUpAreaSqft: 0,
    startDate: "2026-09-01",
    expectedCompletionDate: "2028-03-31",
    assignedEngineerId: "u_engineer",
  },
];
