import { persisted } from "@/lib/api/adapters/persisted-state";
import type { CreateInvoiceInput, Invoice, PendingInvoiceSummary, UpdateInvoiceInput } from "@/types/domain/invoice";
import { mockInvoices } from "@/data/mock/invoices";
import { purchaseOrdersAdapter } from "@/lib/api/adapters/purchase-orders-adapter";
import { grnAdapter } from "@/lib/api/adapters/grn-adapter";

/**
 * Adapter boundary for vendor Invoices (Part 16). Components/hooks depend
 * on this interface, never on the concrete implementation below —
 * swapping to a real backend means adding `invoices-adapter.rest.ts`
 * implementing the same interface and changing the single export at the
 * bottom of this file.
 *
 * **Cross-adapter dependency, by design** — same pattern as
 * `GRNAdapter.create` (Part 11): `create` below calls
 * `purchaseOrdersAdapter.get` (never its mock array directly) to confirm
 * the source PO is `issued` and to snapshot `vendorId`/`projectId`.
 *
 * Backend contract — see docs/API_CONTRACTS.md (Part 16) for full detail:
 *   GET    /api/invoices          — list, filtered by project/vendor/purchaseOrder
 *   GET    /api/invoices/:id      — detail
 *   POST   /api/invoices          — create against an issued PO (finance:write)
 *   PATCH  /api/invoices/:id      — edit (finance:write, purchaseOrderId immutable)
 *   GET    /api/invoices/pending  — `listPendingInvoices` below (finance:read)
 *
 * **Second cross-adapter dependency** — `listPendingInvoices` below also
 * calls `grnAdapter` (never its mock arrays directly) to join GRN receipts
 * onto issued POs that have no Invoice yet. Direct stakeholder feedback:
 * "the GRN I recorded, its receipt was not showing in this tab, whatever
 * amount we will have to pay must be showing in this payment module" — GRN
 * (goods received) and Invoice (what's billed) were always two independent
 * children of the same PO with no visible link between them; this read-only
 * join surfaces that link without changing either entity's own data model.
 */
export interface InvoiceActor {
  id: string;
  name: string;
}

export interface InvoiceListParams {
  search?: string;
  projectId?: string;
  vendorId?: string;
  purchaseOrderId?: string;
  sortBy?: "invoiceDate" | "invoiceAmount" | "createdAt" | "invoiceNumber";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface InvoiceListResult {
  items: Invoice[];
  total: number;
  page: number;
  pageSize: number;
}

export interface InvoiceAdapter {
  list(params?: InvoiceListParams): Promise<InvoiceListResult>;
  get(id: string): Promise<Invoice | null>;
  /** Issued POs with a GRN recorded but no Invoice yet — see this file's header comment. */
  listPendingInvoices(params?: { projectId?: string }): Promise<PendingInvoiceSummary[]>;
  create(input: CreateInvoiceInput, actor: InvoiceActor): Promise<Invoice>;
  update(id: string, patch: UpdateInvoiceInput, actor: InvoiceActor): Promise<Invoice>;
}

class MockInvoiceAdapter implements InvoiceAdapter {
  private _invoices = persisted<Invoice>("invoices.invoices", mockInvoices);
  private get invoices(): Invoice[] {
    return this._invoices.get();
  }
  private set invoices(v: Invoice[]) {
    this._invoices.set(v);
  }

  /**
   * Rows saved before invoices carried a tax rate (demo data kept in the
   * browser's localStorage) have no `taxPercent` — fill it from their
   * Purchase Order so the "Total (incl. tax)" is never silently pre-tax.
   */
  private async withTaxRate(rows: Invoice[]): Promise<Invoice[]> {
    const poRate = new Map<string, number>();
    const out: Invoice[] = [];
    for (const row of rows) {
      if (row.taxPercent !== undefined) {
        out.push(row);
        continue;
      }
      if (!poRate.has(row.purchaseOrderId)) {
        const po = await purchaseOrdersAdapter.get(row.purchaseOrderId);
        poRate.set(row.purchaseOrderId, po?.taxPercent ?? 0);
      }
      out.push({ ...row, taxPercent: poRate.get(row.purchaseOrderId) });
    }
    return out;
  }

  async list(params: InvoiceListParams = {}): Promise<InvoiceListResult> {
    await delay(300);
    let items = await this.withTaxRate([...this.invoices]);

    if (params.projectId) items = items.filter((i) => i.projectId === params.projectId);
    if (params.vendorId) items = items.filter((i) => i.vendorId === params.vendorId);
    if (params.purchaseOrderId) items = items.filter((i) => i.purchaseOrderId === params.purchaseOrderId);
    if (params.search) {
      const q = params.search.trim().toLowerCase();
      items = items.filter((i) => i.invoiceNumber.toLowerCase().includes(q));
    }

    const sortBy = params.sortBy ?? "invoiceDate";
    const sortDir = params.sortDir ?? "desc";
    items.sort((a, b) => {
      const av = a[sortBy] ?? "";
      const bv = b[sortBy] ?? "";
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return sortDir === "asc" ? cmp : -cmp;
    });

    const total = items.length;
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 10;
    const start = (page - 1) * pageSize;
    return { items: items.slice(start, start + pageSize), total, page, pageSize };
  }

  async get(id: string): Promise<Invoice | null> {
    await delay(200);
    const found = this.invoices.find((i) => i.id === id);
    return found ? (await this.withTaxRate([found]))[0] ?? null : null;
  }

  async listPendingInvoices(params: { projectId?: string } = {}): Promise<PendingInvoiceSummary[]> {
    await delay(300);
    const [{ items: issuedPOs }, { items: grns }, allLineItems] = await Promise.all([
      purchaseOrdersAdapter.list({ status: "issued", projectId: params.projectId, pageSize: 1000 }),
      grnAdapter.list({ projectId: params.projectId, pageSize: 1000 }),
      grnAdapter.listAllLineItems(),
    ]);

    const invoicedPOIds = new Set(this.invoices.map((i) => i.purchaseOrderId));

    const summaries: PendingInvoiceSummary[] = [];
    for (const po of issuedPOs) {
      if (invoicedPOIds.has(po.id)) continue; // already has at least one Invoice — not "pending" anymore
      const poGRNs = grns.filter((g) => g.purchaseOrderId === po.id);
      if (poGRNs.length === 0) continue; // nothing received yet — nothing to invoice

      const grnIds = new Set(poGRNs.map((g) => g.id));
      const receivedValue = allLineItems.filter((li) => grnIds.has(li.grnId)).reduce((sum, li) => sum + li.receivedQuantity * li.rate, 0);
      const lastReceivedAt = poGRNs.reduce((latest, g) => (g.receivedAt > latest ? g.receivedAt : latest), "");

      summaries.push({
        purchaseOrderId: po.id,
        poNumber: po.poNumber,
        vendorId: po.vendorId,
        projectId: po.projectId,
        lastReceivedAt,
        grnCount: poGRNs.length,
        receivedValue,
      });
    }

    summaries.sort((a, b) => (a.lastReceivedAt < b.lastReceivedAt ? 1 : a.lastReceivedAt > b.lastReceivedAt ? -1 : 0));
    return summaries;
  }

  async create(input: CreateInvoiceInput, _actor: InvoiceActor): Promise<Invoice> {
    await delay(450);
    const purchaseOrder = await purchaseOrdersAdapter.get(input.purchaseOrderId);
    if (!purchaseOrder) throw new Error("Purchase Order not found.");
    if (purchaseOrder.status !== "issued") {
      throw new Error("An invoice can only be recorded against an issued Purchase Order.");
    }

    const now = new Date().toISOString();
    const invoice: Invoice = {
      id: `inv_${Math.random().toString(36).slice(2, 10)}`,
      purchaseOrderId: input.purchaseOrderId,
      vendorId: purchaseOrder.vendorId,
      projectId: purchaseOrder.projectId,
      invoiceNumber: input.invoiceNumber,
      invoiceDate: input.invoiceDate,
      invoiceAmount: input.invoiceAmount,
      taxPercent: input.taxPercent ?? purchaseOrder.taxPercent,
      invoiceCopyFileName: input.invoiceCopyFileName,
      invoiceCopyFileSizeBytes: input.invoiceCopyFileSizeBytes,
      notes: input.notes,
      createdAt: now,
      updatedAt: now,
    };
    this.invoices = [invoice, ...this.invoices];
    return invoice;
  }

  async update(id: string, patch: UpdateInvoiceInput, _actor: InvoiceActor): Promise<Invoice> {
    await delay(350);
    const invoice = this.mustFind(id);
    const updated: Invoice = { ...invoice, ...patch, updatedAt: new Date().toISOString() };
    this.invoices = this.invoices.map((i) => (i.id === id ? updated : i));
    return updated;
  }

  private mustFind(id: string): Invoice {
    const invoice = this.invoices.find((i) => i.id === id);
    if (!invoice) throw new Error("Invoice not found.");
    return invoice;
  }
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const invoiceAdapter: InvoiceAdapter = new MockInvoiceAdapter();
