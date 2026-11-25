"use client";

import { AlertTriangle } from "lucide-react";
import { useSession } from "@/components/providers/auth-provider";
import { useCustomerLink } from "@/hooks/use-customer-id";

/**
 * Shown on every portal page when the signed-in account's e-mail doesn't match
 * any Customer record. Without it the portal just says "No contracts yet",
 * which looks like a bug when the real cause is "the office created your
 * customer record with a different e-mail". Matching is by e-mail (see
 * `lib/auth/customer-identity.ts`).
 */
export function CustomerLinkNotice() {
  const { session } = useSession();
  const { status } = useCustomerLink();
  if (!session || status !== "unlinked") return null;

  return (
    <div
      role="status"
      className="mx-6 mt-6 flex items-start gap-3 rounded-card border border-warning/30 bg-warning/5 p-4 text-sm md:mx-8 md:mt-8"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
      <div className="flex flex-col gap-1">
        <p className="font-medium text-ink">Your account isn&apos;t linked to a BrickBasket customer record yet.</p>
        <p className="text-ink-muted">
          You&apos;re signed in as <span className="font-medium text-ink">{session.user.email}</span>. Contracts, payments and
          project updates appear here once the BrickBasket team has a customer record with this exact e-mail address. If you
          expect to see something, ask the team to check the e-mail on your customer record.
        </p>
      </div>
    </div>
  );
}
