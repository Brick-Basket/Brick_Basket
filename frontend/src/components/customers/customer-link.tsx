"use client";

import Link from "next/link";
import { ADMIN_ROUTES } from "@/lib/constants/routes";
import { usePermission } from "@/lib/permissions/use-permission";

/**
 * A customer's name, rendered as a link to their Customer record
 * (`/admin/customers/[id]`) wherever a module shows "who is this for" —
 * Payments, GSTR, MRC, Documents, Projects, Receipts panels. This is the
 * "everything connects to the Customer Module" glue: before it, ten screens
 * printed the name as dead text.
 *
 * Staff-side only: the link is rendered only when the viewer holds
 * `customers:read` (the same permission that guards the route itself). A
 * customer in the portal who sees their own name on a shared component gets
 * plain text instead of a link to a route they cannot open. Inside a
 * clickable table row the click is stopped from also triggering the row's
 * own `onRowClick`.
 */
export function CustomerLink({
  customerId,
  name,
  className,
}: {
  customerId?: string | null;
  name: string;
  className?: string;
}) {
  const canOpen = usePermission("customers:read");
  if (!customerId || !canOpen) return <span className={className}>{name}</span>;
  return (
    <Link
      href={`${ADMIN_ROUTES.customers}/${customerId}`}
      onClick={(e) => e.stopPropagation()}
      className={`underline-offset-2 hover:text-brand-red hover:underline ${className ?? ""}`}
    >
      {name}
    </Link>
  );
}
