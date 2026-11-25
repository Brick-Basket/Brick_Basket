/**
 * Demo-only persistence for the in-memory mock adapters.
 *
 * WHY: the mock adapters keep their records in a JS array, so a hard reload
 * (or opening the customer portal in a second tab/window) started again from
 * the seed data — while self-registered logins (localStorage) survived. A
 * lead → customer → contract created by staff simply vanished, which made
 * "I sent the contract but the customer can't see it" impossible to test.
 *
 * HOW: each collection is mirrored to localStorage under `brickbasket.demo.*`.
 * Reads re-check storage (cheap string compare) so a second tab sees the first
 * tab's changes. A fingerprint of the seed ids is stored with the data: if the
 * seed fixtures change between releases the stale copy is discarded instead of
 * being mixed with new seed rows. Everything is best-effort — if storage is
 * unavailable it silently behaves exactly like the old in-memory arrays.
 *
 * NOT backend persistence and not a security boundary (see
 * docs/AUTHENTICATION.md). A real API replaces this whole file.
 */
const PREFIX = "brickbasket.demo.";

function fingerprint(seed: readonly unknown[]): string {
  let h = 0;
  const ids = seed.map((x) => String((x as { id?: unknown })?.id ?? "")).join("|");
  for (let i = 0; i < ids.length; i++) h = (h * 31 + ids.charCodeAt(i)) | 0;
  return `${seed.length}:${h}`;
}

export interface PersistedCollection<T> {
  get(): T[];
  set(next: T[]): void;
}

export function persisted<T>(name: string, seed: readonly T[]): PersistedCollection<T> {
  const key = PREFIX + name;
  const fp = fingerprint(seed);
  let lastRaw: string | null = null;
  let cache: T[] = [...seed];

  return {
    get() {
      if (typeof window === "undefined") return cache;
      try {
        const raw = window.localStorage.getItem(key);
        if (raw === lastRaw) return cache;
        lastRaw = raw;
        if (raw) {
          const parsed = JSON.parse(raw) as { fp?: string; items?: T[] };
          if (parsed.fp === fp && Array.isArray(parsed.items)) {
            cache = parsed.items;
            return cache;
          }
        }
        // Nothing stored (or stale fixtures) → current in-memory state stands.
      } catch {
        // storage blocked/corrupt → fall back to memory
      }
      return cache;
    },
    set(next) {
      cache = next;
      if (typeof window === "undefined") return;
      try {
        const raw = JSON.stringify({ fp, items: next });
        window.localStorage.setItem(key, raw);
        lastRaw = raw;
      } catch {
        // quota/blocked → memory only
      }
    },
  };
}

/** Clears every mirrored demo collection (used by the "Reset demo data" link). Registered logins are kept. */
export function resetDemoData(): void {
  if (typeof window === "undefined") return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(PREFIX)) keys.push(k);
    }
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore
  }
}
