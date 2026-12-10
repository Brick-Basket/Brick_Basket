"use client";

import Link from "next/link";
import { FileText, Images } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/domain/empty-state";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { SiteUpdateMediaGrid } from "@/components/site-updates/site-update-media-grid";
import { DOCUMENT_CATEGORY_CONFIG } from "@/components/documents/document-category-config";
import { useDocuments } from "@/hooks/use-documents";
import { useSiteUpdates } from "@/hooks/use-site-updates";
import { ADMIN_ROUTES, PORTAL_ROUTES } from "@/lib/constants/routes";
import { formatDate } from "@/lib/utils/format";
import type { Contract } from "@/types/domain/contract";

/**
 * Documents + photographs reflected into the contract itself (Final Query
 * #3: "customer module should reflect as contract generated & necessary
 * updates should reflect into the contract including photographs &
 * documents"). Shown at the bottom of every contract detail — admin and
 * customer — so a contract's page is the single place that tells the whole
 * story: what was agreed, which documents were filed against it
 * (`Document.contractId`), and the site photographs posted for the project it
 * is executed under (`Contract.projectId` -> `SiteUpdate`). The customer view
 * only ever receives `visibleToCustomer: true` records; staff see everything.
 */
export function ContractProgressUpdates({ contract, perspective }: { contract: Contract; perspective: "admin" | "customer" }) {
  const customerOnly = perspective === "customer" ? true : undefined;
  const { status: docStatus, result: docResult } = useDocuments({ contractId: contract.id, visibleToCustomer: customerOnly, pageSize: 100 });
  const { status: photoStatus, result: photoResult } = useSiteUpdates({
    projectId: contract.projectId ?? "__none__",
    visibleToCustomer: customerOnly,
    pageSize: 100,
  });
  const documents = docResult?.items ?? [];
  const updates = contract.projectId ? photoResult?.items ?? [] : [];
  const media = updates.flatMap((u) => u.media);

  return (
    <div className="grid gap-6 border-t border-border pt-4 lg:grid-cols-2">
      <section aria-labelledby={`contract-docs-${contract.id}`}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 id={`contract-docs-${contract.id}`} className="flex items-center gap-2 font-heading text-sm font-semibold text-ink">
            <FileText className="h-4 w-4 text-ink-muted" aria-hidden />
            Documents
          </h3>
          <Link
            href={perspective === "admin" ? `${ADMIN_ROUTES.documents}/${contract.id}` : PORTAL_ROUTES.documents}
            className="text-xs text-brand-red underline-offset-2 hover:underline"
          >
            {perspective === "admin" ? "Manage documents" : "All documents"}
          </Link>
        </div>
        {docStatus === "loading" ? (
          <LoadingSkeleton className="h-16 w-full" />
        ) : documents.length === 0 ? (
          <EmptyState title="No documents filed yet" description="Drawings, certificates and invoices filed against this contract appear here." className="py-6" />
        ) : (
          <ul className="divide-y divide-border rounded-card border border-border">
            {documents.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <div>
                  <p className="font-medium text-ink">{d.title}</p>
                  <p className="text-xs text-ink-muted">
                    {DOCUMENT_CATEGORY_CONFIG[d.category].label} · v{d.version} · {formatDate(d.uploadedAt)}
                  </p>
                </div>
                {perspective === "admin" && (
                  <Badge variant={d.visibleToCustomer ? "success" : "neutral"}>{d.visibleToCustomer ? "Shared" : "Internal"}</Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby={`contract-photos-${contract.id}`}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 id={`contract-photos-${contract.id}`} className="flex items-center gap-2 font-heading text-sm font-semibold text-ink">
            <Images className="h-4 w-4 text-ink-muted" aria-hidden />
            Site Photographs
          </h3>
          {perspective === "customer" && (
            <Link href={PORTAL_ROUTES.siteUpdates} className="text-xs text-brand-red underline-offset-2 hover:underline">
              All site updates
            </Link>
          )}
        </div>
        {!contract.projectId ? (
          <EmptyState title="No project linked yet" description="Photographs appear once this contract is linked to a project." className="py-6" />
        ) : photoStatus === "loading" ? (
          <LoadingSkeleton className="h-24 w-full" />
        ) : media.length === 0 ? (
          <EmptyState title="No photos posted yet" description="Site updates posted for this project will appear here." className="py-6" />
        ) : (
          <SiteUpdateMediaGrid media={media} compact />
        )}
      </section>
    </div>
  );
}
