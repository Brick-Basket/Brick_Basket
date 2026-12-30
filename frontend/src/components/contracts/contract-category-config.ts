import type { ContractCategory } from "@/types/domain/contract";

/**
 * CONFIGURABLE — see docs/OPEN_QUESTIONS.md #3/#91 and `contract.ts`'s
 * header comment. The first 8 entries (civil…design_consultancy) are
 * reused ahead of schedule from the Part 15 Finance/Cost Accounting
 * category set, for internal consistency. The next 9 (earthwork…
 * external_works) were added on the owner's request for "all category
 * option" alongside the existing 8 — taken from the fuller BOQ-style
 * trade taxonomy in the owner's own reference Excel packs (see
 * docs/OPEN_QUESTIONS.md #87(c)). "Other" is kept last in both the config
 * and the order below so it still reads as the catch-all. None of this is
 * owner-confirmed as the final contract line-item category list itself —
 * shared by Contracts, Accepted Cost Estimate, Cost Accounting, and
 * Cost-to-Complete, so a change here ripples to all four consistently.
 *
 * `all` ("All") was added on the owner's request ("wherever categories are
 * there add 1 option ... \"All\" along with existing options") — a line tagged
 * All applies across every trade (e.g. a lump-sum rate or a project-wide
 * budget). It leads the dropdowns; the list FILTERS already have an "All
 * categories" blank option, so they skip this value rather than show two.
 */
export const CONTRACT_CATEGORY_CONFIG: Record<ContractCategory, { label: string }> = {
  all: { label: "All" },
  civil: { label: "Civil" },
  electrical: { label: "Electrical" },
  plumbing_sanitary: { label: "Plumbing & Sanitary" },
  mechanical: { label: "Mechanical" },
  finishing: { label: "Finishing" },
  labour: { label: "Labour" },
  design_consultancy: { label: "Design & Consultancy" },
  earthwork: { label: "Earthwork" },
  rcc: { label: "RCC" },
  masonry: { label: "Masonry" },
  plaster: { label: "Plaster" },
  flooring: { label: "Flooring" },
  painting: { label: "Painting" },
  waterproofing: { label: "Waterproofing" },
  joinery: { label: "Joinery" },
  external_works: { label: "External Works" },
  other: { label: "Other" },
};

export const CONTRACT_CATEGORY_ORDER: ContractCategory[] = [
  "all",
  "civil",
  "electrical",
  "plumbing_sanitary",
  "mechanical",
  "finishing",
  "labour",
  "design_consultancy",
  "earthwork",
  "rcc",
  "masonry",
  "plaster",
  "flooring",
  "painting",
  "waterproofing",
  "joinery",
  "external_works",
  "other",
];
