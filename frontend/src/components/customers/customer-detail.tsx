"use client";

import { PortalLoginBadge } from "@/components/customers/portal-login-badge";
import Link from "next/link";
import { ClipboardCheck, FileText, FileSignature, Images, Pencil, UserPlus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ErrorState } from "@/components/domain/error-state";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { EmptyState } from "@/components/domain/empty-state";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { PaymentTable } from "@/components/payments/payment-table";
import { SiteUpdateMediaGrid } from "@/components/site-updates/site-update-media-grid";
import { CustomerProjectProgress } from "@/components/customers/customer-project-progress";
import { useCustomer } from "@/hooks/use-customers";
import { useLead } from "@/hooks/use-leads";
import { useContracts } from "@/hooks/use-contracts";
import { useMRCs } from "@/hooks/use-mrc";
import { useDocuments } from "@/hooks/use-documents";
import { LEAD_STATUS_CONFIG } from "@/components/leads/lead-status-config";
import { LEAD_SOURCE_CONFIG } from "@/components/leads/lead-source-config";
import { CONTRACT_STATUS_CONFIG } from "@/components/contracts/contract-status-config";
import { MRC_STATUS_CONFIG } from "@/components/mrc/mrc-status-config";
import { DOCUMENT_CATEGORY_CONFIG } from "@/components/documents/document-category-config";
import { getContractValue, getTotalReceivedForContract } from "@/components/payments/payment-math";
import { ADMIN_ROUTES } from "@/lib/constants/routes";
import { useProjects } from "@/hooks/use-projects";
import { usePayments } from "@/hooks/use-payments";
import { useSiteUpdates } from "@/hooks/use-site-updates";
import { formatINR, formatDate } from "@/lib/utils/format";
import type { Project } from "@/types/domain/project";

/**
 * Customer detail — built against the owner's 3-item scope for the
 * Customer Module ("Payments", "Progress percentage", "Progress
 * photographs", relayed via WhatsApp — see docs/CHANGELOG.md): a profile
 * card, one "Projects & Progress" block per linked `Project`, a Payments
 * rollup (reusing `PaymentTable`, exactly as `/admin/finance/payments`
 * renders it), and a Progress Photos gallery per project (reusing
 * `SiteUpdateMediaGrid`, filtered to `visibleToCustomer: true` — the same
 * photos this customer already sees in their own portal).
 *
 * `CustomerProjectProgress` (the "Projects & Progress" block) moved out to
 * its own file, `customer-project-progress.tsx`, in the "robust progress
 * mapping" follow-up pass — see that file's header comment for what it now
 * does beyond a plain editable number.
 */
export function CustomerDetail({ customerId, onEdit }: { customerId: string; onEdit: () => void }) {
  const { status, error, customer, refetch } = useCustomer(customerId);
  const { projects } = useProjects({ customerId });
  const { status: paymentsStatus, result: paymentsResult } = usePayments({ customerId, pageSize: 50 });
  const { status: contractsStatus, result: contractsResult } = useContracts({ customerId, pageSize: 100 });
  const { status: mrcStatus, result: mrcResult } = useMRCs({ customerId, pageSize: 100 });
  const { status: documentsStatus, result: documentsResult } = useDocuments({ customerId, pageSize: 100 });

  if (status === "loading") {
    return (
      <div className="flex flex-col gap-3">
        <LoadingSkeleton className="h-32 w-full" />
        <LoadingSkeleton className="h-48 w-full" />
      </div>
    );
  }

  if (status === "error") {
    return <ErrorState title="Could not load this customer" description={error ?? undefined} onRetry={refetch} />;
  }

  if (!customer) {
    return <ErrorState title="Customer not found" />;
  }

  const payments = paymentsResult?.items ?? [];
  const totalReceived = payments.reduce((sum, p) => sum + p.amount, 0);
  const contracts = contractsResult?.items ?? [];
  const mrcs = mrcResult?.items ?? [];
  const documents = documentsResult?.items ?? [];
  // Billing roll-up covers accepted contracts only — a receipt can only be recorded against one
  // (see `PaymentAdapter.create`), so a draft/declined contract is not "owed".
  const accepted = contracts.filter((c) => c.status === "accepted");
  const acceptedValue = accepted.reduce((sum, c) => sum + getContractValue(c), 0);
  const acceptedReceived = accepted.reduce((sum, c) => sum + getTotalReceivedForContract(payments, c.id), 0);
  const outstanding = Math.max(0, acceptedValue - acceptedReceived);
  const projectName = (id?: string) => projects.find((p) => p.id === id)?.name;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-heading text-2xl font-semibold text-ink">{customer.name}</h1>
              <p className="text-sm text-ink-muted">
                {customer.email} · {customer.phone}
              </p>
              <div className="mt-2">
                <PortalLoginBadge email={customer.email} />
              </div>
            </div>
            <PermissionGuard permission="customers:write">
              <Button variant="outline" size="sm" onClick={onEdit}>
                <Pencil className="h-4 w-4" aria-hidden />
                Edit
              </Button>
            </PermissionGuard>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge variant={customer.leadId ? "brand" : "neutral"}>{customer.leadId ? "From Lead" : "Direct"}</Badge>
            {contracts.length > 0 && <Badge variant="brand">{contracts.length} contract{contracts.length === 1 ? "" : "s"} generated</Badge>}
            {payments.length > 0 && <Badge variant="success">{formatINR(totalReceived)} received</Badge>}
            {accepted.length > 0 && outstanding > 0 && <Badge variant="warning">{formatINR(outstanding)} outstanding</Badge>}
          </div>

          {customer.leadId && <OriginatingLead leadId={customer.leadId} />}

          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            {customer.alternatePhone && (
              <div>
                <dt className="text-xs text-ink-muted">Alternate Phone</dt>
                <dd className="text-ink">{customer.alternatePhone}</dd>
              </div>
            )}
            {customer.address && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-ink-muted">Address</dt>
                <dd className="text-ink">{customer.address}</dd>
              </div>
            )}
            {customer.notes && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-ink-muted">Internal Notes</dt>
                <dd className="text-ink">{customer.notes}</dd>
              </div>
            )}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <p className="font-heading text-sm font-semibold text-ink">Projects &amp; Progress</p>
          {projects.length === 0 ? (
            <EmptyState title="No projects linked yet" description="This customer has no project linked to their account." className="py-8" />
          ) : (
            <div className="flex flex-col gap-4">
              {projects.map((project) => (
                <CustomerProjectProgress key={project.id} project={project} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileSignature className="h-4 w-4 text-ink-muted" aria-hidden />
              <p className="font-heading text-sm font-semibold text-ink">Contracts &amp; Billing</p>
            </div>
            {accepted.length > 0 && (
              <p className="text-xs text-ink-muted">
                Accepted value {formatINR(acceptedValue)} · received {formatINR(acceptedReceived)} · outstanding {formatINR(outstanding)}
              </p>
            )}
          </div>
          {contractsStatus === "loading" ? (
            <LoadingSkeleton className="h-24 w-full" />
          ) : contracts.length === 0 ? (
            <EmptyState title="No contracts yet" description="Contracts created for this customer appear here." className="py-8" />
          ) : (
            <div className="flex flex-col divide-y divide-border rounded-card border border-border">
              {contracts.map((c) => {
                const value = getContractValue(c);
                const received = getTotalReceivedForContract(payments, c.id);
                return (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                    <div className="min-w-[180px]">
                      <Link
                        href={`${ADMIN_ROUTES.contracts}/${c.id}`}
                        className="text-sm font-medium text-ink underline-offset-2 hover:text-brand-red hover:underline"
                      >
                        {c.contractNumber} — {c.title}
                      </Link>
                      <p className="text-xs text-ink-muted">{projectName(c.projectId) ?? "No project assigned"}</p>
                      {/* Final Query #3/#12: the customer record reflects "contract generated" and what has been filed against it. */}
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Contract generated {formatDate(c.createdAt)}
                        {c.status === "accepted" && c.respondedAt ? ` · accepted ${formatDate(c.respondedAt)}` : ""}
                        {` · ${documents.filter((d) => d.contractId === c.id).length} document(s) filed`}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-right">
                      <div>
                        <p className="text-xs text-ink-muted">Value</p>
                        <p className="text-sm font-medium text-ink">{formatINR(value)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-ink-muted">Received</p>
                        <p className="text-sm font-medium text-ink">{c.status === "accepted" ? formatINR(received) : "—"}</p>
                      </div>
                      <Badge variant={CONTRACT_STATUS_CONFIG[c.status].tone}>{CONTRACT_STATUS_CONFIG[c.status].label}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-ink-muted" aria-hidden />
            <p className="font-heading text-sm font-semibold text-ink">Material Receipt Certificates</p>
          </div>
          {mrcStatus === "loading" ? (
            <LoadingSkeleton className="h-16 w-full" />
          ) : mrcs.length === 0 ? (
            <EmptyState title="No material certificates yet" className="py-8" />
          ) : (
            <div className="flex flex-col divide-y divide-border rounded-card border border-border">
              {mrcs.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div>
                    <Link
                      href={`${ADMIN_ROUTES.mrc}/${m.id}`}
                      className="text-sm font-medium text-ink underline-offset-2 hover:text-brand-red hover:underline"
                    >
                      {m.mrcNumber}
                    </Link>
                    <p className="text-xs text-ink-muted">
                      {projectName(m.projectId) ?? "No project"}
                      {m.issuedAt ? ` · issued ${formatDate(m.issuedAt)}` : ""}
                    </p>
                  </div>
                  <Badge variant={MRC_STATUS_CONFIG[m.status].tone}>{MRC_STATUS_CONFIG[m.status].label}</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-ink-muted" aria-hidden />
            <p className="font-heading text-sm font-semibold text-ink">Documents</p>
          </div>
          {documentsStatus === "loading" ? (
            <LoadingSkeleton className="h-16 w-full" />
          ) : documents.length === 0 ? (
            <EmptyState title="No documents filed yet" description="Documents filed against this customer's contracts appear here." className="py-8" />
          ) : (
            <div className="flex flex-col divide-y divide-border rounded-card border border-border">
              {documents.map((d) => (
                <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div>
                    <Link
                      href={`${ADMIN_ROUTES.documents}/${d.contractId}`}
                      className="text-sm font-medium text-ink underline-offset-2 hover:text-brand-red hover:underline"
                    >
                      {d.title}
                    </Link>
                    <p className="text-xs text-ink-muted">
                      {DOCUMENT_CATEGORY_CONFIG[d.category].label} · uploaded {formatDate(d.uploadedAt)}
                    </p>
                  </div>
                  <Badge variant={d.visibleToCustomer ? "success" : "neutral"}>{d.visibleToCustomer ? "Shared with customer" : "Internal"}</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-ink-muted" aria-hidden />
            <p className="font-heading text-sm font-semibold text-ink">Payments</p>
          </div>
          {paymentsStatus === "loading" ? (
            <LoadingSkeleton className="h-24 w-full" />
          ) : payments.length === 0 ? (
            <EmptyState title="No payments recorded yet" className="py-8" />
          ) : (
            <PaymentTable payments={payments} sortBy="paymentDate" sortDir="desc" onSortChange={() => {}} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <div className="flex items-center gap-2">
            <Images className="h-4 w-4 text-ink-muted" aria-hidden />
            <p className="font-heading text-sm font-semibold text-ink">Progress Photographs</p>
          </div>
          {projects.length === 0 ? (
            <EmptyState title="No projects linked yet" className="py-8" />
          ) : (
            <div className="flex flex-col gap-6">
              {projects.map((project) => (
                <CustomerProjectPhotos key={project.id} project={project} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Per-project photo gallery — mirrors the customer portal's own filtering
 * (`visibleToCustomer: true`), so staff see exactly what this customer sees.
 */
function CustomerProjectPhotos({ project }: { project: Project }) {
  const { status, result } = useSiteUpdates({ projectId: project.id, visibleToCustomer: true, pageSize: 50 });
  const updates = result?.items ?? [];
  const allMedia = updates.flatMap((u) => u.media);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium text-ink">{project.name}</p>
      {status === "loading" ? (
        <LoadingSkeleton className="h-24 w-full" />
      ) : allMedia.length === 0 ? (
        <EmptyState title="No photos posted yet" description="Site updates posted for this project will appear here." className="py-6" />
      ) : (
        <SiteUpdateMediaGrid media={allMedia} />
      )}
    </div>
  );
}

/**
 * The Lead this customer was converted from (`Customer.leadId`) — enquiry
 * source, when it arrived and where that lead stands today, linking back to
 * the Leads module so the lead → customer hand-off is traceable from both ends.
 */
function OriginatingLead({ leadId }: { leadId: string }) {
  const { status, lead } = useLead(leadId);
  if (status === "loading") return <LoadingSkeleton className="h-10 w-full" />;
  if (!lead) return null;
  const SourceIcon = LEAD_SOURCE_CONFIG[lead.source].icon;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface-muted/50 px-3 py-2 text-sm">
      <UserPlus className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-ink-muted">Originating Lead</p>
        <Link href={`${ADMIN_ROUTES.leads}?leadId=${lead.id}`} className="font-medium text-ink underline-offset-2 hover:text-brand-red hover:underline">
          {lead.name}
        </Link>
        <p className="flex items-center gap-1 text-xs text-ink-muted">
          <SourceIcon className="h-3 w-3" aria-hidden />
          {LEAD_SOURCE_CONFIG[lead.source].label} · {lead.city} · received {formatDate(lead.receivedDate)}
        </p>
      </div>
      <Badge variant={LEAD_STATUS_CONFIG[lead.status].tone}>{LEAD_STATUS_CONFIG[lead.status].label}</Badge>
    </div>
  );
}
