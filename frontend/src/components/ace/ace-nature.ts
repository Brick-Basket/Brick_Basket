import type { ACEItem, ACENature } from "@/types/domain/ace-item";
import type { ContractCategory } from "@/types/domain/contract";

export const ACE_NATURE_ORDER: ACENature[] = ["supply", "service"];

export const ACE_NATURE_CONFIG: Record<ACENature, { label: string }> = {
  supply: { label: "Supply (materials)" },
  service: { label: "Service (work / labour / consultancy)" },
};

/**
 * Categories that default to Service when a line has no explicit `nature`
 * (lines saved before the field existed, and the seed data). Everything else
 * defaults to Supply. A **FRONTEND IMPLEMENTATION DECISION** — the owner said
 * "as defined in ACE" but the ACE had no such field; see docs/OPEN_QUESTIONS.md.
 * An explicit `nature` on the line always wins.
 */
const SERVICE_CATEGORIES: ReadonlySet<ContractCategory> = new Set<ContractCategory>(["labour", "design_consultancy"]);

export function getAceNature(item: Pick<ACEItem, "nature" | "category">): ACENature {
  return item.nature ?? (SERVICE_CATEGORIES.has(item.category) ? "service" : "supply");
}
