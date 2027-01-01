"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { FormField } from "@/components/ui/form-field";
import { useSession } from "@/components/providers/auth-provider";
import { useCreateACEItem, useUpdateACEItem } from "@/hooks/use-ace";
import { useProjects } from "@/hooks/use-projects";
import { useProjectContext } from "@/components/providers/project-provider";
import { CONTRACT_CATEGORY_CONFIG, CONTRACT_CATEGORY_ORDER } from "@/components/contracts/contract-category-config";
import { ACE_UOM_CONFIG, ACE_UOM_ORDER } from "@/components/ace/ace-uom-config";
import { ACE_NATURE_CONFIG, ACE_NATURE_ORDER, getAceNature } from "@/components/ace/ace-nature";
import { formatINR } from "@/lib/utils/format";
import type { ACEItem } from "@/types/domain/ace-item";

const aceFormSchema = z.object({
  projectId: z.string().min(1, "Select a project"),
  category: z.enum(["all", "civil", "electrical", "plumbing_sanitary", "mechanical", "finishing", "labour", "design_consultancy", "earthwork", "rcc", "masonry", "plaster", "flooring", "painting", "waterproofing", "joinery", "external_works", "other"]),
  nature: z.enum(["supply", "service"]),
  itemDescription: z.string().min(2, "Add an item description"),
  uom: z.enum(["kg", "sq_ft", "nos", "meter", "mt", "sq_mt", "bag_50kg", "cu_ft", "cu_m", "litre", "nos_1000"]),
  rate: z.coerce.number().nonnegative("Rate can't be negative"),
  quantity: z.coerce.number().nonnegative("Quantity can't be negative"),
  notes: z.string().optional(),
});

type ACEFormValues = z.infer<typeof aceFormSchema>;

/**
 * Create/edit form for the ACE module, embedded in a Dialog. `projectId`
 * is only editable in `"create"` mode — a rate sheet's project
 * association doesn't change afterward.
 *
 * Document 2 correction: UOM is now a predefined dropdown (previously
 * free text) — see `ACE_UOM_ORDER`/`ACE_UOM_CONFIG` in
 * `src/components/ace/ace-uom-config.ts`.
 */
export function ACEForm({
  mode,
  item,
  onCancel,
  onSuccess,
}: {
  mode: "create" | "edit";
  item?: ACEItem;
  onCancel: () => void;
  onSuccess: (item: ACEItem) => void;
}) {
  const { session } = useSession();
  const { projects } = useProjects();
  // Final Query #6: the project is chosen once (top bar) — new records default to it and cannot be filed against another.
  const { selected: selectedProject } = useProjectContext();
  const { submit: createItem, status: createStatus, error: createError } = useCreateACEItem();
  const { submit: updateItem, status: updateStatus, error: updateError } = useUpdateACEItem();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ACEFormValues>({
    resolver: zodResolver(aceFormSchema),
    defaultValues: {
      projectId: item?.projectId ?? selectedProject?.id ?? "",
      category: item?.category ?? "civil",
      nature: item ? getAceNature(item) : "supply",
      itemDescription: item?.itemDescription ?? "",
      uom: item?.uom ?? "kg",
      rate: item?.rate ?? 0,
      quantity: item?.quantity ?? 0,
      notes: item?.notes ?? "",
    },
  });

  const onSubmit = async (values: ACEFormValues) => {
    if (!session) return;
    const actor = { id: session.user.id, name: session.user.name };

    if (mode === "create") {
      const created = await createItem(values, actor);
      if (created) onSuccess(created);
      return;
    }

    if (!item) return;
    const updated = await updateItem(item.id, { category: values.category, nature: values.nature, itemDescription: values.itemDescription, uom: values.uom, rate: values.rate, quantity: values.quantity, notes: values.notes }, actor);
    if (updated) onSuccess(updated);
  };

  const submitting = isSubmitting || createStatus === "loading" || updateStatus === "loading";
  const submitError = mode === "create" ? createError : updateError;
  // Live "Amount" preview below — watched rather than read once, so it
  // updates on every keystroke in Rate/Quantity/UOM.
  const watchedUom = watch("uom");
  const watchedRate = watch("rate");
  const watchedQuantity = watch("quantity");

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Project" htmlFor="ace-project" required error={errors.projectId?.message} hint={mode === "edit" ? "Can't be changed after creation." : undefined}>
          <Select id="ace-project" disabled={mode === "edit"} invalid={!!errors.projectId} {...register("projectId")}>
            {!(selectedProject && mode !== "edit") && <option value="">Select a project…</option>}
            {(selectedProject && mode !== "edit" ? projects.filter((q) => q.id === selectedProject.id) : projects).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Category" htmlFor="ace-category" required>
          <Select id="ace-category" {...register("category")}>
            {CONTRACT_CATEGORY_ORDER.map((cat) => (
              <option key={cat} value={cat}>
                {CONTRACT_CATEGORY_CONFIG[cat].label}
              </option>
            ))}
          </Select>
        </FormField>
      </div>

      <FormField label="Supply or Service" htmlFor="ace-nature" required hint="Decides whether this line counts toward Supply or Service planned on the dashboard.">
        <Select id="ace-nature" {...register("nature")}>
          {ACE_NATURE_ORDER.map((n) => (
            <option key={n} value={n}>
              {ACE_NATURE_CONFIG[n].label}
            </option>
          ))}
        </Select>
      </FormField>

      <FormField label="Item Description" htmlFor="ace-description" required error={errors.itemDescription?.message}>
        <Input id="ace-description" invalid={!!errors.itemDescription} {...register("itemDescription")} />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="UOM" htmlFor="ace-uom" required error={errors.uom?.message}>
          <Select id="ace-uom" invalid={!!errors.uom} {...register("uom")}>
            {ACE_UOM_ORDER.map((u) => (
              <option key={u} value={u}>
                {ACE_UOM_CONFIG[u].label}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Rate (₹)" htmlFor="ace-rate" required error={errors.rate?.message}>
          <Input id="ace-rate" type="number" step="any" invalid={!!errors.rate} {...register("rate")} />
        </FormField>
      </div>

      {/*
        FRONTEND FIX (quantity + amount, per direct stakeholder request —
        see ace-item.ts's `quantity` field comment and docs/CHANGELOG.md):
        a third numeric field alongside Rate so this screen can show each
        line's estimated total (`rate * quantity`), not just its per-unit
        rate. Kept on its own row rather than crammed into the Rate grid
        above so the "₹X per {uom}" live preview below has room.
      */}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={`Quantity (${ACE_UOM_CONFIG[watchedUom].label})`} htmlFor="ace-quantity" required error={errors.quantity?.message}>
          <Input id="ace-quantity" type="number" step="any" invalid={!!errors.quantity} {...register("quantity")} />
        </FormField>
        <FormField label="Amount" htmlFor="ace-amount" hint="Rate × Quantity, calculated automatically.">
          <div id="ace-amount" className="flex h-10 items-center rounded-md border border-border bg-surface-muted px-3 text-sm font-medium text-ink">
            {formatINR((Number(watchedRate) || 0) * (Number(watchedQuantity) || 0))}
          </div>
        </FormField>
      </div>

      <FormField label="Notes (optional)" htmlFor="ace-notes" hint="E.g. a reference brand this rate assumes.">
        <Textarea id="ace-notes" {...register("notes")} />
      </FormField>

      {submitError && (
        <div className="flex items-center gap-2 rounded-md border border-error/30 bg-error/5 px-3 py-2 text-sm text-error">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          {submitError}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {mode === "create" ? "Add Rate" : "Save Changes"}
        </Button>
      </div>
    </form>
  );
}
