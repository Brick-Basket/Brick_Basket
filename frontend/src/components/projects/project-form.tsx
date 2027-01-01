"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FormField } from "@/components/ui/form-field";
import { useSession } from "@/components/providers/auth-provider";
import { useCreateProject, useUpdateProject } from "@/hooks/use-projects";
import { useCustomers } from "@/hooks/use-customers";
import { assignableStaffDirectory } from "@/lib/auth/mock-users";
import { PROJECT_STATUS_CONFIG } from "@/components/projects/project-status-config";
import type { Project, ProjectStatus } from "@/types/domain/project";

const PROJECT_STATUS_ORDER = Object.keys(PROJECT_STATUS_CONFIG) as ProjectStatus[];

const projectFormSchema = z.object({
  name: z.string().min(1, "Project name is required"),
  location: z.string().min(1, "Location is required"),
  customerId: z.string(),
  status: z.enum(["planning", "in_progress", "on_hold", "completed"]),
  plotSizeSqft: z.string().optional(),
  builtUpAreaSqft: z.string().optional(),
  startDate: z.string().optional(),
  expectedCompletionDate: z.string().optional(),
  assignedEngineerId: z.string(),
}).refine((v) => !v.startDate || !v.expectedCompletionDate || v.expectedCompletionDate >= v.startDate, {
  path: ["expectedCompletionDate"],
  message: "Expected completion can't be before the start date",
});

type ProjectFormValues = z.infer<typeof projectFormSchema>;

/**
 * Create / edit form for the admin Projects module
 * (`claude/REFERENCE_SITE_ADMIN_AUDIT.md` gap #1). Edit mode added 1 Jan
 * 2027 (docs/OPEN_QUESTIONS.md #108): pass `project` to pre-fill it and save
 * with `useUpdateProject` instead; status and engineer still have their quick
 * dropdowns on the detail page, this is the way to fix everything else
 * (name, location, customer, areas, dates).
 *
 * `customerLockedReason`: when set, the Customer field is disabled and the
 * reason shown beneath it — the detail page sets it once any contract,
 * payment or other record is linked to the project (they carry their own
 * customer, so changing the project's afterwards would make them disagree).
 * Deliberately does NOT collect plot size/built-up area/dates/customer as
 * "required" — the reference site bundles a Customer create into this same
 * form (see the audit doc's Part 1 §3), but this app's Contract Management
 * pipeline is the real, rigorous way a Lead becomes a Customer; this form's
 * `customerId` picker only lets you attach an *existing* Customer, so
 * Projects doesn't grow a second, looser way to create one.
 */
export function ProjectForm({
  project,
  customerLockedReason,
  onSuccess,
  onCancel,
}: {
  project?: Project;
  customerLockedReason?: string;
  onSuccess: (project: Project) => void;
  onCancel: () => void;
}) {
  const mode = project ? "edit" : "create";
  const { session } = useSession();
  const { customers, status: customersStatus } = useCustomers();
  const staff = assignableStaffDirectory();
  const { submit: createProject, status: createStatus, error: createError } = useCreateProject();
  const { submit: updateProject, status: updateStatus, error: updateError } = useUpdateProject();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProjectFormValues>({
    resolver: zodResolver(projectFormSchema),
    defaultValues: {
      name: project?.name ?? "",
      location: project?.location ?? "",
      customerId: project?.customerId ?? "",
      status: project?.status ?? "planning",
      plotSizeSqft: project?.plotSizeSqft !== undefined ? String(project.plotSizeSqft) : "",
      builtUpAreaSqft: project?.builtUpAreaSqft !== undefined ? String(project.builtUpAreaSqft) : "",
      startDate: project?.startDate ?? "",
      expectedCompletionDate: project?.expectedCompletionDate ?? "",
      assignedEngineerId: project?.assignedEngineerId ?? "",
    },
  });

  const onSubmit = async (values: ProjectFormValues) => {
    if (!session) return;
    const actor = { id: session.user.id, name: session.user.name };
    if (project) {
      const patch = {
        name: values.name.trim(),
        location: values.location.trim(),
        // A locked customer is left out of the patch entirely, so it can't be changed by accident.
        ...(customerLockedReason ? {} : { customerId: values.customerId || undefined }),
        status: values.status,
        plotSizeSqft: values.plotSizeSqft ? Number(values.plotSizeSqft) : undefined,
        builtUpAreaSqft: values.builtUpAreaSqft ? Number(values.builtUpAreaSqft) : undefined,
        startDate: values.startDate || undefined,
        expectedCompletionDate: values.expectedCompletionDate || undefined,
        assignedEngineerId: values.assignedEngineerId || undefined,
      };
      const updated = await updateProject(project.id, patch, actor);
      if (updated) onSuccess(updated);
      return;
    }
    const created = await createProject(
      {
        name: values.name,
        location: values.location,
        customerId: values.customerId || undefined,
        status: values.status,
        plotSizeSqft: values.plotSizeSqft ? Number(values.plotSizeSqft) : undefined,
        builtUpAreaSqft: values.builtUpAreaSqft ? Number(values.builtUpAreaSqft) : undefined,
        startDate: values.startDate || undefined,
        expectedCompletionDate: values.expectedCompletionDate || undefined,
        assignedEngineerId: values.assignedEngineerId || undefined,
      },
      actor,
    );
    if (created) onSuccess(created);
  };

  const submitting = isSubmitting || createStatus === "loading" || updateStatus === "loading";
  const formError = mode === "edit" ? updateError : createError;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Project Name" htmlFor="project-name" required error={errors.name?.message}>
          <Input id="project-name" invalid={!!errors.name} {...register("name")} />
        </FormField>
        <FormField label="Location" htmlFor="project-location" required error={errors.location?.message} hint="City, state — e.g. &quot;Vadodara, Gujarat&quot;">
          <Input id="project-location" invalid={!!errors.location} {...register("location")} />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Customer (optional)"
          htmlFor="project-customer"
          hint={customerLockedReason ?? (customersStatus === "loading" ? "Loading customers…" : "Only existing Customers — convert a Lead first if needed.")}
        >
          <Select id="project-customer" disabled={!!customerLockedReason} {...register("customerId")}>
            <option value="">No customer yet</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Status" htmlFor="project-status">
          <Select id="project-status" {...register("status")}>
            {PROJECT_STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {PROJECT_STATUS_CONFIG[s].label}
              </option>
            ))}
          </Select>
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Plot Size (sq.ft, optional)" htmlFor="project-plot-size">
          <Input id="project-plot-size" type="number" min="0" inputMode="numeric" {...register("plotSizeSqft")} />
        </FormField>
        <FormField label="Built-up Area (sq.ft, optional)" htmlFor="project-built-up-area">
          <Input id="project-built-up-area" type="number" min="0" inputMode="numeric" {...register("builtUpAreaSqft")} />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Start Date (optional)" htmlFor="project-start-date">
          <Input id="project-start-date" type="date" {...register("startDate")} />
        </FormField>
        <FormField label="Expected Completion (optional)" htmlFor="project-expected-completion" error={errors.expectedCompletionDate?.message}>
          <Input id="project-expected-completion" type="date" invalid={!!errors.expectedCompletionDate} {...register("expectedCompletionDate")} />
        </FormField>
      </div>

      <FormField label="Assigned Engineer (optional)" htmlFor="project-engineer">
        <Select id="project-engineer" {...register("assignedEngineerId")}>
          <option value="">Unassigned</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </FormField>

      {formError && (
        <div className="flex items-center gap-2 rounded-md border border-error/30 bg-error/5 px-3 py-2 text-sm text-error">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          {formError}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {mode === "edit" ? "Save Changes" : "Create Project"}
        </Button>
      </div>
    </form>
  );
}
