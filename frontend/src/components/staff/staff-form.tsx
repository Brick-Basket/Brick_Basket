"use client";

import { useForm } from "react-hook-form";
import { PhoneInput } from "@/components/ui/phone-input";
import { isValidIndianPhone } from "@/lib/utils/phone";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { useSession } from "@/components/providers/auth-provider";
import { useCreateStaffMember, useUpdateStaffMember } from "@/hooks/use-staff";
import { STAFF_ROLES } from "@/lib/permissions/permissions";
import { ROLE_LABELS } from "@/lib/permissions/role-labels";
import type { StaffMember } from "@/types/domain/staff";

const staffFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().min(1, "Email is required").email("Enter a valid email address"),
  phone: z.string().optional().refine((v) => !v || isValidIndianPhone(v), "Enter a valid 10-digit mobile number"),
  roles: z.array(z.string()).min(1, "Select at least one role"),
});

type StaffFormValues = z.infer<typeof staffFormSchema>;

/**
 * Create/edit form for the Staff Management module
 * (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #2/#4). Roles render as a
 * checkbox group over this app's own `STAFF_ROLES` (everything but
 * `"customer"`) rather than the reference site's single Engineer/
 * Contractor/Admin dropdown — a staff member can genuinely hold more than
 * one role here (see `staff_lina_thomas` in the mock data), which the
 * reference site's model doesn't allow for. Multiple checkboxes sharing
 * one `register("roles")` name collect into a string array natively in
 * react-hook-form — no extra wiring needed.
 */
export function StaffForm({
  mode,
  staff,
  onCancel,
  onSuccess,
}: {
  mode: "create" | "edit";
  staff?: StaffMember;
  onCancel: () => void;
  onSuccess: (staff: StaffMember) => void;
}) {
  const { session } = useSession();
  const { submit: createStaff, status: createStatus, error: createError } = useCreateStaffMember();
  const { submit: updateStaff, status: updateStatus, error: updateError } = useUpdateStaffMember();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<StaffFormValues>({
    resolver: zodResolver(staffFormSchema),
    defaultValues: {
      name: staff?.name ?? "",
      email: staff?.email ?? "",
      phone: staff?.phone ?? "",
      roles: staff?.roles ?? [],
    },
  });

  const onSubmit = async (values: StaffFormValues) => {
    if (!session) return;
    const actor = { id: session.user.id, name: session.user.name };
    const input = {
      name: values.name,
      email: values.email,
      phone: values.phone || undefined,
      roles: values.roles as StaffMember["roles"],
    };
    const result =
      mode === "edit" && staff ? await updateStaff(staff.id, input, actor) : await createStaff(input, actor);
    if (result) onSuccess(result);
  };

  const error = mode === "edit" ? updateError : createError;
  const submitting = isSubmitting || createStatus === "loading" || updateStatus === "loading";

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Name" htmlFor="staff-name" required error={errors.name?.message}>
          <Input id="staff-name" invalid={!!errors.name} {...register("name")} />
        </FormField>
        <FormField label="Phone (optional)" htmlFor="staff-phone" error={errors.phone?.message}>
          <PhoneInput id="staff-phone" {...register("phone")} />
        </FormField>
      </div>

      <FormField label="Email" htmlFor="staff-email" required error={errors.email?.message}>
        <Input id="staff-email" type="email" invalid={!!errors.email} {...register("email")} />
      </FormField>

      <FormField label="Roles" htmlFor="staff-roles-0" required error={errors.roles?.message} hint="A staff member can hold more than one role.">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {STAFF_ROLES.map((role, i) => (
            <label key={role} htmlFor={`staff-roles-${i}`} className="flex items-center gap-2 text-sm text-ink">
              <Checkbox id={`staff-roles-${i}`} value={role} {...register("roles")} />
              {ROLE_LABELS[role]}
            </label>
          ))}
        </div>
      </FormField>

      {error && (
        <div className="flex items-center gap-2 rounded-md border border-error/30 bg-error/5 px-3 py-2 text-sm text-error">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {mode === "edit" ? "Save Changes" : "Add Staff Member"}
        </Button>
      </div>
    </form>
  );
}
