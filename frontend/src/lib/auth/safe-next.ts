/**
 * Post-login redirect guard. The `?next=` param is whatever page the visitor
 * was on when they signed out / were bounced to /login — which may belong to a
 * DIFFERENT area than the account that signs in next (e.g. an admin signing in
 * after a customer left on /dashboard/contracts landed on "You don't have access
 * to this area"). `next` is honoured only if it is an internal path and fits the
 * signing-in role's area; otherwise the role's own home is used. Also rejects
 * protocol-relative (`//evil.com`) and absolute URLs (open-redirect guard).
 */
export function resolveNext(next: string | null, roles: string[], home: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return home;
  const isCustomer = roles.includes("customer");
  if (next.startsWith("/admin")) return isCustomer ? home : next;
  if (next.startsWith("/dashboard")) return isCustomer ? next : home;
  return next;
}
