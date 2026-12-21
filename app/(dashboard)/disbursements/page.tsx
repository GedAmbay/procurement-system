"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ReceiptText,
  Eye,
  FolderOpen,
} from "lucide-react";
import DataTable, { Column } from "@/components/ui/data-table";
import ModifiedDateCell from "@/components/ui/modified-date-cell";
import FormModal from "@/components/ui/form-modal";
import StatusBadge from "@/components/ui/status-badge";
import { toast } from "sonner";
import { formatCurrency } from "@/lib/utils";
import { DV_TYPE_CONFIGS, DV_TYPE_LIST, normalizeDvType } from "@/lib/dv-tax";

interface DisbursementRow {
  id: string;
  isActive?: boolean;
  dvNumber?: string | null;
  obrNumber?: string | null;
  dvType: string;
  payee: string;
  explanation?: string | null;
  grossAmount: number;
  netAmount: number;
  status: string;
  poId: string;
  lastModifiedBy?: string | null;
  createdAt: string;
  updatedAt?: string;
  obr?: {
    id: string;
    obrNumber?: string | null;
    amount: number;
  } | null;
  po?: {
    id: string;
    poNumber?: string | null;
    orderType?: string | null;
    supplier?: { name: string } | null;
    prId?: string | null;
    pr?: { id?: string; purpose?: string | null; office?: { name: string } | null } | null;
    abstract?: {
      purpose?: string | null;
      rfq?: {
        prId?: string;
        pr?: { id?: string; purpose?: string | null; office?: { name: string } | null } | null;
      } | null;
    } | null;
  } | null;
}

export default function DisbursementsPage() {
  const router = useRouter();
  const [refreshKey, setRefreshKey] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [pos, setPos] = useState<any[]>([]);

  const openAddModal = async () => {
    try {
      const res = await fetch("/api/purchase-orders");
      if (!res.ok) throw new Error();
      const data = await res.json();
      setPos(Array.isArray(data) ? data : []);
      setShowModal(true);
    } catch {
      toast.error("Failed to fetch Purchase Orders");
    }
  };

  const handleCreate = async (data: Record<string, string>) => {
    try {
      const res = await fetch("/api/disbursements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          poId: data.poId,
          dvType: data.dvType,
          modeOfPayment: data.modeOfPayment || "CHECK",
          dvNumber: data.dvNumber || undefined,
          obrNumber: data.obrNumber || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create DV | OBR");
      }
      const created = await res.json();
      toast.success("DV | OBR created successfully");
      setShowModal(false);
      setRefreshKey((k) => k + 1);
      router.push(`/disbursements/${created.id}`);
    } catch (err: any) {
      toast.error(err.message || "Error creating DV | OBR");
    }
  };

  const columns: Column<DisbursementRow>[] = [
    {
      key: "poNumber",
      label: "PO / JO No.",
      width: "13%",
      render: (row: DisbursementRow) =>
        row.po?.poNumber ? (
          <Link
            href={`/purchase-orders/${row.poId}`}
            className="inline-flex items-center font-bold font-mono text-sm text-slate-900 hover:text-blue-600 hover:underline whitespace-nowrap"
            style={{ fontWeight: 700 }}
          >
            {row.po.poNumber}
          </Link>
        ) : (
          <span className="text-xs italic text-slate-400">No. not yet assigned</span>
        ),
    },
    {
      key: "particulars",
      label: "Particulars",
      width: "28%",
      render: (row: DisbursementRow) => {
        const purpose =
          row.po?.pr?.purpose ||
          row.po?.abstract?.rfq?.pr?.purpose ||
          row.po?.abstract?.purpose ||
          row.explanation ||
          "—";
        return (
          <Link
            href={`/disbursements/${row.id}`}
            className="block text-xs text-slate-700 hover:text-blue-600 line-clamp-2"
            title={purpose}
          >
            {purpose}
          </Link>
        );
      },
    },
    {
      key: "payee",
      label: "Payee",
      width: "18%",
      render: (row: DisbursementRow) => (
        <div className="font-semibold text-slate-800 text-xs truncate">
          {row.payee || row.po?.supplier?.name || "—"}
        </div>
      ),
    },
    {
      key: "dvType",
      label: "VAT / Tax Type",
      width: "13%",
      render: (row: DisbursementRow) => {
        const cfg = DV_TYPE_CONFIGS[normalizeDvType(row.dvType)];
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
            {cfg.shortLabel}
          </span>
        );
      },
    },
    {
      key: "netAmount",
      label: "Gross / Net",
      width: "13%",
      render: (row: DisbursementRow) => (
        <div className="text-left tabular-nums">
          <div className="text-xs font-bold text-slate-800">
            {formatCurrency(row.netAmount)}
          </div>
          <div className="text-[10px] text-slate-500">
            Gross: {formatCurrency(row.grossAmount)}
          </div>
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      width: "9%",
      render: (row: DisbursementRow) => <StatusBadge status={row.status} />,
    },
    {
      key: "updatedAt",
      label: "Modified",
      width: "12%",
      render: (row: DisbursementRow) => (
        <ModifiedDateCell
          date={row.updatedAt || row.createdAt}
          modifiedBy={row.lastModifiedBy}
        />
      ),
    },
  ];

  const handleDelete = async (row: DisbursementRow) => {
    const res = await fetch(`/api/disbursements/${row.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Failed to delete DV & OBR");
    }
    setRefreshKey((k) => k + 1);
  };

  const handleBulkDelete = async (rows: DisbursementRow[]) => {
    await Promise.all(
      rows.map(async (row) => {
        const res = await fetch(`/api/disbursements/${row.id}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Failed to delete selected DV & OBR");
        }
      })
    );
    setRefreshKey((k) => k + 1);
  };

  return (
    <div className="space-y-6">
      <DataTable<DisbursementRow>
        key={refreshKey}
        title="Disbursement Vouchers & Obligation Requests"
        description="Create and manage paired DV (Annex B) and OBR documents for POs and Job Orders."
        apiPath="/api/disbursements"
        columns={columns}
        searchPlaceholder="Search..."
        onAdd={openAddModal}
        addLabel="Create DV | OBR"
        onEdit={(row) => router.push(`/disbursements/${row.id}`)}
        editLabel="Open Editor"
        onRowDoubleClick={(row) => router.push(`/disbursements/${row.id}`)}
        onDelete={handleDelete}
        onBulkDelete={handleBulkDelete}
        deleteModalTitle="Delete DV & OBR?"
        deleteModalMessage="This will permanently delete both the Disbursement Voucher and its paired Obligation Request."
        deleteConfirmText="Delete"
        deleteSuccessToast="DV & OBR deleted successfully"
        customActions={[
          {
            label: "DV",
            icon: <Eye size={13} />,
            onClick: (row) => router.push(`/disbursements/${row.id}`),
          },
          {
            label: "OBR",
            icon: <ReceiptText size={13} />,
            onClick: (row) => router.push(`/disbursements/${row.id}?doc=OBR`),
          },
          {
            label: "Folder",
            icon: <FolderOpen size={13} />,
            onClick: (row) => {
              const prId =
                row.po?.prId ||
                row.po?.pr?.id ||
                row.po?.abstract?.rfq?.prId ||
                row.po?.abstract?.rfq?.pr?.id;
              if (prId) {
                router.push(`/procurement-folders/${prId}`);
              } else {
                toast.info("No linked Purchase Request folder for this PO.");
              }
            },
          },
        ]}
        emptyText="No Disbursement Vouchers or Obligation Requests yet. Click 'Create DV | OBR' to generate a paired payment document from a PO or JO."
      />

      {showModal && (
        <FormModal
          title="Create Paired DV | OBR"
          onClose={() => setShowModal(false)}
          onSubmit={handleCreate}
          submitLabel="Create DV | OBR"
          showCancel
          fields={[
            {
              key: "poId",
              label: "Purchase Order / Job Order",
              type: "select",
              required: true,
              options: pos.map((po) => ({
                value: po.id,
                label: `${po.poNumber || "Draft PO"} — ${po.supplier?.name || "No Supplier"} (${formatCurrency(po.totalAmount || 0)})`,
              })),
            },
            {
              key: "dvType",
              label: "DV Tax / VAT Type",
              type: "select",
              required: true,
              defaultValue: "GOODS_VAT",
              options: DV_TYPE_LIST.map((t) => ({
                value: t.key,
                label: t.label,
              })),
            },
            {
              key: "modeOfPayment",
              label: "Mode of Payment",
              type: "select",
              defaultValue: "CHECK",
              options: [
                { value: "CHECK", label: "Check" },
                { value: "CASH", label: "Cash" },
                { value: "OTHERS", label: "Others" },
              ],
            },
            {
              key: "dvNumber",
              label: "DV Number (Optional)",
              type: "text",
              placeholder: "e.g., 2026-01-001",
              halfWidth: true,
            },
            {
              key: "obrNumber",
              label: "OBR Number (Optional)",
              type: "text",
              placeholder: "e.g., 2026-01-001",
              halfWidth: true,
            },
          ]}
        />
      )}
    </div>
  );
}
