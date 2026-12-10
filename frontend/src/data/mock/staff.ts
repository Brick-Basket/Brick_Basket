import type { StaffMember } from "@/types/domain/staff";

/**
 * Mock/demo dataset only — never imported outside
 * `src/lib/api/adapters/staff-adapter.ts`. The first 7 entries
 * deliberately reuse the matching `DEMO_USERS` persona's id (see
 * `staff.ts`'s header comment) — `u_pm`, `u_engineer`, etc. The last two
 * have no corresponding login persona at all, to exercise a Staff
 * Management module that isn't limited to "one person per role."
 */
export const mockStaff: StaffMember[] = [
  {
    id: "u_admin",
    name: "Aditi Sharma",
    email: "admin@brickbasket.co.in",
    phone: "+91 98200 11001",
    roles: ["admin"],
    createdAt: "2026-01-05T06:00:00.000Z",
    updatedAt: "2026-01-05T06:00:00.000Z",
  },
  {
    id: "u_pm",
    name: "Karan Mehta",
    email: "pm@brickbasket.co.in",
    phone: "+91 98200 11002",
    roles: ["project_manager"],
    createdAt: "2026-01-05T06:00:00.000Z",
    updatedAt: "2026-01-05T06:00:00.000Z",
  },
  {
    id: "u_engineer",
    name: "Sana Iqbal",
    email: "engineer@brickbasket.co.in",
    phone: "+91 98200 11003",
    roles: ["site_engineer"],
    createdAt: "2026-01-05T06:00:00.000Z",
    updatedAt: "2026-01-05T06:00:00.000Z",
  },
  {
    id: "u_purchaser",
    name: "Vikram Nair",
    email: "purchaser@brickbasket.co.in",
    phone: "+91 98200 11004",
    roles: ["purchaser"],
    createdAt: "2026-01-05T06:00:00.000Z",
    updatedAt: "2026-01-05T06:00:00.000Z",
  },
  {
    id: "u_store",
    name: "Meera Joshi",
    email: "store@brickbasket.co.in",
    phone: "+91 98200 11005",
    roles: ["store_personnel"],
    createdAt: "2026-01-05T06:00:00.000Z",
    updatedAt: "2026-01-05T06:00:00.000Z",
  },
  {
    id: "u_finance",
    name: "Ananya Gupta",
    email: "finance@brickbasket.co.in",
    phone: "+91 98200 11006",
    roles: ["finance"],
    createdAt: "2026-01-05T06:00:00.000Z",
    updatedAt: "2026-01-05T06:00:00.000Z",
  },
  {
    id: "u_approver",
    name: "Rajesh Kumar",
    email: "approver@brickbasket.co.in",
    phone: "+91 98200 11007",
    roles: ["approver"],
    createdAt: "2026-01-05T06:00:00.000Z",
    updatedAt: "2026-01-05T06:00:00.000Z",
  },
  {
    // No corresponding login persona — a second site engineer, to show
    // this module isn't limited to one person per role.
    id: "staff_arvind_rao",
    name: "Arvind Rao",
    email: "arvind.rao@brickbasket.co.in",
    phone: "+91 98200 11008",
    roles: ["site_engineer"],
    createdAt: "2026-02-10T06:00:00.000Z",
    updatedAt: "2026-02-10T06:00:00.000Z",
  },
  {
    // No corresponding login persona — holds both PM and site_engineer,
    // to exercise a staff member with more than one role.
    id: "staff_lina_thomas",
    name: "Lina Thomas",
    email: "lina.thomas@brickbasket.co.in",
    phone: "+91 98200 11009",
    roles: ["project_manager", "site_engineer"],
    createdAt: "2026-03-18T06:00:00.000Z",
    updatedAt: "2026-03-18T06:00:00.000Z",
  },
];
