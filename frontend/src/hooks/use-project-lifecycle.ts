"use client";

import { useCallback, useEffect, useState } from "react";
import type { ProjectActor } from "@/lib/api/adapters/projects-adapter";
import { deleteProjectIfUnlinked, getProjectLinks, type ProjectLinkSummary } from "@/lib/api/adapters/project-lifecycle";

type Status = "idle" | "loading" | "success" | "error";

/*
 * Kept apart from `use-projects.ts`: these two pull in ~20 adapters (to ask
 * "what is still linked to this project?"), and `use-projects.ts` is imported
 * by dozens of screens that only need the project list.
 */

/** Permanently delete a project — refused (with a readable message) when any record is still linked to it. */
export function useDeleteProject() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async (id: string, actor: ProjectActor) => {
    setStatus("loading");
    setError(null);
    try {
      await deleteProjectIfUnlinked(id, actor);
      setStatus("success");
      return true;
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "Could not delete the project. Please try again.");
      return false;
    }
  }, []);

  return { submit, status, error };
}

/**
 * What is still linked to this project (contracts, payments, POs, …) —
 * drives the locked Customer field in Edit Project and the Delete dialog.
 * `null` while it is still loading, so callers can keep things locked
 * until the answer is known.
 */
export function useProjectLinks(projectId: string | null) {
  const [links, setLinks] = useState<ProjectLinkSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!projectId) {
      setLinks(null);
      return;
    }
    let cancelled = false;
    setLinks(null);
    setError(null);
    getProjectLinks(projectId)
      .then((res) => {
        if (!cancelled) setLinks(res);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not check what is linked to this project.");
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, reloadToken]);

  const refetch = useCallback(() => setReloadToken((t) => t + 1), []);

  return { links, error, refetch };
}
