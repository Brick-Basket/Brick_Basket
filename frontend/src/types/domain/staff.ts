import type { Role } from "@/lib/permissions/permissions";

/**
 * StaffMember — the Staff Management module
 * (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #2/#4): a profile for admin/
 * engineering/operations personnel, listable and assignable to a `Project`
 * (via `Project.assignedEngineerId`), distinct from the login/auth fixture
 * (`DEMO_USERS` in `mock-users.ts`).
 *
 * **Deliberately a separate entity from the auth fixture, not an
 * extension of it.** `DEMO_USERS` is "one login persona per role," tightly
 * coupled to `MockAuthAdapter` — a real backend keeps staff/employee
 * records and login accounts in separate tables (someone can be staff
 * without a login yet, or share a login with several staff seats in a
 * small org). Modeling `StaffMember` on its own means "Add Staff Member"
 * here never needs to also mint a new login credential, which the
 * reference site's own "Add Staff Member" form doesn't do either (it only
 * ever captures name/email/phone/role — no password field).
 *
 * The 7 seeded staff that correspond to a real demo login persona
 * deliberately reuse that persona's id (`u_pm`, `u_engineer`, etc.) so
 * `Project.assignedEngineerId`/`Lead.assignedTo` (both populated from
 * `assignableStaffDirectory()`, which still reads `DEMO_USERS` directly —
 * see that function's own header comment on why it wasn't migrated onto
 * this adapter in this pass) keep resolving to the same person's Staff
 * profile. Extra staff with no corresponding login persona are also
 * seeded, to prove this module isn't limited to "exactly one person per
 * role" the way the login fixture is.
 *
 * `roles` reuses this app's own `Role` union (minus `"customer"`) rather
 * than the reference site's narrower Engineer/Contractor/Admin vocabulary
 * — see `claude/REFERENCE_SITE_ADMIN_AUDIT.md`'s note that our role model
 * is already more capable than the reference site's.
 */
export interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone?: string;
  roles: Role[];
  createdAt: string;
  updatedAt: string;
}

export type CreateStaffMemberInput = {
  name: string;
  email: string;
  phone?: string;
  roles: Role[];
};

export type UpdateStaffMemberInput = Partial<CreateStaffMemberInput>;
