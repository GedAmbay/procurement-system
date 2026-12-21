"use client";

import { useState } from "react";
import { Building2, CheckCircle2, XCircle } from "lucide-react";
import DataTable from "@/components/ui/data-table";
import FormModal from "@/components/ui/form-modal";
import { toast } from "sonner";
import { formatCurrency } from "@/lib/utils";

interface Supplier {
  id: string;
  name: string;
  philgepsNo: string | null;
  tin: string | null;
  address: string | null;
  contactPerson: string | null;
  contactNumber: string | null;
  email: string | null;
  isActive: boolean;
}

const columns = [
  {
    key: "name",
    label: "Supplier Name",
    render: (row: Supplier) => (
      <div style={{ fontWeight: "600", color: "#0f172a" }}>{row.name}</div>
    ),
    width: "260px",
  },
  {
    key: "contactPerson",
    label: "Contact Person",
    render: (row: Supplier) => (
      <span style={{ fontSize: "0.875rem", color: "#334155" }}>{row.contactPerson || "—"}</span>
    ),
    width: "180px",
  },
  {
    key: "contactDetails",
    label: "Contact Details",
    render: (row: Supplier) => (
      <div>
        {row.contactNumber && (
          <div style={{ fontSize: "0.8125rem", color: "#334155", fontFamily: "monospace" }}>
            {row.contactNumber}
          </div>
        )}
        {row.email && (
          <div style={{ fontSize: "0.75rem", color: "#64748b" }}>{row.email}</div>
        )}
        {!row.contactNumber && !row.email && (
          <span style={{ fontSize: "0.8125rem", color: "#94a3b8" }}>—</span>
        )}
      </div>
    ),
    width: "220px",
  },
  {
    key: "address",
    label: "Address",
    render: (row: Supplier) => <span style={{ fontSize: "0.8125rem", color: "#64748b" }}>{row.address ?? "—"}</span>,
  },
];

const supplierFields = [
  { key: "name", label: "Supplier / Company Name", required: true, },
  { key: "address", label: "Business Address", type: "textarea" as const, placeholder: "Street, City, Province", rows: 2 },
  { key: "contactPerson", label: "Contact Person", placeholder: "Full name" },
  { key: "contactNumber", label: "Contact Number", placeholder: "e.g., 09171234567", halfWidth: true },
  { key: "email", label: "Email Address", type: "email" as const, placeholder: "supplier@example.com", halfWidth: true },
];

export default function SuppliersPage() {
  const [showModal, setShowModal] = useState(false);
  const [editTarget, setEditTarget] = useState<Supplier | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const handleAdd = () => { setEditTarget(null); setShowModal(true); };
  const handleEdit = (row: Supplier) => { setEditTarget(row); setShowModal(true); };

  const handleSubmit = async (data: Record<string, string>) => {
    if (editTarget) {
      const res = await fetch(`/api/suppliers/${editTarget.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to update supplier");
      toast.success("Supplier updated successfully");
    } else {
      const res = await fetch("/api/suppliers", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to create supplier");
      toast.success("Supplier added successfully");
    }
    setRefreshKey((k) => k + 1);
  };

  const handleDelete = async (row: Supplier) => {
    const res = await fetch(`/api/suppliers/${row.id}`, { method: "DELETE" });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error ?? "Failed to delete supplier");
    }
  };

  return (
    <div>
      <DataTable<Supplier>
        key={refreshKey}
        title="Suppliers Registry"
        description="Manage accredited suppliers and vendors for procurement canvassing"
        apiPath="/api/suppliers"
        columns={columns}
        searchPlaceholder="Search..."
        onAdd={handleAdd}
        onEdit={handleEdit}
        onDelete={handleDelete}
        emptyIcon={<Building2 size={40} style={{ opacity: 0.3 }} />}
        emptyText="No suppliers registered yet"
      />

      {showModal && (
        <FormModal
          title={editTarget ? "Edit Supplier" : "Add New Supplier"}
          fields={supplierFields}
          initialValues={editTarget ?? {}}
          onClose={() => setShowModal(false)}
          onSubmit={handleSubmit}
          submitLabel={editTarget ? "Update Supplier" : "Add Supplier"}
        />
      )}
    </div>
  );
}
