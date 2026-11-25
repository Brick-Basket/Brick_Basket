"use client";

import { useEffect, useState } from "react";
import { hasPortalLogin } from "@/lib/auth/customer-identity";

/** `true`/`false` once known, `null` until the client has checked (localStorage is client-only). */
export function usePortalLogin(email: string | undefined): boolean | null {
  const [value, setValue] = useState<boolean | null>(null);
  useEffect(() => {
    setValue(email ? hasPortalLogin(email) : null);
  }, [email]);
  return value;
}
