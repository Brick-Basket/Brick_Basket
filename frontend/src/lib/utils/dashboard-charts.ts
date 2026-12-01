import { getContractValue } from "@/components/payments/payment-math";
import { getAceNature } from "@/components/ace/ace-nature";
import type { ACEItem } from "@/types/domain/ace-item";
import type { Contract } from "@/types/domain/contract";
import type { GRN, GRNLineItem } from "@/types/domain/grn";
import type { Invoice } from "@/types/domain/invoice";
import type { Vendor } from "@/types/domain/vendor";

/**
 * Dashboard pie-chart figures, calculated by the owner's rules (owner reply
 * to Open Question #95). Pure functions over data the modules already hold —
 * nothing new is stored.
 *
 * 1. **Project value** = total of *accepted* contracts (the value that is
 *    finalised). Drafts, sent-for-acceptance and declined contracts are not
 *    counted, and neither is the project's own status.
 * 2. **Completed value** = bills actually raised in the system: supply value
 *    received on GRNs + service vendor invoices booked.
 * 3. **Balance value** = project value − completed value.
 * 4. **Purchase planned** = ACE rate × quantity (every ACE line).
 * 5. **Purchase done** = every vendor invoice, supply or service.
 * 6. **Supply** planned = ACE lines marked Supply; completed = GRN value
 *    (received quantity × rate).
 * 7. **Service** planned = ACE lines marked Service; completed = service
 *    vendor invoices booked.
 * 8. Scoped either to one project or to all projects (`projectId` omitted).
 *
 * A vendor is a *service* vendor when its Nature is `service`; `supply` and
 * `service_and_supply` vendors count as supply (a mixed vendor's invoice has
 * no line-level split to go on — see docs/OPEN_QUESTIONS.md).
 */
export interface PlannedDone {
  planned: number;
  done: number;
}

export interface DashboardCharts {
  /** `total` = accepted-contract value; `completed` = GRN supply + service invoices; `balance` = total − completed (negative = billed beyond contract value). */
  project: { total: number; completed: number; balance: number; count: number };
  purchase: PlannedDone;
  supply: PlannedDone;
  service: PlannedDone;
}

export interface DashboardRawData {
  contracts: Contract[];
  ace: ACEItem[];
  grns: GRN[];
  grnLines: GRNLineItem[];
  invoices: Invoice[];
  vendors: Pick<Vendor, "id" | "nature">[];
}

export const EMPTY_DASHBOARD_CHARTS: DashboardCharts = {
  project: { total: 0, completed: 0, balance: 0, count: 0 },
  purchase: { planned: 0, done: 0 },
  supply: { planned: 0, done: 0 },
  service: { planned: 0, done: 0 },
};

export function computeDashboardCharts(raw: DashboardRawData, projectId?: string): DashboardCharts {
  const inScope = <T extends { projectId?: string }>(rows: T[]) => (projectId ? rows.filter((r) => r.projectId === projectId) : rows);
  const isService = new Set(raw.vendors.filter((v) => v.nature === "service").map((v) => v.id));

  const accepted = inScope(raw.contracts).filter((c) => c.status === "accepted");
  const total = accepted.reduce((s, c) => s + getContractValue(c), 0);
  const count = new Set(accepted.map((c) => c.projectId).filter(Boolean)).size;

  const ace = inScope(raw.ace);
  const sumAce = (rows: ACEItem[]) => rows.reduce((s, a) => s + a.rate * a.quantity, 0);
  const supplyPlanned = sumAce(ace.filter((a) => getAceNature(a) === "supply"));
  const servicePlanned = sumAce(ace.filter((a) => getAceNature(a) === "service"));

  const grnById = new Map(inScope(raw.grns).map((g) => [g.id, g]));
  let supplyDone = 0;
  for (const l of raw.grnLines) {
    const grn = grnById.get(l.grnId);
    if (!grn || isService.has(grn.vendorId)) continue;
    supplyDone += l.receivedQuantity * l.rate;
  }

  const invoices = inScope(raw.invoices);
  const purchaseDone = invoices.reduce((s, i) => s + i.invoiceAmount, 0);
  const serviceDone = invoices.filter((i) => isService.has(i.vendorId)).reduce((s, i) => s + i.invoiceAmount, 0);

  const completed = supplyDone + serviceDone;
  return {
    project: { total, completed, balance: total - completed, count },
    purchase: { planned: supplyPlanned + servicePlanned, done: purchaseDone },
    supply: { planned: supplyPlanned, done: supplyDone },
    service: { planned: servicePlanned, done: serviceDone },
  };
}
