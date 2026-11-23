"use client";

import * as React from "react";
import { useWatch, type Control, type FieldValues, type UseFormRegister } from "react-hook-form";
import { Select, type SelectProps } from "@/components/ui/select";
import { ACE_UOM_CONFIG, ACE_UOM_ORDER } from "@/components/ace/ace-uom-config";

/** Display labels of the predefined units, in dropdown order ("KG", "Sq.ft", "Nos.", …). */
export const UOM_LABELS: string[] = ACE_UOM_ORDER.map((k) => ACE_UOM_CONFIG[k].label);

/**
 * Maps a stored unit — an ACE code ("sq_ft"), a label ("Sq.ft") or a legacy
 * free-text value ("sq.ft", "each") — onto the dropdown's label when it is one
 * of the predefined units, otherwise returns it unchanged.
 */
export function normalizeUom(value: string | undefined | null): string {
  if (!value) return "";
  const byCode = (ACE_UOM_CONFIG as Record<string, { label: string }>)[value];
  if (byCode) return byCode.label;
  const lower = value.trim().toLowerCase();
  return UOM_LABELS.find((l) => l.toLowerCase() === lower) ?? value;
}

/**
 * Final Query #9: "Unit of Measurement is not getting reflected in a drop
 * down menu which may result in wrong entry of UOM in every transaction." Every
 * place that took a unit as free text (contract line items, requisition lines,
 * MRC lines, DPR "other" work, Schedule, Wastage) now picks from the same
 * predefined list the ACE/Stock/Store-requisition forms already used
 * (`ACE_UOM_CONFIG`). A record that already holds a value outside the list is
 * kept selectable as an extra option so editing it never blanks the field.
 */
export const UomSelect = React.forwardRef<HTMLSelectElement, SelectProps & { legacyValue?: string }>(
  ({ legacyValue, children: _children, ...props }, ref) => {
    const extra = legacyValue && !UOM_LABELS.includes(legacyValue) ? legacyValue : null;
    return (
      <Select ref={ref} {...props}>
        <option value="">Select unit…</option>
        {UOM_LABELS.map((label) => (
          <option key={label} value={label}>
            {label}
          </option>
        ))}
        {extra && <option value={extra}>{extra}</option>}
      </Select>
    );
  },
);
UomSelect.displayName = "UomSelect";

/** `UomSelect` wired to react-hook-form — watches its own field so a legacy value stays selectable. */
export function UomSelectField<T extends FieldValues>({
  control,
  register,
  name,
  ...props
}: Omit<SelectProps, "name"> & { control: Control<T>; register: UseFormRegister<T>; name: string }) {
  const current = useWatch({ control, name: name as never }) as unknown as string | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return <UomSelect legacyValue={current} {...props} {...register(name as any)} />;
}
