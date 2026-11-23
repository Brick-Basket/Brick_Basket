"use client";

import { useState } from "react";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { loadExportLookups, recordsToRows } from "@/lib/utils/export-records";
import { downloadXlsx } from "@/lib/utils/export-xlsx";

interface ExportExcelButtonProps {
  /** File name without extension; today's date is appended. */
  filename: string;
  /** Worksheet tab name. */
  sheetName?: string;
  /** Returns ALL matching records (not just the visible page) — typically `adapter.list({ ...filters, page: 1, pageSize: 100000 })`. */
  fetchRecords: () => Promise<object[]>;
  className?: string;
  size?: "md" | "sm";
}

/**
 * Final Query #10 — "all data download should be available in excel".
 * Exports the filtered list the user is looking at as a real `.xlsx` file.
 */
export function ExportExcelButton({ filename, sheetName, fetchRecords, className, size = "md" }: ExportExcelButtonProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setBusy(true);
    setError(null);
    try {
      const [records, lookups] = await Promise.all([fetchRecords(), loadExportLookups()]);
      const rows = recordsToRows(records, lookups);
      const stamp = new Date().toISOString().slice(0, 10);
      downloadXlsx(`${filename}-${stamp}`, rows, sheetName ?? filename);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not export. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-end">
      <Button type="button" variant="outline" size={size} onClick={handleClick} disabled={busy} className={className} data-testid="export-excel">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FileSpreadsheet className="h-4 w-4" aria-hidden />}
        Export to Excel
      </Button>
      {error && (
        <span role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </span>
      )}
    </span>
  );
}
