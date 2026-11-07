"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertTriangle, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { FormField } from "@/components/ui/form-field";
import { useSession } from "@/components/providers/auth-provider";
import { useCreateBroadcast } from "@/hooks/use-broadcasts";
import { STAFF_ROLES } from "@/lib/permissions/permissions";
import { ROLE_LABELS } from "@/lib/permissions/role-labels";
import type { BroadcastAudience, BroadcastNotification } from "@/types/domain/broadcast";
import type { NotificationSeverity } from "@/types/domain/notification";

const broadcastFormSchema = z.object({
  title: z.string().min(1, "Title is required").max(80, "Keep the title under 80 characters"),
  message: z.string().min(1, "Message is required").max(500, "Keep the message under 500 characters"),
  severity: z.enum(["info", "success", "warning", "urgent"]),
  audience: z.string().min(1, "Choose who should see this"),
});

type BroadcastFormValues = z.infer<typeof broadcastFormSchema>;

/** Severity labels match the reference site's own four-option composer (claude/REFERENCE_SITE_ADMIN_AUDIT.md gap #3/#6) — "Alert" reuses this app's existing "urgent" severity rather than adding a fifth value nothing else uses. */
const SEVERITY_OPTIONS: { value: NotificationSeverity; label: string }[] = [
  { value: "info", label: "Info" },
  { value: "success", label: "Success" },
  { value: "warning", label: "Warning" },
  { value: "urgent", label: "Alert" },
];

/**
 * Compose form for Admin-composed broadcast notifications
 * (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #3/#6). "Send To" stops at
 * All / All Customers / All Staff / a specific role rather than a per-user
 * picker — see `types/domain/broadcast.ts`'s header comment for why (no
 * backend user directory to pick individual recipients from).
 */
export function BroadcastForm({ onSent }: { onSent: (broadcast: BroadcastNotification) => void }) {
  const { session } = useSession();
  const { submit, status, error } = useCreateBroadcast();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<BroadcastFormValues>({
    resolver: zodResolver(broadcastFormSchema),
    defaultValues: { title: "", message: "", severity: "info", audience: "all" },
  });

  const onSubmit = async (values: BroadcastFormValues) => {
    if (!session) return;
    const actor = { id: session.user.id, name: session.user.name };
    const result = await submit(
      {
        title: values.title,
        message: values.message,
        severity: values.severity as NotificationSeverity,
        audience: values.audience as BroadcastAudience,
      },
      actor,
    );
    if (result) {
      onSent(result);
      reset({ title: "", message: "", severity: "info", audience: "all" });
    }
  };

  const submitting = isSubmitting || status === "loading";

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Send To" htmlFor="broadcast-audience" required error={errors.audience?.message}>
          <Select id="broadcast-audience" invalid={!!errors.audience} {...register("audience")}>
            <option value="all">Everyone (Customers &amp; Staff)</option>
            <option value="customers">All Customers</option>
            <option value="staff">All Staff</option>
            <optgroup label="Specific role">
              {STAFF_ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </optgroup>
          </Select>
        </FormField>

        <FormField label="Notification Type" htmlFor="broadcast-severity" required error={errors.severity?.message}>
          <Select id="broadcast-severity" invalid={!!errors.severity} {...register("severity")}>
            {SEVERITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </FormField>
      </div>

      <FormField label="Title" htmlFor="broadcast-title" required error={errors.title?.message}>
        <Input id="broadcast-title" invalid={!!errors.title} placeholder="e.g. Diwali office closure" {...register("title")} />
      </FormField>

      <FormField label="Message" htmlFor="broadcast-message" required error={errors.message?.message}>
        <Textarea id="broadcast-message" invalid={!!errors.message} placeholder="What should they know?" {...register("message")} />
      </FormField>

      {error && (
        <div className="flex items-center gap-2 rounded-md border border-error/30 bg-error/5 px-3 py-2 text-sm text-error">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          {error}
        </div>
      )}

      <div className="flex justify-end">
        <Button type="submit" disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
          Send
        </Button>
      </div>
    </form>
  );
}
