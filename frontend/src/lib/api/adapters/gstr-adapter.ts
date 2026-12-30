import { persisted } from "@/lib/api/adapters/persisted-state";
import type { CreateGSTRRecordInput, GSTRRecord, GSTRRecordType, UpdateGSTRRecordInput } from "@/types/domain/gstr-record";
import { mockGSTRRecords } from "@/data/mock/gstr-records";
import { grnAdapter } from "@/lib/api/adapters/grn-adapter";
import { contractsAdapter } from "@/lib/api/adapters/contracts-adapter";
import { purchaseOrdersAdapter } from "@/lib/api/adapters/purchase-orders-adapter";
import { vendorsAdapter } from "@/lib/api/adapters/vendors-adapter";
import { paymentAdapter } from "@/lib/api/adapters/payments-adapter";
import { invoiceAdapter } from "@/lib/api/adapters/invoices-adapter";

/**
 * GST rate assumed when deriving a SALES row from a customer receipt
 * (OPEN_QUESTIONS #96). Receipts carry no tax split, so the receipt amount is
 * treated as GST-inclusive at this single rate: taxable = amount / (1 + rate).
 * 18% is the standard works-contract rate — a frontend assumption, not an owner
 * figure; finance corrects any row by editing it.
 */
export const SALES_GST_PERCENT = 18;

/**
 * Adapter boundary for GSTR Financial Reporting (Part 17). Components/
 * hooks depend on this interface, never on the concrete implementation
 * below — swapping to a real backend means adding `gstr-adapter.rest.ts`
 * implementing the same interface and changing the single export at the
 * bottom of this file.
 *
 * **Cross-adapter dependency, by design** — same pattern as
 * `InvoiceAdapter.create`/`PaymentAdapter.create` (Part 16): `create`
 * below calls `grnAdapter.get` (for `type: "purchase"`) or
 * `contractsAdapter.get` (for `type: "sales"`, when a `contractId` is
 * given), never their mock arrays directly.
 *
 * Backend contract — see docs/API_CONTRACTS.md (Part 17) for full detail:
 *   GET    /api/gstr-records          — list, filtered by type/project/period
 *   GET    /api/gstr-records/:id      — detail
 *   POST   /api/gstr-records          — create (finance:write)
 *   PATCH  /api/gstr-records/:id      — edit (finance:write)
 */
export interface GSTRActor {
  id: string;
  name: string;
}

export interface GSTRListParams {
  search?: string;
  type?: GSTRRecordType;
  projectId?: string;
  period?: string;
  sortBy?: "period" | "taxableValue" | "createdAt";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface GSTRListResult {
  items: GSTRRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export interface GSTRAdapter {
  list(params?: GSTRListParams): Promise<GSTRListResult>;
  get(id: string): Promise<GSTRRecord | null>;
  create(input: CreateGSTRRecordInput, actor: GSTRActor): Promise<GSTRRecord>;
  update(id: string, patch: UpdateGSTRRecordInput, actor: GSTRActor): Promise<GSTRRecord>;
}

class MockGSTRAdapter implements GSTRAdapter {
  private _items = persisted<GSTRRecord>("gstr.items", mockGSTRRecords);
  private get items(): GSTRRecord[] {
    return this._items.get();
  }
  private set items(v: GSTRRecord[]) {
    this._items.set(v);
  }

  /**
   * Final Query #8 ("GSTR entry data is also not getting reflected from series
   * data entered during GRN"): every GRN now produces a purchase GSTR row
   * automatically — period from the receipt date, taxable value = Σ(received
   * qty × PO rate) over the GRN's lines, tax = taxable × the PO's tax %, GSTIN
   * from the vendor master, invoice reference = the GRN number. A manual
   * purchase record for the same GRN (finance correcting the figures) takes
   * precedence over the generated one.
   */
  private async deriveFromGRNs(): Promise<GSTRRecord[]> {
    const covered = new Set(this.items.filter((i) => i.type === "purchase" && i.grnId).map((i) => i.grnId as string));
    const grns = (await grnAdapter.list({ page: 1, pageSize: 100000 })).items.filter((g) => !covered.has(g.id));
    const out: GSTRRecord[] = [];
    for (const grn of grns) {
      const [lines, po, vendor] = await Promise.all([
        grnAdapter.listLineItems(grn.id),
        purchaseOrdersAdapter.get(grn.purchaseOrderId),
        vendorsAdapter.get(grn.vendorId),
      ]);
      const taxable = Math.round(lines.reduce((sum, l) => sum + l.receivedQuantity * l.rate, 0) * 100) / 100;
      if (taxable <= 0) continue;
      const taxPercent = po?.taxPercent ?? 18;
      out.push({
        id: `gstr_auto_${grn.id}`,
        type: "purchase",
        period: grn.receivedAt.slice(0, 7),
        projectId: grn.projectId,
        grnId: grn.id,
        vendorId: grn.vendorId,
        gstin: vendor?.gstin,
        taxableValue: taxable,
        taxAmount: Math.round(taxable * taxPercent) / 100,
        invoiceReference: grn.grnNumber,
        notes: `Auto-generated from ${grn.grnNumber} (GST ${taxPercent}% per PO).`,
        source: "grn",
        createdAt: grn.createdAt,
        updatedAt: grn.updatedAt,
      });
    }
    return out;
  }

  /**
   * Owner §8F: the Purchase tab covers purchases "including service & supply".
   * Supply comes from GRNs above; SERVICES have no GRN (nothing is physically
   * received), so a vendor invoice is their purchase document. Every invoice
   * from a Service (or Service & Supply) vendor whose Purchase Order has **no
   * GRN at all** produces a purchase row: taxable value = invoice amount (the
   * same ex-tax convention the GRN rows use), tax = taxable × the PO's tax %,
   * GSTIN from the vendor master, reference = the invoice number. A PO that
   * does have a GRN is already covered by its GRN row, so it is skipped — no
   * double counting. A manual purchase row with the same invoice number
   * replaces the generated one. Supply-vendor invoices with no GRN (goods not
   * yet received) are deliberately NOT included. OPEN_QUESTIONS #102.
   */
  private async deriveFromServiceInvoices(): Promise<GSTRRecord[]> {
    const covered = new Set(
      this.items.filter((i) => i.type === "purchase" && !i.grnId && i.invoiceReference).map((i) => i.invoiceReference as string),
    );
    const [invoices, grns] = await Promise.all([
      invoiceAdapter.list({ page: 1, pageSize: 100000 }),
      grnAdapter.list({ page: 1, pageSize: 100000 }),
    ]);
    const posWithGrn = new Set(grns.items.map((g) => g.purchaseOrderId));
    const out: GSTRRecord[] = [];
    for (const invoice of invoices.items) {
      if (covered.has(invoice.invoiceNumber) || posWithGrn.has(invoice.purchaseOrderId)) continue;
      const [vendor, po] = await Promise.all([vendorsAdapter.get(invoice.vendorId), purchaseOrdersAdapter.get(invoice.purchaseOrderId)]);
      if (!vendor || (vendor.nature !== "service" && vendor.nature !== "service_and_supply")) continue;
      if (invoice.invoiceAmount <= 0) continue;
      const taxPercent = invoice.taxPercent ?? po?.taxPercent ?? 18;
      out.push({
        id: `gstr_auto_inv_${invoice.id}`,
        type: "purchase",
        period: invoice.invoiceDate.slice(0, 7),
        projectId: invoice.projectId,
        vendorId: invoice.vendorId,
        gstin: vendor.gstin,
        taxableValue: invoice.invoiceAmount,
        taxAmount: Math.round(invoice.invoiceAmount * taxPercent) / 100,
        invoiceReference: invoice.invoiceNumber,
        notes: `Auto-generated from service invoice ${invoice.invoiceNumber} (GST ${taxPercent}% per invoice/PO; no GRN for services).`,
        source: "invoice",
        createdAt: invoice.createdAt,
        updatedAt: invoice.updatedAt,
      });
    }
    return out;
  }

  /**
   * Final-Query follow-up (OPEN_QUESTIONS #96): every customer RECEIPT against
   * an accepted contract produces a sales GSTR row automatically (period =
   * receipt month, GST-inclusive split at `SALES_GST_PERCENT`, GSTIN left blank
   * — the customer master has none). A manual sales record for the same
   * contract + period takes precedence over the generated one.
   */
  private async deriveFromReceipts(): Promise<GSTRRecord[]> {
    const covered = new Set(
      this.items.filter((i) => i.type === "sales" && i.contractId).map((i) => `${i.contractId}|${i.period}`),
    );
    const receipts = (await paymentAdapter.list({ direction: "receipt", page: 1, pageSize: 100000 })).items;
    const out: GSTRRecord[] = [];
    for (const r of receipts) {
      if (!r.contractId) continue;
      const period = r.paymentDate.slice(0, 7);
      if (covered.has(`${r.contractId}|${period}`)) continue;
      const taxable = Math.round((r.amount / (1 + SALES_GST_PERCENT / 100)) * 100) / 100;
      out.push({
        id: `gstr_auto_rcpt_${r.id}`,
        type: "sales",
        period,
        projectId: r.projectId,
        contractId: r.contractId,
        customerId: r.customerId,
        taxableValue: taxable,
        taxAmount: Math.round((r.amount - taxable) * 100) / 100,
        invoiceReference: r.referenceNumber,
        notes: `Auto-generated from customer receipt (GST ${SALES_GST_PERCENT}% assumed inclusive).`,
        source: "receipt",
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      });
    }
    return out;
  }

  private async deriveAll(): Promise<GSTRRecord[]> {
    const [a, b, c] = await Promise.all([this.deriveFromGRNs(), this.deriveFromReceipts(), this.deriveFromServiceInvoices()]);
    return [...a, ...c, ...b];
  }

  async list(params: GSTRListParams = {}): Promise<GSTRListResult> {
    await delay(300);
    let items = [...this.items, ...(await this.deriveAll())];

    if (params.type) items = items.filter((i) => i.type === params.type);
    if (params.projectId) items = items.filter((i) => i.projectId === params.projectId);
    if (params.period) items = items.filter((i) => i.period === params.period);
    if (params.search) {
      const q = params.search.trim().toLowerCase();
      items = items.filter(
        (i) =>
          (i.invoiceReference ?? "").toLowerCase().includes(q) ||
          (i.saleDescription ?? "").toLowerCase().includes(q) ||
          (i.gstin ?? "").toLowerCase().includes(q),
      );
    }

    const sortBy = params.sortBy ?? "period";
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

  async get(id: string): Promise<GSTRRecord | null> {
    await delay(200);
    const manual = this.items.find((i) => i.id === id);
    if (manual) return manual;
    return (await this.deriveAll()).find((i) => i.id === id) ?? null;
  }

  async create(input: CreateGSTRRecordInput, _actor: GSTRActor): Promise<GSTRRecord> {
    await delay(450);
    const now = new Date().toISOString();

    if (input.type === "purchase") {
      if (!input.grnId) throw new Error("Select the GRN this purchase was received against.");
      const grn = await grnAdapter.get(input.grnId);
      if (!grn) throw new Error("GRN not found.");
      const record: GSTRRecord = {
        id: `gstr_${Math.random().toString(36).slice(2, 10)}`,
        type: "purchase",
        period: input.period,
        projectId: grn.projectId,
        grnId: grn.id,
        vendorId: grn.vendorId,
        gstin: input.gstin,
        taxableValue: input.taxableValue,
        taxAmount: input.taxAmount,
        invoiceReference: input.invoiceReference,
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
      };
      this.items = [record, ...this.items];
      return record;
    }

    // type === "sales"
    let projectId = input.projectId;
    let customerId: string | undefined;
    if (input.contractId) {
      const contract = await contractsAdapter.get(input.contractId);
      if (!contract) throw new Error("Contract not found.");
      if (contract.status !== "accepted") throw new Error("A sales GSTR entry can only reference an accepted contract.");
      projectId = contract.projectId ?? projectId;
      customerId = contract.customerId;
    } else if (!input.saleDescription) {
      throw new Error("Either link an accepted contract or describe the sale (e.g. a materials sale).");
    }

    const record: GSTRRecord = {
      id: `gstr_${Math.random().toString(36).slice(2, 10)}`,
      type: "sales",
      period: input.period,
      projectId,
      contractId: input.contractId,
      saleDescription: input.contractId ? undefined : input.saleDescription,
      customerId,
      gstin: input.gstin,
      taxableValue: input.taxableValue,
      taxAmount: input.taxAmount,
      invoiceReference: input.invoiceReference,
      notes: input.notes,
      createdAt: now,
      updatedAt: now,
    };
    this.items = [record, ...this.items];
    return record;
  }

  async update(id: string, patch: UpdateGSTRRecordInput, _actor: GSTRActor): Promise<GSTRRecord> {
    await delay(350);
    // Editing an auto-generated (GRN-, receipt- or service-invoice-derived) row "adopts" it: it becomes a
    // normal manual record for that source, which then suppresses the generated one.
    if (id.startsWith("gstr_auto_") && !this.items.some((i) => i.id === id)) {
      const derived = (await this.deriveAll()).find((i) => i.id === id);
      if (!derived) throw new Error("GSTR record not found.");
      const adopted: GSTRRecord = {
        ...derived,
        ...patch,
        id: `gstr_${Math.random().toString(36).slice(2, 10)}`,
        source: "manual",
        updatedAt: new Date().toISOString(),
      };
      this.items = [adopted, ...this.items];
      return adopted;
    }
    const item = this.mustFind(id);
    const updated: GSTRRecord = { ...item, ...patch, updatedAt: new Date().toISOString() };
    this.items = this.items.map((i) => (i.id === id ? updated : i));
    return updated;
  }

  private mustFind(id: string): GSTRRecord {
    const item = this.items.find((i) => i.id === id);
    if (!item) throw new Error("GSTR record not found.");
    return item;
  }
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const gstrAdapter: GSTRAdapter = new MockGSTRAdapter();
