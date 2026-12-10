"use client";

import { Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ErrorState } from "@/components/domain/error-state";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { ContractForm } from "@/components/contracts/contract-form";
import { useLead } from "@/hooks/use-leads";
import { useCustomers } from "@/hooks/use-customers";
import { searchIndianCities } from "@/data/reference/indian-cities";
import { ADMIN_ROUTES } from "@/lib/constants/routes";

export default function NewContractPage() {
  return (
    <PermissionGuard
      permission="contracts:write"
      fallback={
        <div className="p-6 md:p-8">
          <ErrorState variant="forbidden" title="You don't have access to create contracts" />
        </div>
      }
    >
      <Suspense fallback={<LoadingSkeleton className="m-8 h-64" />}>
        <NewContractContent />
      </Suspense>
    </PermissionGuard>
  );
}

function NewContractContent() {
  const router = useRouter();
  const params = useSearchParams();
  const leadId = params.get("leadId");
  const customerIdParam = params.get("customerId");
  const { lead, status: leadStatus } = useLead(leadId);
  const { customers, status: customersStatus } = useCustomers();

  // Final Query #2: drafting a contract from a converted lead — resolve the
  // lead's Customer via `Customer.leadId`, and prefill city/state/title from
  // the lead itself.
  const prefill = useMemo(() => {
    if (!leadId && !customerIdParam) return undefined;
    const customer = customers.find((c) => (customerIdParam ? c.id === customerIdParam : c.leadId === leadId));
    const city = lead?.city ?? "";
    const state = city ? searchIndianCities(city, 1).find((c) => c.city.toLowerCase() === city.toLowerCase())?.state ?? "" : "";
    return {
      customerId: customer?.id ?? customerIdParam ?? undefined,
      leadId: leadId ?? customer?.leadId ?? undefined,
      title: lead?.subject ?? undefined,
      city: city || undefined,
      state: state || undefined,
    };
  }, [leadId, customerIdParam, customers, lead]);

  const settled = (st: string) => st === "success" || st === "error";
  const waiting = (!!leadId && !settled(leadStatus)) || !settled(customersStatus);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-6 md:p-8">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-ink">New Contract</h1>
        <p className="text-sm text-ink-muted">
          {lead
            ? `Drafting a contract for converted lead "${lead.name}" — details are pre-filled from the lead. `
            : ""}
          Starts as a draft — nothing is sent to the customer until you choose to.
        </p>
      </div>
      {waiting ? (
        <LoadingSkeleton className="h-64 w-full" />
      ) : (
        <ContractForm
          mode="create"
          prefill={prefill}
          onCancel={() => router.push(ADMIN_ROUTES.contracts)}
          onSuccess={(contract) => router.push(`${ADMIN_ROUTES.contracts}/${contract.id}`)}
        />
      )}
    </div>
  );
}
