import { persisted } from "@/lib/api/adapters/persisted-state";
import type { Customer, CreateCustomerInput, UpdateCustomerInput } from "@/types/domain/customer";
import { mockCustomers } from "@/data/mock/customers";

/**
 * Adapter boundary for the Customer entity. Originally (Part 5) just
 * enough to populate a customer picker in `ContractForm` — `create`/
 * `update` added in the Customer Module pass (this pass), mirroring
 * `VendorsAdapter`'s pattern, so the new `/admin/customers` screens have
 * a real create/edit path rather than reaching into `mockCustomers`
 * directly.
 *
 * Backend contract — see docs/API_CONTRACTS.md:
 *   GET    /api/customers          — list (unparameterised, for pickers)
 *   GET    /api/customers?search=&source=&sortBy=&sortDir=&page=&pageSize=
 *                                  — server-shaped page for `/admin/customers` (see `listPaged`)
 *   GET    /api/customers/:id      — detail
 *   POST   /api/customers          — create (customers:write)
 *   PATCH  /api/customers/:id      — edit (customers:write)
 */
export interface CustomerActor {
  id: string;
  name: string;
}

/**
 * Server-shaped query for the `/admin/customers` list page — mirrors
 * `VendorListParams`. `list()` below stays unparameterised on purpose: it
 * backs ~17 pickers/lookups (contract form, MRC form, GSTR, payments…) that
 * need the whole set to resolve ids to names, not a page of it.
 */
export interface CustomerListParams {
  search?: string;
  /** "lead" = has a `leadId` (converted from a Lead); "direct" = no `leadId`. */
  source?: "lead" | "direct";
  sortBy?: "name" | "email" | "phone" | "createdAt";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface CustomerListResult {
  items: Customer[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CustomersAdapter {
  list(): Promise<Customer[]>;
  listPaged(params?: CustomerListParams): Promise<CustomerListResult>;
  get(id: string): Promise<Customer | null>;
  /** Case-insensitive, trimmed e-mail lookup — the key that links a portal login to its Customer. */
  findByEmail(email: string): Promise<Customer | null>;
  create(input: CreateCustomerInput, actor: CustomerActor): Promise<Customer>;
  update(id: string, patch: UpdateCustomerInput, actor: CustomerActor): Promise<Customer>;
}

class MockCustomersAdapter implements CustomersAdapter {
  private _customers = persisted<Customer>("customers.customers", mockCustomers);
  private get customers(): Customer[] {
    return this._customers.get();
  }
  private set customers(v: Customer[]) {
    this._customers.set(v);
  }

  async list(): Promise<Customer[]> {
    await delay(200);
    return [...this.customers];
  }

  async listPaged(params: CustomerListParams = {}): Promise<CustomerListResult> {
    await delay(200);
    const { search, source, sortBy = "createdAt", sortDir = "desc", page = 1, pageSize = 10 } = params;
    let items = [...this.customers];

    if (source === "lead") items = items.filter((c) => !!c.leadId);
    if (source === "direct") items = items.filter((c) => !c.leadId);
    if (search) {
      const q = search.trim().toLowerCase();
      items = items.filter(
        (c) => c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q),
      );
    }

    items.sort((a, b) => {
      const av = a[sortBy] ?? "";
      const bv = b[sortBy] ?? "";
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return sortDir === "asc" ? cmp : -cmp;
    });

    const total = items.length;
    const start = (page - 1) * pageSize;
    return { items: items.slice(start, start + pageSize), total, page, pageSize };
  }

  async get(id: string): Promise<Customer | null> {
    await delay(150);
    return this.customers.find((c) => c.id === id) ?? null;
  }

  async findByEmail(email: string): Promise<Customer | null> {
    const key = email.trim().toLowerCase();
    if (!key) return null;
    return this.customers.find((c) => c.email.trim().toLowerCase() === key) ?? null;
  }

  async create(input: CreateCustomerInput, _actor: CustomerActor): Promise<Customer> {
    await delay(450);
    // One Customer per e-mail: the portal login is matched to its Customer by
    // e-mail, so a duplicate would make "which record is mine?" ambiguous.
    if (await this.findByEmail(input.email)) {
      throw new Error("A customer with this e-mail address already exists. Open that customer instead of creating a duplicate.");
    }
    const now = new Date().toISOString();
    const customer: Customer = {
      id: `cust_${Math.random().toString(36).slice(2, 10)}`,
      name: input.name,
      email: input.email,
      phone: input.phone,
      alternatePhone: input.alternatePhone,
      address: input.address,
      notes: input.notes,
      leadId: input.leadId,
      createdAt: now,
      updatedAt: now,
    };
    this.customers = [customer, ...this.customers];
    return customer;
  }

  async update(id: string, patch: UpdateCustomerInput, _actor: CustomerActor): Promise<Customer> {
    await delay(350);
    const customer = this.mustFind(id);
    const updated: Customer = { ...customer, ...patch, updatedAt: new Date().toISOString() };
    this.replace(updated);
    return updated;
  }

  private mustFind(id: string): Customer {
    const customer = this.customers.find((c) => c.id === id);
    if (!customer) throw new Error("Customer not found.");
    return customer;
  }

  private replace(updated: Customer) {
    this.customers = this.customers.map((c) => (c.id === updated.id ? updated : c));
  }
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const customersAdapter: CustomersAdapter = new MockCustomersAdapter();
