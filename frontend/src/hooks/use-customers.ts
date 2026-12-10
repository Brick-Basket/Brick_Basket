"use client";

import { useCallback, useEffect, useState } from "react";
import {
  customersAdapter,
  type CustomerActor,
  type CustomerListParams,
  type CustomerListResult,
} from "@/lib/api/adapters/customers-adapter";
import type { Customer, CreateCustomerInput, UpdateCustomerInput } from "@/types/domain/customer";

type Status = "idle" | "loading" | "success" | "error";

/** Customer list — used by the `/admin/customers` list page and `ContractForm`'s picker. */
export function useCustomers() {
  const [status, setStatus] = useState<Status>("idle");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [reloadToken, setReloadToken] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setError(null);
    customersAdapter
      .list()
      .then((res) => {
        if (cancelled) return;
        setCustomers(res);
        setStatus("success");
      })
      .catch((e) => {
        if (cancelled) return;
        setStatus("error");
        setError(e instanceof Error ? e.message : "Could not load customers. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const refetch = useCallback(() => setReloadToken((t) => t + 1), []);

  return { status, error, customers, refetch };
}

/**
 * One server-shaped page of customers for `/admin/customers` (search/source
 * filter, sort, pagination all resolved by the adapter). `status` is
 * "loading" only until the first page arrives; later param changes keep the
 * previous page visible (`isFetching` flags the in-flight refresh) so typing
 * in the search box doesn't flash a skeleton on every keystroke.
 */
export function useCustomersPage(params: CustomerListParams) {
  const [status, setStatus] = useState<Status>("idle");
  const [isFetching, setIsFetching] = useState(false);
  const [result, setResult] = useState<CustomerListResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const { search, source, sortBy, sortDir, page, pageSize } = params;

  useEffect(() => {
    let cancelled = false;
    setIsFetching(true);
    setError(null);
    customersAdapter
      .listPaged({ search, source, sortBy, sortDir, page, pageSize })
      .then((res) => {
        if (cancelled) return;
        setResult(res);
        setStatus("success");
        setIsFetching(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setStatus("error");
        setIsFetching(false);
        setError(e instanceof Error ? e.message : "Could not load customers. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [search, source, sortBy, sortDir, page, pageSize, reloadToken]);

  // Report "loading" (skeleton) only before the first result exists.
  const effectiveStatus: Status = result === null && status !== "error" ? "loading" : status;
  const refetch = useCallback(() => setReloadToken((t) => t + 1), []);

  return { status: effectiveStatus, isFetching, error, result, refetch };
}

/** Single-customer lookup (by id), for the Customer detail page. */
export function useCustomer(id: string | null) {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!id) {
      setCustomer(null);
      setStatus("idle");
      return;
    }
    let cancelled = false;
    setStatus("loading");
    setError(null);
    customersAdapter
      .get(id)
      .then((res) => {
        if (cancelled) return;
        setCustomer(res);
        setStatus("success");
      })
      .catch((e) => {
        if (cancelled) return;
        setStatus("error");
        setError(e instanceof Error ? e.message : "Could not load this customer. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [id, reloadToken]);

  const refetch = useCallback(() => setReloadToken((t) => t + 1), []);

  return { status, error, customer, refetch };
}

function useMutation<Args extends unknown[], Result>(fn: (...args: Args) => Promise<Result>) {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(
    async (...args: Args) => {
      setStatus("loading");
      setError(null);
      try {
        const result = await fn(...args);
        setStatus("success");
        return result;
      } catch (e) {
        setStatus("error");
        setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
        return null;
      }
    },
    // fn is a stable module-level adapter method reference in every caller below
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return { submit, status, error };
}

export function useCreateCustomer() {
  return useMutation((input: CreateCustomerInput, actor: CustomerActor) => customersAdapter.create(input, actor));
}

export function useUpdateCustomer() {
  return useMutation((id: string, patch: UpdateCustomerInput, actor: CustomerActor) => customersAdapter.update(id, patch, actor));
}
