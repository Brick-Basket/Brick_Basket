"use client";

import Link from "next/link";
import { CustomerLink } from "@/components/customers/customer-link";
import { DataTable, type DataTableColumn } from "@/components/domain/data-table";
import { Badge } from "@/components/ui/badge";
import { PAYMENT_MODE_CONFIG } from "@/components/payments/payment-config";
import { formatINR, formatDate } from "@/lib/utils/format";
import { useVendors } from "@/hooks/use-vendors";
import { useCustomers } from "@/hooks/use-customers";
import { useProjects } from "@/hooks/use-projects";
import { useContracts } from "@/hooks/use-contracts";
import { useInvoices } from "@/hooks/use-invoices";
import { usePurchaseOrders } from "@/hooks/use-purchase-orders";
import { useSession } from "@/components/providers/auth-provider";
import { ADMIN_ROUTES, PORTAL_ROUTES } from "@/lib/constants/routes";
import type { Payment } from "@/types/domain/payment";

export function PaymentTable({
  payments,
  sortBy,
  sortDir,
  onSortChange,
  onView,
}: {
  payments: Payment[];
  sortBy?: string;
  sortDir?: "asc" | "desc";
  onSortChange: (key: string) => void;
  /** Omit (pass `undefined`) for a read-only viewer — rows become non-interactive. */
  onView?: (payment: Payment) => void;
}) {
  const { result: vendorsResult } = useVendors({});
  const allVendors = vendorsResult?.items ?? [];
  const { customers: allCustomers } = useCustomers();
  const { projects: allProjects } = useProjects();
  // Final Query #7: payments/receipts must trace back to the series document
  // they came from — a receipt to its contract (BB/State/City/Year/#####), a
  // payment to its vendor invoice and the purchase order (PO series) it was raised against.
  const { result: contractsResult } = useContracts({ pageSize: 1000 });
  const { result: invoicesResult } = useInvoices({ pageSize: 1000 });
  const { result: posResult } = usePurchaseOrders({ pageSize: 1000 });
  const { session } = useSession();
  const contractBase = session?.user.roles.includes("customer") ? PORTAL_ROUTES.contracts : ADMIN_ROUTES.contracts;
  const allContracts = contractsResult?.items ?? [];
  const allInvoices = invoicesResult?.items ?? [];
  const allPOs = posResult?.items ?? [];
  const columns: DataTableColumn<Payment>[] = [
    {
      key: "direction",
      header: "Type",
      render: (p) =>
        p.direction === "payment" ? (
          <Badge variant="error">Payment</Badge>
        ) : (
          <Badge variant="success">Receipt</Badge>
        ),
    },
    {
      key: "party",
      header: "Party",
      render: (p) => {
        if (p.direction === "payment") return allVendors.find((v) => v.id === p.vendorId)?.tradeName ?? "—";
        const customerName = allCustomers.find((c) => c.id === p.customerId)?.name;
        return customerName ? <CustomerLink customerId={p.customerId} name={customerName} /> : "—";
      },
    },
    {
      key: "project",
      header: "Project",
      hideOnMobile: true,
      render: (p) => allProjects.find((proj) => proj.id === p.projectId)?.name ?? "—",
    },
    {
      key: "tracedTo",
      header: "Traced To",
      render: (p) => {
        if (p.direction === "receipt") {
          const contract = allContracts.find((c) => c.id === p.contractId);
          if (!contract) return <span className="text-ink-muted">—</span>;
          return (
            <div>
              <Link
                href={`${contractBase}/${contract.id}`}
                onClick={(e) => e.stopPropagation()}
                className="font-medium text-ink underline-offset-2 hover:text-brand-red hover:underline"
              >
                {contract.contractNumber}
              </Link>
              <p className="text-xs text-ink-muted">Contract</p>
            </div>
          );
        }
        const invoice = allInvoices.find((i) => i.id === p.invoiceId);
        if (!invoice) return <span className="text-ink-muted">—</span>;
        const po = allPOs.find((o) => o.id === invoice.purchaseOrderId);
        return (
          <div>
            <p className="font-medium text-ink">{invoice.invoiceNumber}</p>
            {po ? (
              <Link
                href={`${ADMIN_ROUTES.purchaseOrders}/${po.id}`}
                onClick={(e) => e.stopPropagation()}
                className="text-xs text-ink-muted underline-offset-2 hover:text-brand-red hover:underline"
              >
                {po.poNumber}
              </Link>
            ) : (
              <p className="text-xs text-ink-muted">Invoice</p>
            )}
          </div>
        );
      },
    },
    {
      key: "paymentDate",
      header: "Date",
      sortKey: "paymentDate",
      render: (p) => formatDate(p.paymentDate),
    },
    {
      key: "amount",
      header: "Amount",
      sortKey: "amount",
      align: "right",
      render: (p) => formatINR(p.amount),
    },
    {
      key: "mode",
      header: "Mode",
      hideOnMobile: true,
      render: (p) => (
        <div>
          <p>{PAYMENT_MODE_CONFIG[p.mode].label}</p>
          {p.referenceNumber && <p className="text-xs text-ink-muted">{p.referenceNumber}</p>}
        </div>
      ),
    },
  ];

  return (
    <DataTable columns={columns} rows={payments} keyFor={(p) => p.id} sortBy={sortBy} sortDir={sortDir} onSortChange={onSortChange} onRowClick={onView} />
  );
}
