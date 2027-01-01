"use client";

import { useCallback, useEffect, useState } from "react";
import { loadBankCashLedger, type BankCashLedgerData } from "@/lib/api/adapters/bank-cash-ledger-adapter";
import { cashBalanceAdapter, type CashBalanceActor } from "@/lib/api/adapters/cash-balance-adapter";
import type { CreateCashBalanceInput } from "@/types/domain/cash-balance";

type Status = "idle" | "loading" | "success" | "error";

/** Merged ledger (manual entries + linked payments/receipts) and cash additions for `/admin/finance/bank-cash`. */
export function useBankCashLedger() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<BankCashLedgerData | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // Keep the previous data on screen while a refetch is in flight — no skeleton flash after adding an entry.
    setStatus((s) => (s === "success" ? s : "loading"));
    setError(null);
    loadBankCashLedger()
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setStatus("success");
      })
      .catch((e) => {
        if (cancelled) return;
        setStatus("error");
        setError(e instanceof Error ? e.message : "Could not load bank & cash entries. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const refetch = useCallback(() => setReloadToken((t) => t + 1), []);
  return { status, error, data, refetch };
}

export function useAddCashBalance() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const submit = useCallback(async (input: CreateCashBalanceInput, actor: CashBalanceActor) => {
    setStatus("loading");
    setError(null);
    try {
      const r = await cashBalanceAdapter.create(input, actor);
      setStatus("success");
      return r;
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      return null;
    }
  }, []);
  return { submit, status, error };
}
