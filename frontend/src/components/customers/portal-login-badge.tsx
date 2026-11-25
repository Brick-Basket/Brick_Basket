"use client";

import { usePortalLogin } from "@/hooks/use-portal-login";
import { Badge } from "@/components/ui/badge";

/**
 * Tells staff whether this customer can actually sign in to the portal.
 * The portal links a login to a Customer by e-mail, so "Not registered" is the
 * usual reason a customer says "I can't see my contract".
 */
export function PortalLoginBadge({ email }: { email: string }) {
  const has = usePortalLogin(email);
  if (has === null) return null;
  return has ? (
    <Badge variant="success" title="A portal account exists for this e-mail">Portal login active</Badge>
  ) : (
    <Badge variant="warning" title="The customer must register / sign in with this exact e-mail to see their contracts">
      Not registered on portal
    </Badge>
  );
}
