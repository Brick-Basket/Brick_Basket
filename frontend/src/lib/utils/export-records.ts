import { contractsAdapter } from "@/lib/api/adapters/contracts-adapter";
import { customersAdapter } from "@/lib/api/adapters/customers-adapter";
import { grnAdapter } from "@/lib/api/adapters/grn-adapter";
import { invoiceAdapter } from "@/lib/api/adapters/invoices-adapter";
import { projectsAdapter } from "@/lib/api/adapters/projects-adapter";
import { purchaseOrdersAdapter } from "@/lib/api/adapters/purchase-orders-adapter";
import { requisitionsAdapter } from "@/lib/api/adapters/requisitions-adapter";
import { vendorsAdapter } from "@/lib/api/adapters/vendors-adapter";
import type { XlsxCell } from "@/lib/utils/export-xlsx";

/**
 * Turns any list of domain records into a spreadsheet grid (Final Query #10).
 * One generic converter keeps every module's download consistent instead of 25
 * hand-written column lists: camelCase keys become readable headings, foreign
 * keys (`projectId`, `vendorId`, `contractId`…) become the human reference
 * (project name, vendor name, contract number…), ISO dates become `DD-MMM-YYYY`,
 * snake_case enums become Title Case, and nested objects/line arrays are left
 * out (line items live on each record's own page). Numbers stay numeric so the
 * exported columns can be summed/filtered in Excel.
 */
export type ExportLookups = Record<string, Map<string, string>>;

/** key suffix (without "Id") → lookup bucket. */
const FK_BUCKETS: Record<string, string> = {
  project: "projects",
  vendor: "vendors",
  selectedVendor: "vendors",
  customer: "customers",
  contract: "contracts",
  purchaseOrder: "purchaseOrders",
  grn: "grns",
  requisition: "requisitions",
  invoice: "invoices",
};

const ACRONYMS = new Set(["id", "gst", "gstin", "gstr", "pan", "po", "grn", "mrc", "rfq", "ace", "dpr", "uom", "hsn", "sac", "tds", "igst", "cgst", "sgst", "msme", "qty", "boq", "url", "utr"]);

export function humanizeKey(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .split(/\s+/);
  return words.map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(" ");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/;

function formatDate(s: string): string | null {
  const m = ISO_DATE.exec(s);
  if (!m) return null;
  return `${m[3]}-${MONTHS[Number(m[2]) - 1] ?? m[2]}-${m[1]}`;
}

const ENUM_KEY = /(status|type|category|source|direction|nature|mode|criteria|method|kind)$/i;

function formatValue(value: unknown, key = ""): XlsxCell {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") {
    const d = formatDate(value);
    if (d) return d;
    // snake_case enum-like values ("sent_for_acceptance") → "Sent For Acceptance"
    if (/^[a-z]+(?:_[a-z0-9]+)+$/.test(value)) return humanizeKey(value);
    // single lowercase word under an enum-like column ("accepted", "ihb") → "Accepted" / "IHB"
    if (ENUM_KEY.test(key) && /^[a-z]+$/.test(value)) return ACRONYMS.has(value) || value.length <= 3 ? value.toUpperCase() : value.charAt(0).toUpperCase() + value.slice(1);
    return value;
  }
  if (Array.isArray(value)) {
    return value.every((v) => v === null || ["string", "number", "boolean"].includes(typeof v)) ? value.map((v) => String(formatValue(v))).join(", ") : "";
  }
  return "";
}

/** Fetches id → label maps once per export click. Failures degrade to raw ids rather than blocking the download. */
export async function loadExportLookups(): Promise<ExportLookups> {
  const safe = async <T,>(p: Promise<T>, fallback: T): Promise<T> => {
    try {
      return await p;
    } catch {
      return fallback;
    }
  };
  const big = { page: 1, pageSize: 100000 };
  const [projects, vendors, customers, contracts, pos, grns, reqs, invoices] = await Promise.all([
    safe(projectsAdapter.list(), []),
    safe(vendorsAdapter.list(big).then((r) => r.items), []),
    safe(customersAdapter.list(), []),
    safe(contractsAdapter.list(big).then((r) => r.items), []),
    safe(purchaseOrdersAdapter.list(big).then((r) => r.items), []),
    safe(grnAdapter.list(big).then((r) => r.items), []),
    safe(requisitionsAdapter.list(big).then((r) => r.items), []),
    safe(invoiceAdapter.list(big).then((r) => r.items), []),
  ]);
  const toMap = <T extends { id: string }>(rows: T[], label: (r: T) => string | undefined) => new Map(rows.map((r) => [r.id, label(r) ?? r.id]));
  return {
    projects: toMap(projects, (p) => p.name),
    vendors: toMap(vendors, (v) => (v as { tradeName?: string }).tradeName),
    customers: toMap(customers, (c) => c.name),
    contracts: toMap(contracts, (c) => c.contractNumber),
    purchaseOrders: toMap(pos, (p) => p.poNumber),
    grns: toMap(grns, (g) => g.grnNumber),
    requisitions: toMap(reqs, (r) => r.requisitionNumber),
    invoices: toMap(invoices, (i) => (i as { invoiceNumber?: string }).invoiceNumber),
  };
}

/** Converts records → grid (row 0 = headers). Column set is the union of keys across all records, in first-seen order. */
export function recordsToRows(records: object[], lookups: ExportLookups = {}): XlsxCell[][] {
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const rec of records) {
    for (const [k, v] of Object.entries(rec)) {
      if (seen.has(k) || k === "id" || k === "attachments" || k === "audit") continue;
      if (v !== null && typeof v === "object" && !Array.isArray(v)) continue; // nested object
      if (Array.isArray(v) && v.some((x) => x !== null && typeof x === "object")) continue; // line arrays
      if (k.endsWith("Id")) {
        const bucket = FK_BUCKETS[k.slice(0, -2)];
        if (!bucket) continue; // unresolvable internal id — not useful in a report
      }
      seen.add(k);
      keys.push(k);
    }
  }
  const header = keys.map((k) => (k.endsWith("Id") ? humanizeKey(k.slice(0, -2)) : humanizeKey(k)));
  const body = records.map((rec) =>
    keys.map((k) => {
      const v = (rec as Record<string, unknown>)[k];
      if (k.endsWith("Id")) {
        if (typeof v !== "string" || !v) return "";
        const bucket = FK_BUCKETS[k.slice(0, -2)]!;
        return lookups[bucket]?.get(v) ?? v;
      }
      return formatValue(v, k);
    }),
  );
  // Records that carry line items (contracts, POs…) get a computed total so the value isn't lost with the nested lines.
  const hasLines = records.some((r) => Array.isArray((r as { lineItems?: unknown }).lineItems));
  if (hasLines) {
    header.push("Line Items Total");
    records.forEach((r, i) => {
      const li = (r as { lineItems?: { quantity?: number; rate?: number }[] }).lineItems;
      body[i]!.push(Array.isArray(li) ? li.reduce((t, l) => t + (l.quantity ?? 0) * (l.rate ?? 0), 0) : "");
    });
  }
  return [header, ...body];
}
