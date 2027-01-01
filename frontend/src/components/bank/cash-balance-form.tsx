"use client";

import { todayLocalIso } from "@/lib/utils/format";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { useSession } from "@/components/providers/auth-provider";
import { useAddCashBalance } from "@/hooks/use-bank-cash-ledger";
import type { CashBalanceEntry } from "@/types/domain/cash-balance";

const schema = z.object({
  date: z.string().min(1, "Pick a date"),
  amount: z.coerce.number().positive("Enter a value greater than zero"),
  source: z.string().min(1, "Add the source of the money"),
  notes: z.string().optional(),
});
type Values = z.infer<typeof schema>;

/** "Add Cash Balance" — the owner's three fields: date, value and source of money. */
export function CashBalanceForm({ onCancel, onSuccess }: { onCancel: () => void; onSuccess: (entry: CashBalanceEntry) => void }) {
  const { session } = useSession();
  const { submit, status, error } = useAddCashBalance();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { date: todayLocalIso(), amount: undefined as unknown as number, source: "", notes: "" },
  });

  const onSubmit = async (v: Values) => {
    if (!session) return;
    const created = await submit({ date: v.date, amount: v.amount, source: v.source, notes: v.notes || undefined }, { id: session.user.id, name: session.user.name });
    if (created) onSuccess(created);
  };
  const submitting = isSubmitting || status === "loading";

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Date" htmlFor="cash-date" required error={errors.date?.message}>
          <Input id="cash-date" type="date" invalid={!!errors.date} {...register("date")} />
        </FormField>
        <FormField label="Value (₹)" htmlFor="cash-amount" required error={errors.amount?.message}>
          <Input id="cash-amount" type="number" step="any" invalid={!!errors.amount} {...register("amount")} />
        </FormField>
      </div>
      <FormField label="Source of Money" htmlFor="cash-source" required error={errors.source?.message} hint="E.g. Owner capital, Bank withdrawal, Cash received on site.">
        <Input id="cash-source" invalid={!!errors.source} {...register("source")} />
      </FormField>
      <FormField label="Notes (optional)" htmlFor="cash-notes">
        <Textarea id="cash-notes" {...register("notes")} />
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
          Add Cash
        </Button>
      </div>
    </form>
  );
}
