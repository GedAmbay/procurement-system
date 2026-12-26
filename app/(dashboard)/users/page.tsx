"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Users,
  CheckCircle2,
  Shield,
  Building2,
  UserX,
  Lock,
  KeyRound,
  Unlock,
  Clock,
} from "lucide-react";
import DataTable from "@/components/ui/data-table";
import FormModal from "@/components/ui/form-modal";
import ConfirmModal from "@/components/ui/confirm-modal";
import StatusBadge from "@/components/ui/status-badge";
import { toast } from "sonner";
import { ROLE_LABELS } from "@/lib/utils";
import { useSession } from "next-auth/react";

interface User {
  id: string;
  name: string;
  username: string;
  email?: string | null;
  role: string;
  isActive: boolean;
  mustChangePassword?: boolean;
  lockedUntil?: string | null;
  lastLoginAt?: string | null;
  officeId?: string | null;
  office?: { id?: string; name: string } | null;
  createdAt: string;
}

const ROLE_COLORS: Record<string, { bg: string; color: string }> = {
  ADMIN: { bg: "#fdf4ff", color: "#7c3aed" },
  BAC_SECRETARIAT: { bg: "#eff6ff", color: "#1d4ed8" },
  END_USER: { bg: "#f0fdf4", color: "#16a34a" },
};

export default function UsersPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const currentUserId = session?.user?.id;
  const currentUsername = session?.user?.username;

  const [showModal, setShowModal] = useState(false);
  const [editTarget, setEditTarget] = useState<User | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [offices, setOffices] = useState<{ id: string; name: string }[]>([]);

  // Confirmation Modals State
  const [toggleTarget, setToggleTarget] = useState<{ user: User; targetActive: boolean } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    fetch("/api/offices")
      .then((r) => r.json())
      .then(setOffices)
      .catch(() => {});
  }, []);

  const handleToggleStatus = async () => {
    if (!toggleTarget) return;
    const { user, targetActive } = toggleTarget;

    if (user.id === currentUserId || user.username === currentUsername) {
      toast.error("You cannot deactivate your own account");
      setToggleTarget(null);
      return;
    }

    setActionLoading(true);
    try {
      const res = await fetch(`/api/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: targetActive }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to update account status");
      }

      toast.success(
        targetActive
          ? `Account for ${user.name} has been activated`
          : `Account for ${user.name} has been made inactive`
      );
      setToggleTarget(null);
      setRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;

    if (deleteTarget.id === currentUserId || deleteTarget.username === currentUsername) {
      toast.error("You cannot delete your own account");
      setDeleteTarget(null);
      return;
    }

    setActionLoading(true);
    try {
      const res = await fetch(`/api/users/${deleteTarget.id}?permanent=true`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to delete user account");
      }

      const resData = await res.json();
      toast.success(resData.message || "User account removed");
      setDeleteTarget(null);
      setRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkDeleteUsers = async (rows: User[]) => {
    const selfSelected = rows.some(
      (r) => r.id === currentUserId || r.username === currentUsername
    );
    const deletable = rows.filter(
      (r) => r.id !== currentUserId && r.username !== currentUsername
    );

    if (selfSelected && deletable.length === 0) {
      toast.error("You cannot delete your own account");
      return;
    }

    let deletedCount = 0;
    for (const user of deletable) {
      const res = await fetch(`/api/users/${user.id}?permanent=true`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Failed to delete ${user.name}`);
      }
      deletedCount++;
    }

    if (selfSelected) {
      toast.warning(`Deleted ${deletedCount} user(s); skipped your own account`);
    } else {
      toast.success(`Deleted ${deletedCount} user account(s)`);
    }
  };

  const handleUnlockUser = async (user: User) => {
    try {
      const res = await fetch(`/api/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unlockAccount: true }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to unlock account");
      }
      toast.success(`Account ${user.username} unlocked`);
      setRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "An error occurred");
    }
  };

  const handleSubmit = async (data: Record<string, string>) => {
    if (editTarget) {
      const payload: Record<string, string | null> = {
        name: data.name,
        username: data.username,
        email: data.email || null,
        role: data.role,
        officeId: data.officeId || null,
      };
      if (data.password && data.password.trim().length > 0) {
        payload.password = data.password.trim();
      }

      const res = await fetch(`/api/users/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const e = await res.json();
        throw new Error(e.error ?? "Failed to update user");
      }
      toast.success(
        payload.password
          ? "User updated and temporary password issued (must change at next login)"
          : "User account updated successfully"
      );
    } else {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, email: data.email || null }),
      });

      if (!res.ok) {
        const e = await res.json();
        throw new Error(e.error ?? "Failed to create user");
      }
      toast.success("User account created (user must change temporary password at first login)");
    }

    setRefreshKey((k) => k + 1);
  };

  const columns = [
    {
      key: "name",
      label: "Name & Employee ID",
      width: "26%",
      sortable: true,
      render: (row: User) => {
        const isSelf = row.id === currentUserId || row.username === currentUsername;
        const isLocked = Boolean(row.lockedUntil && new Date(row.lockedUntil) > new Date());
        return (
          <Link
            href={`/users/${row.id}`}
            onClick={(e) => e.stopPropagation()}
            style={{ display: "flex", alignItems: "center", gap: "0.75rem", textDecoration: "none" }}
            className="group"
          >
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "50%",
                background: "linear-gradient(135deg, #2563eb, #7c3aed)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "white",
                fontWeight: "700",
                fontSize: "0.8125rem",
                flexShrink: 0,
                boxShadow: "0 2px 4px rgba(37, 99, 235, 0.2)",
              }}
            >
              {row.name.charAt(0).toUpperCase()}
            </div>
            <div style={{ minWidth: 0, overflow: "hidden" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.375rem", flexWrap: "wrap" }}>
                <span
                  className="group-hover:text-blue-600 group-hover:underline"
                  style={{
                    fontWeight: "600",
                    color: "#0f172a",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    transition: "color 0.15s",
                  }}
                >
                  {row.name}
                </span>
                {isSelf && (
                  <span
                    style={{
                      fontSize: "0.625rem",
                      fontWeight: 700,
                      padding: "1px 5px",
                      borderRadius: "4px",
                      backgroundColor: "#e0e7ff",
                      color: "#3730a3",
                      lineHeight: "1.2",
                    }}
                  >
                    YOU
                  </span>
                )}
                {isLocked && (
                  <span
                    title="Locked due to failed login attempts"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "2px",
                      fontSize: "0.625rem",
                      fontWeight: 700,
                      padding: "1px 5px",
                      borderRadius: "4px",
                      backgroundColor: "#fee2e2",
                      color: "#b91c1c",
                      lineHeight: "1.2",
                    }}
                  >
                    <Lock size={9} /> LOCKED
                  </span>
                )}
                {row.mustChangePassword && (
                  <span
                    title="Must change temporary password on next login"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "2px",
                      fontSize: "0.625rem",
                      fontWeight: 700,
                      padding: "1px 5px",
                      borderRadius: "4px",
                      backgroundColor: "#fef3c7",
                      color: "#92400e",
                      lineHeight: "1.2",
                    }}
                  >
                    <KeyRound size={9} /> TEMP PW
                  </span>
                )}
              </div>
              <div
                style={{
                  fontSize: "0.75rem",
                  color: "#475569",
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                ID: {row.username}
                {row.email ? (
                  <span style={{ color: "#94a3b8", fontWeight: 400 }}> • {row.email}</span>
                ) : null}
              </div>
            </div>
          </Link>
        );
      },
    },
    {
      key: "role",
      label: "Role",
      width: "17%",
      sortable: true,
      render: (row: User) => {
        const c = ROLE_COLORS[row.role] ?? { bg: "#f1f5f9", color: "#475569" };
        return (
          <span
            className="badge"
            style={{
              background: c.bg,
              color: c.color,
              whiteSpace: "nowrap",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              padding: "0.3rem 0.75rem",
              fontSize: "0.75rem",
              fontWeight: 600,
            }}
          >
            <Shield size={12} style={{ flexShrink: 0 }} />
            {ROLE_LABELS[row.role] ?? row.role}
          </span>
        );
      },
    },
    {
      key: "office",
      label: "Office",
      width: "18%",
      render: (row: User) => (
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <Building2 size={14} style={{ color: "#94a3b8", flexShrink: 0 }} />
          <span
            style={{
              fontSize: "0.875rem",
              color: row.office?.name ? "#334155" : "#94a3b8",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {row.office?.name ?? "No Office Assigned"}
          </span>
        </div>
      ),
    },
    {
      key: "isActive",
      label: "Status",
      align: "center",
      width: "9%",
      sortable: true,
      render: (row: User) => <StatusBadge status={row.isActive} />,
    },
    {
      key: "lastLoginAt",
      label: "Last Login",
      align: "center",
      width: "12%",
      sortable: true,
      render: (row: User) => (
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            fontSize: "0.8125rem",
            color: row.lastLoginAt ? "#475569" : "#94a3b8",
          }}
        >
          <Clock size={12} style={{ flexShrink: 0, opacity: 0.7 }} />
          <span>
            {row.lastLoginAt
              ? new Date(row.lastLoginAt).toLocaleDateString("en-PH", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })
              : "Never"}
          </span>
        </div>
      ),
    },
    {
      key: "createdAt",
      label: "Account Created",
      align: "center",
      width: "10%",
      sortable: true,
      render: (row: User) => (
        <span style={{ fontSize: "0.8125rem", color: "#64748b" }}>
          {new Date(row.createdAt).toLocaleDateString("en-PH", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </span>
      ),
    },
  ];

  const userFields = [
    { key: "username", label: "Employee ID / Username", required: true, placeholder: "e.g., BAC-001 or jdelacruz" },
    { key: "name", label: "Full Name", required: true, placeholder: "e.g., Maria Santos" },
    {
      key: "email",
      label: "Notification Email (Optional)",
      type: "email" as const,
      required: false,
      placeholder: "Optional — for alerts only, not used for login",
    },
    {
      key: "password",
      label: editTarget ? "Reset Password (optional)" : "Temporary Password",
      type: "password" as const,
      required: !editTarget,
      placeholder: editTarget
        ? "Leave blank to keep current password"
        : "Min 10 chars (upper, lower, number/symbol)",
    },
    {
      key: "role",
      label: "System Role",
      type: "select" as const,
      required: true,
      options: Object.entries(ROLE_LABELS).map(([v, l]) => ({ value: v, label: l })),
    },
    {
      key: "officeId",
      label: "Assigned Office",
      type: "select" as const,
      options: offices.map((o) => ({ value: o.id, label: o.name })),
    },
  ];

  return (
    <div>
      <DataTable<User>
        key={refreshKey}
        title="User Management"
        description="Manage system user accounts, temporary passwords, and role assignments (Admin only). Click a user or press the eye icon to open their full profile."
        apiPath="/api/users"
        columns={columns}
        searchPlaceholder="Search users by name, employee ID, or role..."
        filterKey="role"
        filterTabs={[
          { label: "All Roles", value: null },
          { label: "Clerk", value: "END_USER" },
        ]}
        departmentFilterKey={(row) => row.office?.name || "No Office Assigned"}
        customFilters={[
          { label: "Active", filterFn: (row) => row.isActive },
          { label: "Inactive", filterFn: (row) => !row.isActive },
          {
            label: "Locked",
            filterFn: (row) => Boolean(row.lockedUntil && new Date(row.lockedUntil) > new Date()),
          },
          { label: "Temp Password", filterFn: (row) => Boolean(row.mustChangePassword) },
        ]}
        onView={(row) => router.push(`/users/${row.id}`)}
        onRowDoubleClick={(row) => router.push(`/users/${row.id}`)}
        onAdd={() => {
          setEditTarget(null);
          setShowModal(true);
        }}
        onEdit={(row) => {
          setEditTarget(row);
          setShowModal(true);
        }}
        customActions={[
          {
            label: (row: User) => (row.isActive ? "Make Inactive" : "Make Active"),
            icon: (row: User) =>
              row.isActive ? <UserX size={16} /> : <CheckCircle2 size={16} />,
            color: (row: User) => (row.isActive ? "#d97706" : "#16a34a"),
            onClick: (row: User) => {
              if (row.id === currentUserId || row.username === currentUsername) {
                toast.error("You cannot change the active status of your own account");
                return;
              }
              setToggleTarget({ user: row, targetActive: !row.isActive });
            },
          },
          {
            label: "Unlock Account",
            icon: <Unlock size={16} />,
            color: "#dc2626",
            onClick: (row: User) => {
              const isLocked = Boolean(row.lockedUntil && new Date(row.lockedUntil) > new Date());
              if (!isLocked) {
                toast.info(`${row.username} is not currently locked`);
                return;
              }
              handleUnlockUser(row);
            },
          },
        ]}
        onDelete={async (row: User) => {
          if (row.id === currentUserId || row.username === currentUsername) {
            toast.error("You cannot delete your own account");
            return;
          }
          setDeleteTarget(row);
        }}
        onBulkDelete={handleBulkDeleteUsers}
        emptyIcon={<Users size={40} style={{ opacity: 0.3 }} />}
        emptyText="No users found"
      />

      {/* Create / Edit User Modal */}
      {showModal && (
        <FormModal
          title={editTarget ? `Edit User Account: ${editTarget.name}` : "Create New User Account"}
          fields={userFields}
          initialValues={
            editTarget
              ? {
                  username: editTarget.username,
                  name: editTarget.name,
                  email: editTarget.email || "",
                  role: editTarget.role,
                  officeId: editTarget.officeId || editTarget.office?.id || "",
                  password: "",
                }
              : {}
          }
          onClose={() => {
            setShowModal(false);
            setEditTarget(null);
          }}
          onSubmit={handleSubmit}
          submitLabel={editTarget ? "Save Changes" : "Create Account"}
        />
      )}

      {/* Confirmation Modal for Active/Inactive toggle */}
      <ConfirmModal
        isOpen={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={handleToggleStatus}
        isLoading={actionLoading}
        title={toggleTarget?.targetActive ? "Activate User Account" : "Make Account Inactive"}
        message={
          toggleTarget?.targetActive
            ? `Are you sure you want to activate the account for ${toggleTarget?.user.name}? They will be able to log in and access system functions.`
            : `Are you sure you want to deactivate the account for ${toggleTarget?.user.name}? They will be blocked from logging in until reactivated.`
        }
        confirmText={toggleTarget?.targetActive ? "Activate Account" : "Make Inactive"}
        isDestructive={!toggleTarget?.targetActive}
      />

      {/* Confirmation Modal for Deletion */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteUser}
        isLoading={actionLoading}
        title="Delete User Account"
        message={`Are you sure you want to delete ${deleteTarget?.name}'s account? If this user has created purchase requests or procurement documents, their account will be deactivated instead to preserve procurement audit records.`}
        confirmText="Delete Account"
        isDestructive={true}
      />
    </div>
  );
}
