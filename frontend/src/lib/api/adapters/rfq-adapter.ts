import { persisted } from "@/lib/api/adapters/persisted-state";
import { getRfqRequisitionIds, isLineFinalized } from "@/lib/utils/rfq-lines";
import type { CreateRFQInput, RFQ, RFQLine, RFQStatus, RFQVendorQuote, UpdateRFQInput } from "@/types/domain/rfq";
import { mockRFQs } from "@/data/mock/rfqs";
import { mockRFQLines } from "@/data/mock/rfq-lines";
import { mockRFQVendorQuotes } from "@/data/mock/rfq-vendor-quotes";
import { requisitionsAdapter } from "@/lib/api/adapters/requisitions-adapter";
import { aceAdapter } from "@/lib/api/adapters/ace-adapter";

/**
 * Adapter boundary for RFQ Management. Components/hooks depend on this
 * interface, never on the concrete implementation below — swapping to a
 * real backend means adding `rfq-adapter.rest.ts` implementing the same
 * interface and changing the single export at the bottom of this file.
 *
 * **Cross-adapter dependency, by design:** `create` below calls
 * `requisitionsAdapter`/`aceAdapter`'s own public methods (never their
 * mock arrays directly — mock-data isolation stays intact) to pull an
 * approved requisition's lines and snapshot each line's ACE rate. A real
 * backend would do the equivalent join across the Requisition,
 * MaterialRequirement and ACEItem tables at RFQ-creation time; this
 * mirrors that at the frontend's adapter layer instead of reaching into
 * another module's mock data.
 *
 * Backend contract — see docs/API_CONTRACTS.md (Part 9) for full detail:
 *   GET    /api/rfqs                              — list, filtered by project/status
 *   GET    /api/rfqs/:id                          — detail
 *   GET    /api/rfqs/:id/lines                     — this RFQ's comparison rows
 *   GET    /api/rfqs/:id/vendor-quotes              — every quote across this RFQ's lines
 *   POST   /api/rfqs                               — create from an approved requisition (rfq:compare)
 *   PATCH  /api/rfqs/:id                            — edit tax rate (rfq:compare, only while draft)
 *   PUT    /api/rfqs/:id/lines/:lineId/quotes/:vendorId   — add/update a vendor's quote, optionally with an offer/quotation attachment (rfq:compare, multipart upload)
 *   DELETE /api/rfqs/:id/lines/:lineId/quotes/:vendorId   — remove a vendor's quote (rfq:compare)
 *   POST   /api/rfqs/:id/lines/:lineId/select-vendor      — select (or clear) this line's vendor (rfq:compare)
 *   POST   /api/rfqs/:id/finalize                   — lock the comparison in, readiness state (rfq:compare)
 */
export interface RFQActor {
  id: string;
  name: string;
}

export interface RFQListParams {
  search?: string;
  projectId?: string;
  status?: RFQStatus;
  /** Comparisons that draw at least one item from this requisition (OPEN_QUESTIONS #105). */
  requisitionId?: string;
  sortBy?: "createdAt" | "updatedAt" | "status" | "rfqNumber";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface RFQListResult {
  items: RFQ[];
  total: number;
  page: number;
  pageSize: number;
}

/** One requisition item that is already part of a quote comparison. */
export interface RFQItemClaim {
  materialRequirementId: string;
  requisitionId: string;
  rfqId: string;
  rfqNumber: string;
}

export interface RFQAdapter {
  list(params?: RFQListParams): Promise<RFQListResult>;
  get(id: string): Promise<RFQ | null>;
  listLines(rfqId: string): Promise<RFQLine[]>;
  listVendorQuotes(rfqId: string): Promise<RFQVendorQuote[]>;
  create(input: CreateRFQInput, actor: RFQActor): Promise<RFQ>;
  /**
   * OPEN_QUESTIONS #105 — which requisition items already sit in a quote
   * comparison (and which one). An item can be in only one comparison; the
   * New Quote Comparison form greys these out and the Requisition screen
   * shows them as covered.
   */
  listClaims(): Promise<RFQItemClaim[]>;
  update(id: string, patch: UpdateRFQInput, actor: RFQActor): Promise<RFQ>;
  /**
   * `file` — Document 2 correction: optional vendor offer/quotation
   * attachment for this quote. Omit or pass `null` for no attachment
   * (the max-3-per-line rule and every other validation are unchanged).
   *
   * `charges` — docs/OPEN_QUESTIONS.md #87(a): optional landed-cost
   * components, appended strictly after `file` so every pre-existing
   * caller (including `rfq-adapter.test.ts`'s 5-arg calls) is unaffected.
   */
  setVendorQuote(
    rfqId: string,
    lineId: string,
    vendorId: string,
    rate: number,
    actor: RFQActor,
    file?: File | null,
    charges?: { freight?: number; loadingCharges?: number; otherCharges?: number },
  ): Promise<RFQVendorQuote>;
  removeVendorQuote(rfqId: string, lineId: string, vendorId: string, actor: RFQActor): Promise<void>;
  selectVendor(rfqId: string, lineId: string, vendorId: string | null, actor: RFQActor): Promise<RFQLine>;
  /**
   * Locks lines in so they can become Purchase Orders. `lineIds` omitted =
   * every line still open (each must have a selected vendor). `lineIds`
   * given = only those lines — the rest stay open for quotes. The RFQ becomes
   * `partially_finalized` until the last open line is finalized, then
   * `finalized` (OPEN_QUESTIONS #104).
   */
  finalize(rfqId: string, actor: RFQActor, lineIds?: string[]): Promise<RFQ>;
  /**
   * Mock-only convenience: a synchronous, in-memory object URL for a
   * vendor's offer/quotation attached during this session (via the
   * browser File API), or `null` for every seeded demo record and after
   * a page reload — there are no real file bytes behind those. Never
   * part of the real backend contract, same convention as
   * `SiteUpdatesAdapter.getPreviewUrl`/`VendorsAdapter.getDocumentPreviewUrl`.
   */
  getQuotePreviewUrl(quoteId: string): string | null;
}

const MAX_VENDOR_QUOTES_PER_LINE = 3;

class MockRFQAdapter implements RFQAdapter {
  private _rfqs = persisted<RFQ>("rfq.rfqs", mockRFQs);
  private get rfqs(): RFQ[] {
    return this._rfqs.get();
  }
  private set rfqs(v: RFQ[]) {
    this._rfqs.set(v);
  }
  private _lines = persisted<RFQLine>("rfq.lines", mockRFQLines);
  private get lines(): RFQLine[] {
    return this._lines.get();
  }
  private set lines(v: RFQLine[]) {
    this._lines.set(v);
  }
  private _quotes = persisted<RFQVendorQuote>("rfq.quotes", mockRFQVendorQuotes);
  private get quotes(): RFQVendorQuote[] {
    return this._quotes.get();
  }
  private set quotes(v: RFQVendorQuote[]) {
    this._quotes.set(v);
  }
  private attachmentObjectUrls = new Map<string, string>();

  async list(params: RFQListParams = {}): Promise<RFQListResult> {
    await delay(300);
    let items = [...this.rfqs];

    if (params.projectId) items = items.filter((r) => r.projectId === params.projectId);
    if (params.status) items = items.filter((r) => r.status === params.status);
    if (params.requisitionId) items = items.filter((r) => getRfqRequisitionIds(r).includes(params.requisitionId as string));
    if (params.search) {
      const q = params.search.trim().toLowerCase();
      items = items.filter((r) => r.rfqNumber.toLowerCase().includes(q));
    }

    const sortBy = params.sortBy ?? "createdAt";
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

  async get(id: string): Promise<RFQ | null> {
    await delay(200);
    return this.rfqs.find((r) => r.id === id) ?? null;
  }

  async listLines(rfqId: string): Promise<RFQLine[]> {
    await delay(200);
    return this.lines.filter((l) => l.rfqId === rfqId);
  }

  async listVendorQuotes(rfqId: string): Promise<RFQVendorQuote[]> {
    await delay(200);
    const lineIds = new Set(this.lines.filter((l) => l.rfqId === rfqId).map((l) => l.id));
    return this.quotes.filter((q) => lineIds.has(q.rfqLineId));
  }

  async listClaims(): Promise<RFQItemClaim[]> {
    await delay(150);
    const rfqById = new Map(this.rfqs.map((r) => [r.id, r]));
    const claims: RFQItemClaim[] = [];
    for (const line of this.lines) {
      const rfq = rfqById.get(line.rfqId);
      if (!rfq) continue;
      claims.push({
        materialRequirementId: line.materialRequirementId,
        requisitionId: line.requisitionId ?? rfq.requisitionId,
        rfqId: rfq.id,
        rfqNumber: rfq.rfqNumber,
      });
    }
    return claims;
  }

  async create(input: CreateRFQInput, actor: RFQActor): Promise<RFQ> {
    await delay(500);
    const requisitionIds = Array.from(new Set(input.requisitionIds?.length ? input.requisitionIds : input.requisitionId ? [input.requisitionId] : []));
    if (requisitionIds.length === 0) throw new Error("Choose at least one requisition.");

    // OPEN_QUESTIONS #105 — items from several approved requisitions, one project.
    const requisitions = [];
    for (const id of requisitionIds) {
      const requisition = await requisitionsAdapter.get(id);
      if (!requisition) throw new Error("Requisition not found.");
      if (requisition.status !== "approved") {
        throw new Error("Only an approved requisition can be sent to Quote Comparison.");
      }
      requisitions.push(requisition);
    }
    const first = requisitions[0];
    if (!first) throw new Error("Choose at least one requisition.");
    const projectId = first.projectId;
    if (requisitions.some((r) => r.projectId !== projectId)) {
      throw new Error("A quote comparison can only combine requisitions of the same project.");
    }

    const claimedIds = new Set(this.lines.map((l) => l.materialRequirementId));
    const wanted = input.materialRequirementIds ? new Set(input.materialRequirementIds) : null;
    const picked: { requisitionId: string; line: Awaited<ReturnType<typeof requisitionsAdapter.listLines>>[number] }[] = [];
    for (const requisition of requisitions) {
      const materialLines = await requisitionsAdapter.listLines(requisition.id);
      for (const ml of materialLines) {
        if (wanted && !wanted.has(ml.id)) continue;
        if (claimedIds.has(ml.id)) {
          if (wanted) throw new Error("One of the chosen items is already in another quote comparison.");
          continue;
        }
        picked.push({ requisitionId: requisition.id, line: ml });
      }
    }
    if (wanted && picked.length !== wanted.size) {
      throw new Error("One of the chosen items does not belong to the selected requisitions.");
    }
    if (picked.length === 0) {
      throw new Error("Every item of this requisition is already in a quote comparison.");
    }

    // The comparison draws from exactly the requisitions that contributed an item.
    const usedRequisitionIds = requisitionIds.filter((id) => picked.some((p) => p.requisitionId === id));

    const now = new Date().toISOString();
    const rfq: RFQ = {
      id: `rfq_${Math.random().toString(36).slice(2, 10)}`,
      rfqNumber: `BB-RFQ-${new Date().getFullYear()}-${String(this.rfqs.length + 1).padStart(3, "0")}`,
      requisitionId: usedRequisitionIds[0] ?? first.id,
      requisitionIds: usedRequisitionIds,
      projectId,
      status: "draft",
      taxPercent: input.taxPercent ?? 18,
      preparedBy: actor.id,
      preparedByName: actor.name,
      finalizedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.rfqs = [rfq, ...this.rfqs];

    const newLines: RFQLine[] = await Promise.all(
      picked.map(async ({ requisitionId, line: ml }) => {
        let aceRate: number | null = null;
        if (ml.source === "predefined" && ml.aceItemId) {
          const aceItem = await aceAdapter.get(ml.aceItemId);
          aceRate = aceItem?.rate ?? null;
        }
        return {
          id: `rfql_${Math.random().toString(36).slice(2, 10)}`,
          rfqId: rfq.id,
          materialRequirementId: ml.id,
          requisitionId,
          description: ml.description,
          uom: ml.uom,
          quantity: ml.quantity,
          aceItemId: ml.aceItemId,
          aceRate,
          selectedVendorId: null,
        };
      }),
    );
    this.lines = [...this.lines, ...newLines];

    return rfq;
  }

  async update(id: string, patch: UpdateRFQInput, _actor: RFQActor): Promise<RFQ> {
    await delay(300);
    const rfq = this.mustFind(id);
    if (rfq.status !== "draft") {
      throw new Error("Only a draft quote comparison (still open) can be edited.");
    }
    const updated: RFQ = {
      ...rfq,
      ...(patch.taxPercent !== undefined ? { taxPercent: patch.taxPercent } : {}),
      updatedAt: new Date().toISOString(),
    };
    this.replace(updated);
    return updated;
  }

  /**
   * docs/OPEN_QUESTIONS.md #87(a): `charges` is a new optional trailing
   * parameter — `{ freight?, loadingCharges?, otherCharges? }` — appended
   * strictly after the existing `file` parameter, never inserted earlier
   * in the list. `rfq-adapter.test.ts` calls this with exactly the
   * original 5 positional args (no `file`, no `charges`) on several
   * cases; those calls are unaffected, since both new parameters default
   * to `undefined` and every field they set on the stored quote already
   * defaults to `undefined`/`0` via `??` at every read site
   * (`computeLandedCost`). This is a strictly additive change.
   */
  async setVendorQuote(
    rfqId: string,
    lineId: string,
    vendorId: string,
    rate: number,
    _actor: RFQActor,
    file?: File | null,
    charges?: { freight?: number; loadingCharges?: number; otherCharges?: number },
  ): Promise<RFQVendorQuote> {
    await delay(350);
    const rfq = this.mustFind(rfqId);
    const line = this.mustFindLine(rfqId, lineId);
    this.assertLineOpen(rfq, line, "Vendor quotes can only be entered while this item is still open.");
    const lineQuotes = this.quotes.filter((q) => q.rfqLineId === line.id);
    const existing = lineQuotes.find((q) => q.vendorId === vendorId);
    const distinctVendorCount = new Set(lineQuotes.map((q) => q.vendorId)).size;
    if (!existing && distinctVendorCount >= MAX_VENDOR_QUOTES_PER_LINE) {
      throw new Error(`A maximum of ${MAX_VENDOR_QUOTES_PER_LINE} vendor quotes per line is supported — remove one before adding another.`);
    }

    const now = new Date().toISOString();
    const attachmentFields = file
      ? { attachmentFileName: file.name, attachmentFileType: file.type || "application/octet-stream", attachmentFileSizeBytes: file.size }
      : {};
    const chargeFields = {
      freight: charges?.freight,
      loadingCharges: charges?.loadingCharges,
      otherCharges: charges?.otherCharges,
    };

    if (existing) {
      const updated: RFQVendorQuote = { ...existing, rate, quotedAt: now, ...attachmentFields, ...chargeFields };
      this.quotes = this.quotes.map((q) => (q.id === existing.id ? updated : q));
      if (file) this.attachmentObjectUrls.set(updated.id, URL.createObjectURL(file));
      return updated;
    }
    const created: RFQVendorQuote = {
      id: `rfqvq_${Math.random().toString(36).slice(2, 10)}`,
      rfqLineId: line.id,
      vendorId,
      rate,
      quotedAt: now,
      ...attachmentFields,
      ...chargeFields,
    };
    this.quotes = [...this.quotes, created];
    if (file) this.attachmentObjectUrls.set(created.id, URL.createObjectURL(file));
    return created;
  }

  async removeVendorQuote(rfqId: string, lineId: string, vendorId: string, _actor: RFQActor): Promise<void> {
    await delay(300);
    const rfq = this.mustFind(rfqId);
    const line = this.mustFindLine(rfqId, lineId);
    this.assertLineOpen(rfq, line, "Vendor quotes can only be changed while this item is still open.");
    this.quotes = this.quotes.filter((q) => !(q.rfqLineId === line.id && q.vendorId === vendorId));
    if (line.selectedVendorId === vendorId) {
      this.lines = this.lines.map((l) => (l.id === line.id ? { ...l, selectedVendorId: null } : l));
    }
  }

  async selectVendor(rfqId: string, lineId: string, vendorId: string | null, _actor: RFQActor): Promise<RFQLine> {
    await delay(300);
    const rfq = this.mustFind(rfqId);
    const line = this.mustFindLine(rfqId, lineId);
    this.assertLineOpen(rfq, line, "Vendor selection can only change while this item is still open.");
    if (vendorId !== null && !this.quotes.some((q) => q.rfqLineId === line.id && q.vendorId === vendorId)) {
      throw new Error("Select a vendor that has quoted this line.");
    }
    const updated: RFQLine = { ...line, selectedVendorId: vendorId };
    this.lines = this.lines.map((l) => (l.id === line.id ? updated : l));
    return updated;
  }

  async finalize(rfqId: string, _actor: RFQActor, lineIds?: string[]): Promise<RFQ> {
    await delay(450);
    const rfq = this.mustFind(rfqId);
    if (rfq.status === "finalized") {
      throw new Error("This Quote Comparison has already been finalized.");
    }
    const allLines = this.lines.filter((l) => l.rfqId === rfqId);
    if (allLines.length === 0) {
      throw new Error("This Quote Comparison has no comparison lines to finalize.");
    }
    const openLines = allLines.filter((l) => !isLineFinalized(rfq, l));
    const targets = lineIds ? openLines.filter((l) => lineIds.includes(l.id)) : openLines;
    if (lineIds && (lineIds.length === 0 || targets.length !== new Set(lineIds).size)) {
      throw new Error("Choose at least one open item to finalize.");
    }
    if (targets.some((l) => !l.selectedVendorId)) {
      throw new Error(lineIds ? "Select a vendor for every item you are finalizing." : "Select a vendor for every line before finalizing.");
    }
    const now = new Date().toISOString();
    const targetIds = new Set(targets.map((l) => l.id));
    this.lines = this.lines.map((l) => (targetIds.has(l.id) ? { ...l, finalizedAt: now } : l));
    const allDone = openLines.every((l) => targetIds.has(l.id));
    const updated: RFQ = { ...rfq, status: allDone ? "finalized" : "partially_finalized", finalizedAt: now, updatedAt: now };
    this.replace(updated);
    return updated;
  }

  /** Items already finalized are locked — their quotes and vendor choice no longer change. */
  private assertLineOpen(rfq: RFQ, line: RFQLine, message: string) {
    if (isLineFinalized(rfq, line)) throw new Error(message);
  }

  getQuotePreviewUrl(quoteId: string): string | null {
    return this.attachmentObjectUrls.get(quoteId) ?? null;
  }

  private mustFind(id: string): RFQ {
    const rfq = this.rfqs.find((r) => r.id === id);
    if (!rfq) throw new Error("Quote Comparison not found.");
    return rfq;
  }

  private mustFindLine(rfqId: string, lineId: string): RFQLine {
    const line = this.lines.find((l) => l.id === lineId && l.rfqId === rfqId);
    if (!line) throw new Error("Quote Comparison line not found.");
    return line;
  }

  private replace(updated: RFQ) {
    this.rfqs = this.rfqs.map((r) => (r.id === updated.id ? updated : r));
  }
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const rfqAdapter: RFQAdapter = new MockRFQAdapter();
