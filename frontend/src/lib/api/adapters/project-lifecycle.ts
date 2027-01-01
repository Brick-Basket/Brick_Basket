import { projectsAdapter, type ProjectActor } from "@/lib/api/adapters/projects-adapter";
import { contractsAdapter } from "@/lib/api/adapters/contracts-adapter";
import { paymentAdapter } from "@/lib/api/adapters/payments-adapter";
import { invoiceAdapter } from "@/lib/api/adapters/invoices-adapter";
import { requisitionsAdapter } from "@/lib/api/adapters/requisitions-adapter";
import { rfqAdapter } from "@/lib/api/adapters/rfq-adapter";
import { purchaseOrdersAdapter } from "@/lib/api/adapters/purchase-orders-adapter";
import { grnAdapter } from "@/lib/api/adapters/grn-adapter";
import { stockAdapter } from "@/lib/api/adapters/stock-adapter";
import { wastageAdapter } from "@/lib/api/adapters/wastage-adapter";
import { storeRequisitionsAdapter } from "@/lib/api/adapters/store-requisitions-adapter";
import { mrcAdapter } from "@/lib/api/adapters/mrc-adapter";
import { scheduleAdapter } from "@/lib/api/adapters/schedule-adapter";
import { dprAdapter } from "@/lib/api/adapters/dpr-adapter";
import { costAdapter } from "@/lib/api/adapters/cost-adapter";
import { aceAdapter } from "@/lib/api/adapters/ace-adapter";
import { taxRecordsAdapter } from "@/lib/api/adapters/tax-records-adapter";
import { fixedAssetsAdapter } from "@/lib/api/adapters/fixed-assets-adapter";
import { gstrAdapter } from "@/lib/api/adapters/gstr-adapter";
import { bankTransactionAdapter } from "@/lib/api/adapters/bank-adapter";
import { documentsAdapter } from "@/lib/api/adapters/documents-adapter";
import { siteUpdatesAdapter } from "@/lib/api/adapters/site-updates-adapter";

/**
 * "Is anything still using this project?" — the rule behind two things on
 * the Project detail page (docs/OPEN_QUESTIONS.md #108):
 *   1. the Customer field in Edit Project is locked once any record is linked
 *      (contracts and payments carry their own customer, so changing the
 *      project's customer afterwards would leave them disagreeing), and
 *   2. permanent Delete is allowed only when nothing is linked; otherwise the
 *      person is told to Archive instead.
 *
 * Lives in its own module, not inside `projects-adapter.ts`, because it
 * imports ~20 other adapters and several of those import `projectsAdapter`
 * (e.g. Schedule's progress sync) — putting it in the projects adapter
 * would create an import cycle. A real backend does this as one query and
 * answers `409 Conflict` from `DELETE /api/projects/:id` itself.
 */
export interface ProjectLinkCount {
  key: string;
  label: string;
  count: number;
}

export interface ProjectLinkSummary {
  items: ProjectLinkCount[];
  /** Sum of every count — 0 means the project is unused and can be deleted. */
  total: number;
}

type Counter = (projectId: string) => Promise<number>;

const one = { page: 1, pageSize: 1 } as const;

const COUNTERS: { key: string; label: string; count: Counter }[] = [
  { key: "contracts", label: "Contracts", count: async (projectId) => (await contractsAdapter.list({ projectId, ...one })).total },
  { key: "payments", label: "Payments & receipts", count: async (projectId) => (await paymentAdapter.list({ projectId, ...one })).total },
  { key: "invoices", label: "Invoices", count: async (projectId) => (await invoiceAdapter.list({ projectId, ...one })).total },
  { key: "requisitions", label: "Supply / service requirements", count: async (projectId) => (await requisitionsAdapter.list({ projectId, ...one })).total },
  { key: "rfqs", label: "Quote comparisons", count: async (projectId) => (await rfqAdapter.list({ projectId, ...one })).total },
  { key: "purchaseOrders", label: "Purchase orders", count: async (projectId) => (await purchaseOrdersAdapter.list({ projectId, ...one })).total },
  { key: "grns", label: "GRNs", count: async (projectId) => (await grnAdapter.list({ projectId, ...one })).total },
  { key: "stock", label: "Stock entries", count: async (projectId) => (await stockAdapter.list({ projectId, ...one })).total },
  { key: "wastage", label: "Wastage entries", count: async (projectId) => (await wastageAdapter.list({ projectId, ...one })).total },
  { key: "storeRequisitions", label: "Material requisitions", count: async (projectId) => (await storeRequisitionsAdapter.list({ projectId, ...one })).total },
  { key: "mrcs", label: "Material receipts", count: async (projectId) => (await mrcAdapter.list({ projectId, ...one })).total },
  { key: "schedule", label: "Schedule activities", count: async (projectId) => (await scheduleAdapter.list({ projectId, ...one })).total },
  { key: "dprs", label: "Daily progress reports", count: async (projectId) => (await dprAdapter.list({ projectId, ...one })).total },
  { key: "costs", label: "Cost entries", count: async (projectId) => (await costAdapter.list({ projectId, ...one })).total },
  { key: "ace", label: "Cost estimate items", count: async (projectId) => (await aceAdapter.list({ projectId, ...one })).total },
  { key: "taxRecords", label: "Tax records", count: async (projectId) => (await taxRecordsAdapter.list({ projectId, ...one })).total },
  { key: "fixedAssets", label: "Fixed assets", count: async (projectId) => (await fixedAssetsAdapter.list({ projectId, ...one })).total },
  { key: "gstr", label: "GSTR records", count: async (projectId) => (await gstrAdapter.list({ projectId, ...one })).total },
  { key: "bank", label: "Bank & cash entries", count: async (projectId) => (await bankTransactionAdapter.list({ projectId, ...one })).total },
  { key: "documents", label: "Documents", count: async (projectId) => (await documentsAdapter.list({ projectId, ...one })).total },
  { key: "siteUpdates", label: "Site updates", count: async (projectId) => (await siteUpdatesAdapter.list({ projectId, ...one })).total },
];

export async function getProjectLinks(projectId: string): Promise<ProjectLinkSummary> {
  const counts = await Promise.all(COUNTERS.map(async (c) => ({ key: c.key, label: c.label, count: await c.count(projectId) })));
  const items = counts.filter((c) => c.count > 0);
  return { items, total: items.reduce((sum, c) => sum + c.count, 0) };
}

/** Human sentence for the blocked-delete message, e.g. "2 contracts, 5 payments & receipts". */
export function describeProjectLinks(summary: ProjectLinkSummary): string {
  return summary.items.map((i) => `${i.count} ${i.label.toLowerCase()}`).join(", ");
}

/**
 * Permanent delete, guarded. Throws (so the hook shows the message) when
 * anything is linked — the mock stand-in for the backend's 409.
 */
export async function deleteProjectIfUnlinked(projectId: string, actor: ProjectActor): Promise<void> {
  const links = await getProjectLinks(projectId);
  if (links.total > 0) {
    throw new Error(`This project can't be deleted because it is still used by ${describeProjectLinks(links)}. Archive it instead.`);
  }
  await projectsAdapter.remove(projectId, actor);
}
