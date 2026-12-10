"use client";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ErrorState } from "@/components/domain/error-state";
import { EmptyState } from "@/components/domain/empty-state";
import { LoadingSkeleton } from "@/components/domain/loading-skeleton";
import { PermissionGuard } from "@/components/shell/permission-guard";
import { BroadcastForm } from "@/components/notifications/broadcast-form";
import { useBroadcasts } from "@/hooks/use-broadcasts";
import { NOTIFICATION_SEVERITY_TONE } from "@/components/notifications/notification-category-config";
import { ROLE_LABELS } from "@/lib/permissions/role-labels";
import { formatDateTime } from "@/lib/utils/format";
import type { BroadcastAudience } from "@/types/domain/broadcast";
import { Megaphone } from "lucide-react";
import { ADMIN_NOTIFICATIONS_BROADCAST_ENABLED } from "@/lib/constants/feature-flags";

const SEVERITY_LABELS: Record<string, string> = { info: "Info", success: "Success", warning: "Warning", urgent: "Alert" };

function audienceLabel(audience: BroadcastAudience): string {
  if (audience === "all") return "Everyone";
  if (audience === "customers") return "All Customers";
  if (audience === "staff") return "All Staff";
  return ROLE_LABELS[audience] ?? audience;
}

/**
 * Admin-composed broadcast notifications (`claude/REFERENCE_SITE_ADMIN_AUDIT.md`
 * gap #3/#6) — the complement to the existing automatic, read-only
 * notification feed (`useNotifications`/`NotificationsAdapter`): a screen
 * to compose an arbitrary title/message/severity and push it to some or
 * all customers or staff. A sent broadcast is folded straight into that
 * same automatic feed for every targeted viewer under the new
 * `"broadcast"` category — see `NotificationsAdapter`'s header comment.
 */
export default function AdminNotificationsPage() {
  // Disabled 2026-11-12 — not part of the owner writeup, see
  // feature-flags.ts and docs/OPEN_QUESTIONS.md #92. Nothing below this
  // flag check was touched; flip ADMIN_NOTIFICATIONS_BROADCAST_ENABLED to
  // restore it (also re-enables the broadcast fold-in in
  // notifications-adapter.ts, and the nav item in nav-config.ts).
  if (!ADMIN_NOTIFICATIONS_BROADCAST_ENABLED) {
    return (
      <div className="p-6 md:p-8">
        <EmptyState
          icon={Megaphone}
          title="Notifications is currently unavailable"
          description="This module has been temporarily disabled by the admin team."
        />
      </div>
    );
  }

  return (
    <PermissionGuard
      permission="notifications:broadcast"
      fallback={
        <div className="p-6 md:p-8">
          <ErrorState variant="forbidden" title="You don't have access to Notifications" description="Ask an administrator for the notifications:broadcast permission." />
        </div>
      }
    >
      <AdminNotificationsContent />
    </PermissionGuard>
  );
}

function AdminNotificationsContent() {
  const { status, error, broadcasts, refetch } = useBroadcasts();

  return (
    <div className="flex flex-col gap-6 p-6 md:p-8">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-ink">Notifications</h1>
        <p className="text-sm text-ink-muted">Compose a message and push it to some or all customers or staff — it appears right in their notification bell.</p>
      </div>

      <Card className="p-5">
        <BroadcastForm onSent={refetch} />
      </Card>

      <div className="flex flex-col gap-3">
        <h2 className="font-heading text-base font-semibold text-ink">Sent</h2>

        {status === "loading" && (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <LoadingSkeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        )}

        {status === "error" && <ErrorState title="Could not load sent notifications" description={error ?? undefined} onRetry={refetch} />}

        {status === "success" && broadcasts.length === 0 && <EmptyState title="Nothing sent yet" description="Broadcasts you send will show up here." />}

        {status === "success" && broadcasts.length > 0 && (
          <ul className="flex flex-col divide-y divide-border rounded-md border border-border bg-surface">
            {broadcasts.map((b) => (
              <li key={b.id} className="flex flex-col gap-1 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-ink">{b.title}</p>
                  <Badge variant={NOTIFICATION_SEVERITY_TONE[b.severity]}>{SEVERITY_LABELS[b.severity]}</Badge>
                  <Badge variant="neutral">{audienceLabel(b.audience)}</Badge>
                </div>
                <p className="text-sm text-ink-muted">{b.message}</p>
                <p className="text-xs text-ink-muted">
                  Sent by {b.createdByName} &middot; {formatDateTime(b.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
