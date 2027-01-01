"use client";

import * as React from "react";
import { Input, type InputProps } from "@/components/ui/input";
import { formatIndianPhone, isPrefixOnly } from "@/lib/utils/phone";

/**
 * Drop-in replacement for `<Input>` on every phone field. The "+91 " country
 * code appears automatically as soon as the field is focused or typed into,
 * digits are grouped as "+91 98765 43210", and pasted variants
 * (9876543210, 919876543210, +91-98765-43210, 09876543210) are normalised.
 * Left empty it stays empty on blur (so optional fields remain optional).
 *
 * Works with react-hook-form's `register()` (uncontrolled) and with plain
 * controlled `value`/`onChange`: the normalised text is written back onto the
 * event target before the caller's `onChange` reads it.
 */
export const PhoneInput = React.forwardRef<HTMLInputElement, InputProps>(
  ({ onChange, onFocus, onBlur, ...props }, ref) => {
    function emit(target: HTMLInputElement, next: string, handler?: InputProps["onChange"]) {
      if (target.value !== next) target.value = next;
      handler?.({ target, currentTarget: target, type: "change" } as unknown as React.ChangeEvent<HTMLInputElement>);
    }

    return (
      <Input
        ref={ref}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="+91 98765 43210"
        {...props}
        onFocus={(e) => {
          if (!e.target.value) emit(e.target, formatIndianPhone(""), onChange);
          onFocus?.(e);
        }}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw !== "") e.target.value = formatIndianPhone(raw);
          onChange?.(e);
        }}
        onBlur={(e) => {
          if (isPrefixOnly(e.target.value)) emit(e.target, "", onChange);
          else if (e.target.value !== formatIndianPhone(e.target.value)) emit(e.target, formatIndianPhone(e.target.value), onChange);
          onBlur?.(e);
        }}
      />
    );
  },
);
PhoneInput.displayName = "PhoneInput";
