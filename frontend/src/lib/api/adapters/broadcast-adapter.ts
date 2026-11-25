import { persisted } from "@/lib/api/adapters/persisted-state";
import type { BroadcastNotification, CreateBroadcastInput } from "@/types/domain/broadcast";
import { mockBroadcasts } from "@/data/mock/broadcasts";

/**
 * Adapter boundary for Admin-composed broadcast notifications
 * (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #3/#6). Components/hooks
 * depend on this interface only — swapping to a real backend means adding
 * `broadcast-adapter.rest.ts` implementing the same interface. See
 * `types/domain/broadcast.ts`'s header comment for why this is the one
 * genuinely persisted record in the Notifications module, and
 * `NotificationsAdapter` for how `list()`'s results get folded into the
 * signed-in user's own `AppNotification[]` feed.
 *
 * Backend contract — see docs/API_CONTRACTS.md:
 *   GET  /api/broadcasts  — every broadcast ever sent, newest first (notifications:broadcast)
 *   POST /api/broadcasts  — compose and send a new one (notifications:broadcast)
 */
export interface BroadcastActor {
  id: string;
  name: string;
}

export interface BroadcastAdapter {
  list(): Promise<BroadcastNotification[]>;
  create(input: CreateBroadcastInput, actor: BroadcastActor): Promise<BroadcastNotification>;
}

class MockBroadcastAdapter implements BroadcastAdapter {
  private _broadcasts = persisted<BroadcastNotification>("broadcast.broadcasts", mockBroadcasts);
  private get broadcasts(): BroadcastNotification[] {
    return this._broadcasts.get();
  }
  private set broadcasts(v: BroadcastNotification[]) {
    this._broadcasts.set(v);
  }

  async list(): Promise<BroadcastNotification[]> {
    await delay(200);
    return [...this.broadcasts].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  async create(input: CreateBroadcastInput, actor: BroadcastActor): Promise<BroadcastNotification> {
    await delay(400);
    const broadcast: BroadcastNotification = {
      id: `broadcast_${Math.random().toString(36).slice(2, 10)}`,
      title: input.title,
      message: input.message,
      severity: input.severity,
      audience: input.audience,
      createdAt: new Date().toISOString(),
      createdByName: actor.name,
    };
    this.broadcasts = [broadcast, ...this.broadcasts];
    return broadcast;
  }
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const broadcastAdapter: BroadcastAdapter = new MockBroadcastAdapter();
