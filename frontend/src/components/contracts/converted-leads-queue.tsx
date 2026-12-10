"use client";

import Link from "next/link";
import { FileSignature, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { StatusBadge } from "@/components/domain/status-badge";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { CONTRACT_STATUS_CONFIG } from "@/components/contracts/contract-status-config";
import { useLeadContractLinks } from "@/hooks/use-lead-contract-links";
import { ADMIN_ROUTES } from "@/lib/constants/routes";
import { cn } from "@/lib/utils/cn";

/**
 * "Converted leads — contract conversion" queue on `/admin/contracts`
 * (Final Query #2). Every lead marked Converted lands here; each row either
 * offers "Create Contract" (pre-filled from the lead) while contract
 * conversion is pending, or shows the resulting contract number + status
 * once it has been drafted/sent/accepted — so the lead's progress through
 * contract processing is visible right where contracts are managed.
 */
export function ConvertedLeadsQueue() {
  const { status, links } = useLeadContractLinks();
  if (status !== "success" || links.length === 0) return null;

  const pending = links.filter((l) => !l.latest).length;

  return (
    <section aria-labelledby="converted-leads-heading" className="rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <h2 id="converted-leads-heading" className="font-heading text-base font-semibold text-ink">
            Converted leads — contract conversion
          </h2>
          <p className="text-xs text-ink-muted">
            Leads marked Converted move here to be turned into contracts. The contract appears against the lead once drafted.
          </p>
        </div>
        <Badge variant={pending > 0 ? "warning" : "success"}>
          {pending > 0 ? `${pending} awaiting contract` : "All converted leads have contracts"}
        </Badge>
      </div>
      <ul className="divide-y divide-border">
        {links.map(({ lead, customer, latest }) => (
          <li key={lead.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <div className="min-w-0">
              <p className="font-medium text-ink">{lead.name}</p>
              <p className="text-xs text-ink-muted">
                {lead.city || "—"} · {lead.subject}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {latest ? (
                <>
                  <span className="text-xs font-medium text-ink">{latest.contractNumber}</span>
                  <StatusBadge status={latest.status} config={CONTRACT_STATUS_CONFIG} />
                  <Link
                    href={`${ADMIN_ROUTES.contracts}/${latest.id}`}
                    className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                    View Contract
                  </Link>
                </>
              ) : (
                <>
                  <Badge variant="warning">Contract pending</Badge>
                  <PermissionGuard permission="contracts:write">
                    <Link
                      href={`${ADMIN_ROUTES.contracts}/new?leadId=${lead.id}${customer ? `&customerId=${customer.id}` : ""}`}
                      className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
                    >
                      <FileSignature className="h-3.5 w-3.5" aria-hidden />
                      Create Contract
                    </Link>
                  </PermissionGuard>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
