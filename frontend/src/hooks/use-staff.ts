"use client";

import { useCallback, useEffect, useState } from "react";
import { staffAdapter, type StaffActor } from "@/lib/api/adapters/staff-adapter";
import type { CreateStaffMemberInput, StaffMember, UpdateStaffMemberInput } from "@/types/domain/staff";

type Status = "idle" | "loading" | "success" | "error";

/** Staff list — backs `/admin/staff` and any assignment picker that outgrows `assignableStaffDirectory()`. */
export function useStaffDirectory() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setError(null);
    staffAdapter
      .list()
      .then((res) => {
        if (cancelled) return;
        setStaff(res);
        setStatus("success");
      })
      .catch((e) => {
        if (cancelled) return;
        setStatus("error");
        setError(e instanceof Error ? e.message : "Could not load staff. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const refetch = useCallback(() => setReloadToken((t) => t + 1), []);

  return { status, error, staff, refetch };
}

export function useCreateStaffMember() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async (input: CreateStaffMemberInput, actor: StaffActor) => {
    setStatus("loading");
    setError(null);
    try {
      const created = await staffAdapter.create(input, actor);
      setStatus("success");
      return created;
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "Could not add this staff member. Please try again.");
      return null;
    }
  }, []);

  return { submit, status, error };
}

export function useUpdateStaffMember() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async (id: string, patch: UpdateStaffMemberInput, actor: StaffActor) => {
    setStatus("loading");
    setError(null);
    try {
      const updated = await staffAdapter.update(id, patch, actor);
      setStatus("success");
      return updated;
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "Could not save changes. Please try again.");
      return null;
    }
  }, []);

  return { submit, status, error };
}
