import { persisted } from "@/lib/api/adapters/persisted-state";
import type { CreateStaffMemberInput, StaffMember, UpdateStaffMemberInput } from "@/types/domain/staff";
import { mockStaff } from "@/data/mock/staff";

/**
 * Adapter boundary for the Staff Management module
 * (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #2/#4). Components/hooks
 * depend on this interface, never on the concrete implementation below —
 * swapping to a real backend means adding `staff-adapter.rest.ts`
 * implementing the same interface and changing the single export at the
 * bottom of this file. See `types/domain/staff.ts`'s header comment for
 * why this is its own entity rather than an extension of the auth fixture.
 *
 * Backend contract — see docs/API_CONTRACTS.md:
 *   GET    /api/staff            — list every staff member (staff:read)
 *   GET    /api/staff/:id        — detail
 *   POST   /api/staff            — add a staff member (staff:write)
 *   PATCH  /api/staff/:id        — edit name/email/phone/roles (staff:write)
 */
export interface StaffActor {
  id: string;
  name: string;
}

export interface StaffAdapter {
  list(): Promise<StaffMember[]>;
  get(id: string): Promise<StaffMember | null>;
  create(input: CreateStaffMemberInput, actor: StaffActor): Promise<StaffMember>;
  update(id: string, patch: UpdateStaffMemberInput, actor: StaffActor): Promise<StaffMember>;
}

class MockStaffAdapter implements StaffAdapter {
  private _staff = persisted<StaffMember>("staff.staff", mockStaff);
  private get staff(): StaffMember[] {
    return this._staff.get();
  }
  private set staff(v: StaffMember[]) {
    this._staff.set(v);
  }

  async list(): Promise<StaffMember[]> {
    await delay(200);
    return [...this.staff];
  }

  async get(id: string): Promise<StaffMember | null> {
    await delay(150);
    return this.staff.find((s) => s.id === id) ?? null;
  }

  async create(input: CreateStaffMemberInput, _actor: StaffActor): Promise<StaffMember> {
    await delay(400);
    const now = new Date().toISOString();
    const member: StaffMember = {
      id: `staff_${Math.random().toString(36).slice(2, 10)}`,
      name: input.name,
      email: input.email,
      phone: input.phone,
      roles: input.roles,
      createdAt: now,
      updatedAt: now,
    };
    this.staff = [member, ...this.staff];
    return member;
  }

  async update(id: string, patch: UpdateStaffMemberInput, _actor: StaffActor): Promise<StaffMember> {
    await delay(350);
    const member = this.mustFind(id);
    const updated: StaffMember = { ...member, ...patch, updatedAt: new Date().toISOString() };
    this.staff = this.staff.map((s) => (s.id === id ? updated : s));
    return updated;
  }

  private mustFind(id: string): StaffMember {
    const member = this.staff.find((s) => s.id === id);
    if (!member) throw new Error("Staff member not found.");
    return member;
  }
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const staffAdapter: StaffAdapter = new MockStaffAdapter();
