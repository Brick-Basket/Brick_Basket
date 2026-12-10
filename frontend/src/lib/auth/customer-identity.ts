import { customersAdapter } from "@/lib/api/adapters/customers-adapter";
import { findDemoUserByEmail } from "@/lib/auth/mock-users";
import { findRegisteredUserByEmail } from "@/lib/auth/registered-users-store";

/**
 * Links a signed-in portal user to their `Customer` record.
 *
 * ROOT CAUSE this module fixes: every portal page scoped its data with
 * `customerId === session.user.id`. That only held for the fixed demo persona
 * (its login id deliberately equals its Customer id). A self-registered
 * account gets a login id like `u_reg_…`, while the Customer record created
 * when a lead is converted gets `cust_…` — so the two never matched and a
 * contract sent to that customer was invisible to them in the portal.
 *
 * The business key that really links the two is the **email address**
 * (case-insensitive, trimmed): the lead/customer is created with the email the
 * person will register and sign in with. A real backend would put the resolved
 * `customerId` on the session; this is the mock equivalent.
 */
const normalize = (s: string) => s.trim().toLowerCase();

const resolved = new Map<string, string | null>();

/** Last resolved Customer id for a user (synchronous — lets pages render without an empty-state flash). */
export function getCachedCustomerId(user: { id: string; email: string }): string | null | undefined {
  return resolved.get(`${user.id}|${normalize(user.email)}`);
}

export async function resolveCustomerId(user: { id: string; email: string }): Promise<string | null> {
  const customers = await customersAdapter.list();
  const email = normalize(user.email);
  const match = customers.find((c) => normalize(c.email) === email) ?? customers.find((c) => c.id === user.id);
  const id = match?.id ?? null;
  resolved.set(`${user.id}|${email}`, id);
  return id;
}

/**
 * Does a customer portal login exist for this e-mail? (Demo persona or a
 * self-registered account.) Lets the admin side warn "this customer can't see
 * their contract yet — they haven't registered with this e-mail".
 */
export function hasPortalLogin(email: string): boolean {
  if (!email.trim()) return false;
  const demo = findDemoUserByEmail(email);
  if (demo?.roles.includes("customer")) return true;
  return !!findRegisteredUserByEmail(email);
}
