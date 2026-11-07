import type { ACEUnitOfMeasure } from "@/types/domain/ace-item";

/**
 * UOM dropdown options, shared across every module that needs a
 * predefined-units dropdown (ACE, Store/Material Requisitions, Stock
 * Statement) rather than each maintaining its own — Document 2
 * correction, originally for ACE: "UOM should be a predefined dropdown,
 * not free text." The first 6 (KG, Sq.ft, Nos., Meter, MT, Sq.mt) are
 * owner-specified verbatim. The remaining 5 are a FRONTEND IMPLEMENTATION
 * DECISION, added to cover units already used by ACE's or a reusing
 * module's own seed data — see `src/types/domain/ace-item.ts`'s header
 * comment and docs/OPEN_QUESTIONS.md #82.
 */
export const ACE_UOM_CONFIG: Record<ACEUnitOfMeasure, { label: string }> = {
  kg: { label: "KG" },
  sq_ft: { label: "Sq.ft" },
  nos: { label: "Nos." },
  meter: { label: "Meter" },
  mt: { label: "MT" },
  sq_mt: { label: "Sq.mt" },
  bag_50kg: { label: "Bag (50kg)" },
  cu_ft: { label: "Cu.ft" },
  cu_m: { label: "Cubic Meter" },
  litre: { label: "Litre" },
  nos_1000: { label: "1000 Nos." },
};

export const ACE_UOM_ORDER: ACEUnitOfMeasure[] = ["kg", "sq_ft", "nos", "meter", "mt", "sq_mt", "bag_50kg", "cu_ft", "cu_m", "litre", "nos_1000"];

/**
 * Shared label lookup — also used by the Material (Store) Requisitions
 * module (`StoreRequisitionForm`/`StoreRequisitionTable`/
 * `StoreRequisitionDetail`) and the Stock Statement module
 * (`StockForm`/`StockTable`), both of which reuse this same predefined
 * units list rather than maintaining their own (direct owner feedback: "a
 * dropdown of all units should be there, enable it if already added").
 * Falls back to the raw stored value for any pre-migration record that
 * somehow still holds an unrecognized code, so display never silently
 * blanks out.
 */
export function uomLabel(code: string): string {
  return ACE_UOM_CONFIG[code as ACEUnitOfMeasure]?.label ?? code;
}

