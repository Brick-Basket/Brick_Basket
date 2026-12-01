import type { ContractCategory } from "@/types/domain/contract";

/**
 * Accepted Cost Estimate (Part 8) — "predefined workable rates by work
 * category before project start." Each rate is associated with one
 * project, per the owner requirement's "Project association."
 *
 * `category` reuses `ContractCategory` rather than defining a new,
 * near-identical work-category union — the same shared category set
 * (17 values as of #91) already flagged CONFIGURABLE / not owner-confirmed
 * in `contract.ts` and `docs/OPEN_QUESTIONS.md` #23/#91, now shared by a
 * second module for consistency (both are "workable rate by work
 * category" concepts).
 *
 * `uom` — Document 2 correction: "UOM should be a predefined dropdown
 * (KG, Sq.ft, Nos., Meter, MT, Sq.mt), not free text." Those 6 values are
 * owner-specified verbatim and listed first in `ACE_UOM_ORDER`
 * (`src/components/ace/ace-uom-config.ts`); 5 additional units (Bag
 * (50kg), Cu.ft, Litre, 1000 Nos., Cubic Meter) are appended after them —
 * a **FRONTEND IMPLEMENTATION DECISION** to cover units already present in
 * this module's own (or a reusing module's own) seed data that aren't in
 * the owner's literal 6-value list, rather than silently relabeling real
 * demo rows to fit (same "preserve real data, document the deviation"
 * approach used for the vendor code series' starting numbers in
 * `vendor-config.ts`). Cubic Meter was added when the Stock Statement
 * module (`StockEntry.uom`) also adopted this shared list and its own
 * seed data used "cu.m" — see this type's reuse note in `stock-entry.ts`.
 * See docs/OPEN_QUESTIONS.md #82.
 */
export type ACEUnitOfMeasure = "kg" | "sq_ft" | "nos" | "meter" | "mt" | "sq_mt" | "bag_50kg" | "cu_ft" | "cu_m" | "litre" | "nos_1000";

/**
 * Whether an ACE line is materials the company buys (`supply`) or work /
 * labour / consultancy bought in (`service`). Owner answer on the dashboard
 * pies: "Supply planned — as defined in ACE; Services planned — as per ACE",
 * so the split has to live on the ACE line itself. Optional: a line saved
 * before this field existed falls back to a category-based default — see
 * `getAceNature` in `src/components/ace/ace-nature.ts`.
 */
export type ACENature = "supply" | "service";

export interface ACEItem {
  id: string;
  projectId: string;
  category: ContractCategory;
  /** Supply (material) or Service (work / labour / consultancy). Read through `getAceNature`, which supplies the default. */
  nature?: ACENature;
  itemDescription: string;
  uom: ACEUnitOfMeasure;
  /** Rupees per `uom` unit — a plain number, formatted only at render time. */
  rate: number;
  /**
   * Planned quantity (in `uom` units) for this line on this project —
   * added per direct stakeholder request ("we should have quantity option
   * as well so that we put quantity, the overall amount should also
   * appear"). Layered on top of `rate`'s existing, unchanged meaning (the
   * accepted per-unit rate a requisition/RFQ/PO is later checked
   * against) — this doesn't replace or snapshot into that downstream
   * reference, it only lets this per-project rate sheet also show an
   * estimated total: `amount = rate * quantity`, computed client-side at
   * render time (see `ACETable`/`ace/page.tsx`'s CSV export), never
   * persisted as its own field — same "plain number, formatted only at
   * render time" convention as `rate` itself.
   */
  quantity: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type CreateACEItemInput = Omit<ACEItem, "id" | "createdAt" | "updatedAt">;

export type UpdateACEItemInput = Partial<Omit<CreateACEItemInput, "projectId">>;
