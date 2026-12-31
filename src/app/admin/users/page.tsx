"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Eye,
  KeyRound,
  Power,
  ShieldAlert,
  Trash2,
  UserCog,
} from "lucide-react";
import { Pagination } from "@/components/admin/pagination";
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Modal,
  SearchInput,
  Select,
  SortableTh,
  Spinner,
  StatusBadge,
  tdClass,
  thClass,
} from "@/components/ui";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import {
  deleteAdminUser,
  getAdminUserDetails,
  getAdminUsers,
  initiateAdminUserPasswordReset,
  updateAdminUserStatus,
  type AdminUserDetailRecord,
  type AdminUserRecord,
  type PagedResponse,
} from "@/services/admin-api";

const PAGE_SIZE = 20;

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function roleBadgeTone(role: AdminUserRecord["role"]): "brand" | "sky" | "violet" {
  if (role === "advisor") return "sky";
  if (role === "admin") return "violet";
  return "brand";
}

function roleLabel(role: AdminUserRecord["role"]): string {
  if (role === "advisor") return "Advisor";
  if (role === "admin") return "Administrator";
  return "Student";
}

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "student" | "advisor" | "admin">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [result, setResult] = useState<PagedResponse<AdminUserRecord> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Account details modal
  const [detailTarget, setDetailTarget] = useState<AdminUserRecord | null>(null);
  const [detailData, setDetailData] = useState<AdminUserDetailRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Password reset confirmation
  const [resetTarget, setResetTarget] = useState<AdminUserRecord | null>(null);
  const [resetBusy, setResetBusy] = useState(false);

  // Deactivate / Reactivate confirmation
  const [statusTarget, setStatusTarget] = useState<AdminUserRecord | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

  // Safe deletion modal
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRecord | null>(null);
  const [deleteDetail, setDeleteDetail] = useState<AdminUserDetailRecord | null>(null);
  const [deleteCheckLoading, setDeleteCheckLoading] = useState(false);
  const [deleteCheckError, setDeleteCheckError] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;

    const loadUsers = async () => {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      setError(null);
      try {
        const response = await getAdminUsers({
          page,
          pageSize: PAGE_SIZE,
          search: debouncedSearch || undefined,
          role: roleFilter === "all" ? undefined : roleFilter,
          isActive: statusFilter === "all" ? undefined : statusFilter === "active",
          sortDir,
        });
        if (active) setResult(response);
      } catch (err: unknown) {
        if (active) setError(err instanceof Error ? err.message : "Could not load user accounts.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadUsers();

    return () => {
      active = false;
    };
  }, [page, debouncedSearch, roleFilter, statusFilter, sortDir, reloadKey]);

  const rows = result?.items ?? [];

  const openDetails = async (record: AdminUserRecord) => {
    setDetailTarget(record);
    setDetailData(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const details = await getAdminUserDetails(record.userId);
      setDetailData(details);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Could not load account details.");
    } finally {
      setDetailLoading(false);
    }
  };

  const openDeleteDialog = async (record: AdminUserRecord) => {
    setDeleteTarget(record);
    setDeleteDetail(null);
    setDeleteCheckError(null);
    setDeleteCheckLoading(true);
    try {
      const details = await getAdminUserDetails(record.userId);
      setDeleteDetail(details);
    } catch (err) {
      setDeleteCheckError(err instanceof Error ? err.message : "Could not verify associated academic records.");
    } finally {
      setDeleteCheckLoading(false);
    }
  };

  const handleConfirmPasswordReset = async () => {
    if (!resetTarget) return;
    setResetBusy(true);
    try {
      const res = await initiateAdminUserPasswordReset(resetTarget.userId);
      toast("success", "Password reset initiated", res.message);
      setResetTarget(null);
    } catch (err) {
      toast("error", "Could not initiate password reset", err instanceof Error ? err.message : undefined);
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!statusTarget) return;
    const nextActive = !statusTarget.isActive;
    setStatusBusy(true);
    try {
      await updateAdminUserStatus(statusTarget.userId, nextActive);
      toast(
        nextActive ? "success" : "info",
        nextActive ? "Account reactivated" : "Account deactivated",
        `${statusTarget.fullName} is now ${nextActive ? "active" : "inactive"}.`,
      );
      setStatusTarget(null);
      if (detailTarget?.userId === statusTarget.userId) {
        setDetailTarget(null);
      }
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast("error", "Could not update account status", err instanceof Error ? err.message : undefined);
    } finally {
      setStatusBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await deleteAdminUser(deleteTarget.userId);
      toast("info", "Account removed", `${deleteTarget.fullName} has been permanently removed.`);
      setDeleteTarget(null);
      setDetailTarget(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast("error", "Could not remove account", err instanceof Error ? err.message : undefined);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleSwitchToDeactivate = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    setStatusTarget(target);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">User Management</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Manage registered student and advisor accounts, access status, and password resets.
          </p>
        </div>
        <div className="text-sm text-ink-soft">
          {result ? `${result.totalCount} account${result.totalCount === 1 ? "" : "s"}` : "Loading accounts…"}
        </div>
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:px-5">
          <SearchInput
            value={search}
            onChange={(value) => {
              setPage(1);
              setSearch(value);
            }}
            placeholder="Search name, email, or registration no…"
            className="sm:w-80"
          />
          <Select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => {
              setPage(1);
              setRoleFilter(e.target.value as "all" | "student" | "advisor" | "admin");
            }}
            className="sm:w-44"
          >
            <option value="all">All roles</option>
            <option value="student">Students</option>
            <option value="advisor">Advisors</option>
            <option value="admin">Administrators</option>
          </Select>
          <Select
            aria-label="Filter by account status"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value as "all" | "active" | "inactive");
            }}
            className="sm:w-44"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>

        {error ? (
          <div className="p-6">
            <EmptyState
              icon={<ShieldAlert className="h-5 w-5" />}
              title="Could not load user accounts"
              body={error}
              action={
                <Button variant="outline" onClick={() => setReloadKey((k) => k + 1)}>
                  Retry
                </Button>
              }
            />
          </div>
        ) : null}

        {loading && !result ? (
          <div className="p-6">
            <Spinner label="Loading user directory…" />
          </div>
        ) : null}

        {!error && !loading && rows.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<UserCog className="h-5 w-5" />}
              title="No matching user accounts"
              body="Try adjusting your search term or role and status filters."
            />
          </div>
        ) : null}

        {!error && rows.length > 0 ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="border-b border-line bg-cream/70">
                  <tr>
                    <SortableTh
                      label="User"
                      active
                      direction={sortDir}
                      onClick={() => {
                        setPage(1);
                        setSortDir((d) => (d === "asc" ? "desc" : "asc"));
                      }}
                    />
                    <th className={thClass}>Role</th>
                    <th className={thClass}>Registration / Title</th>
                    <th className={thClass}>Department</th>
                    <th className={thClass}>Status</th>
                    <th className={`${thClass} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {rows.map((record) => {
                    const isSelf = currentUser?.id === record.userId;
                    const isManagedRole = record.role === "student" || record.role === "advisor";

                    return (
                      <tr key={record.userId} className="transition hover:bg-cream/40">
                        <td className={tdClass}>
                          <div className="flex items-center gap-3">
                            <Avatar name={record.fullName} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-ink">
                                {record.fullName}
                                {isSelf ? (
                                  <span className="ml-2 text-xs font-normal text-ink-soft">(You)</span>
                                ) : null}
                              </p>
                              <p className="truncate text-xs text-ink-soft">{record.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className={tdClass}>
                          <Badge tone={roleBadgeTone(record.role)}>{roleLabel(record.role)}</Badge>
                        </td>
                        <td className={tdClass}>
                          {record.registrationNumber ? (
                            <span className="font-mono text-xs text-ink">{record.registrationNumber}</span>
                          ) : record.designation ? (
                            <span className="text-sm text-ink-soft">{record.designation}</span>
                          ) : (
                            <span className="text-xs text-stone-400">—</span>
                          )}
                        </td>
                        <td className={tdClass}>
                          {record.department ? (
                            <span className="text-sm text-ink-soft">{record.department}</span>
                          ) : (
                            <span className="text-xs text-stone-400">—</span>
                          )}
                        </td>
                        <td className={tdClass}>
                          <StatusBadge status={record.isActive ? "active" : "inactive"} />
                        </td>
                        <td className={`${tdClass} text-right`}>
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openDetails(record)}
                              title="View account details"
                            >
                              <Eye className="h-3.5 w-3.5" /> Details
                            </Button>
                            {isManagedRole ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={!record.isActive}
                                  onClick={() => setResetTarget(record)}
                                  title={
                                    record.isActive
                                      ? "Send secure password reset email"
                                      : "Reactivate account before resetting password"
                                  }
                                >
                                  <KeyRound className="h-3.5 w-3.5" /> Reset
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isSelf}
                                  onClick={() => setStatusTarget(record)}
                                  title={record.isActive ? "Deactivate account" : "Reactivate account"}
                                >
                                  <Power className="h-3.5 w-3.5" />
                                  {record.isActive ? "Deactivate" : "Reactivate"}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isSelf}
                                  onClick={() => openDeleteDialog(record)}
                                  className="text-red-700 hover:border-red-300 hover:text-red-800"
                                  title="Remove account"
                                >
                                  <Trash2 className="h-3.5 w-3.5" /> Remove
                                </Button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {result ? (
              <Pagination
                page={result.page}
                totalPages={result.totalPages}
                totalCount={result.totalCount}
                pageSize={result.pageSize}
                onPageChange={setPage}
              />
            ) : null}
          </>
        ) : null}
      </Card>

      {/* Account Details Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title="Account details"
        wide
      >
        {detailLoading ? <Spinner label="Loading account details…" /> : null}
        {detailError ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {detailError}
          </div>
        ) : null}
        {detailData ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line bg-cream/60 p-4">
              <div className="flex items-center gap-3">
                <Avatar name={detailData.fullName} size="lg" />
                <div>
                  <h3 className="font-display text-lg font-semibold text-ink">{detailData.fullName}</h3>
                  <p className="text-sm text-ink-soft">{detailData.email}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge tone={roleBadgeTone(detailData.role)}>{roleLabel(detailData.role)}</Badge>
                    <StatusBadge status={detailData.isActive ? "active" : "inactive"} />
                  </div>
                </div>
              </div>
              <div className="text-right text-xs text-ink-soft">
                <p>Created: {formatDateTime(detailData.createdAt)}</p>
                {detailData.updatedAt ? <p className="mt-0.5">Updated: {formatDateTime(detailData.updatedAt)}</p> : null}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {detailData.registrationNumber ? (
                <div className="rounded-xl border border-line p-3.5">
                  <p className="text-xs font-medium text-ink-soft">Registration number</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-ink">{detailData.registrationNumber}</p>
                </div>
              ) : null}
              {detailData.designation ? (
                <div className="rounded-xl border border-line p-3.5">
                  <p className="text-xs font-medium text-ink-soft">Designation</p>
                  <p className="mt-1 text-sm font-semibold text-ink">{detailData.designation}</p>
                </div>
              ) : null}
              {detailData.department ? (
                <div className="rounded-xl border border-line p-3.5">
                  <p className="text-xs font-medium text-ink-soft">Department</p>
                  <p className="mt-1 text-sm font-semibold text-ink">{detailData.department}</p>
                </div>
              ) : null}
              <div className="rounded-xl border border-line p-3.5 sm:col-span-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Credentials &amp; Security</p>
                    <dl className="mt-2.5 grid gap-x-8 gap-y-1.5 text-xs sm:grid-cols-2">
                      <div className="flex items-center justify-between gap-3 sm:justify-start">
                        <dt className="text-ink-soft">Password:</dt>
                        <dd className="font-semibold text-ink">Protected</dd>
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:justify-start">
                        <dt className="text-ink-soft">Existing password:</dt>
                        <dd className="font-semibold text-ink">Not retrievable</dd>
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:justify-start">
                        <dt className="text-ink-soft">Password management:</dt>
                        <dd className="font-semibold text-ink">Reset password</dd>
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:justify-start">
                        <dt className="text-ink-soft">Reset action:</dt>
                        <dd className="font-semibold text-ink">Send recovery email</dd>
                      </div>
                    </dl>
                  </div>
                  {detailData.role !== "admin" && currentUser?.id !== detailData.userId ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!detailData.isActive}
                      onClick={() => setResetTarget(detailData)}
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Reset password
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-line p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Associated academic records</p>
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-sm sm:grid-cols-4">
                <div className="rounded-lg bg-cream/70 p-2.5">
                  <p className="text-xs text-ink-soft">Group memberships</p>
                  <p className="mt-0.5 font-semibold text-ink">{detailData.associatedRecords.groupMembershipsCount}</p>
                </div>
                <div className="rounded-lg bg-cream/70 p-2.5">
                  <p className="text-xs text-ink-soft">Submissions</p>
                  <p className="mt-0.5 font-semibold text-ink">{detailData.associatedRecords.submissionsCount}</p>
                </div>
                <div className="rounded-lg bg-cream/70 p-2.5">
                  <p className="text-xs text-ink-soft">Advisor assignments</p>
                  <p className="mt-0.5 font-semibold text-ink">{detailData.associatedRecords.totalAdvisorAssignmentsCount}</p>
                </div>
                <div className="rounded-lg bg-cream/70 p-2.5">
                  <p className="text-xs text-ink-soft">Reviews & evaluations</p>
                  <p className="mt-0.5 font-semibold text-ink">
                    {detailData.associatedRecords.reviewsCount + detailData.associatedRecords.evaluationsCount}
                  </p>
                </div>
              </div>
            </div>

            {detailData.role !== "admin" && currentUser?.id !== detailData.userId ? (
              <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
                <Button
                  variant="outline"
                  disabled={!detailData.isActive}
                  onClick={() => setResetTarget(detailData)}
                >
                  <KeyRound className="h-4 w-4" /> Send password reset
                </Button>
                <Button variant="outline" onClick={() => setStatusTarget(detailData)}>
                  <Power className="h-4 w-4" />
                  {detailData.isActive ? "Deactivate account" : "Reactivate account"}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    setDetailTarget(null);
                    void openDeleteDialog(detailData);
                  }}
                >
                  <Trash2 className="h-4 w-4" /> Remove account
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {/* Password Reset Confirmation */}
      <ConfirmDialog
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        onConfirm={() => void handleConfirmPasswordReset()}
        title="Initiate password reset"
        confirmLabel="Send reset email"
        loading={resetBusy}
        message={
          resetTarget ? (
            <div className="space-y-2">
              <p>
                Send a secure password-reset email to <strong className="text-ink">{resetTarget.fullName}</strong> (
                <span className="font-mono text-xs">{resetTarget.email}</span>)?
              </p>
              <p className="text-xs text-ink-soft">
                Existing passwords are never stored or displayed. The user will receive a one-time recovery link to choose a new password.
              </p>
            </div>
          ) : null
        }
      />

      {/* Deactivate / Reactivate Confirmation */}
      <ConfirmDialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={() => void handleConfirmStatusChange()}
        title={statusTarget?.isActive ? "Deactivate account" : "Reactivate account"}
        confirmLabel={statusTarget?.isActive ? "Deactivate account" : "Reactivate account"}
        danger={statusTarget?.isActive}
        loading={statusBusy}
        message={
          statusTarget ? (
            statusTarget.isActive ? (
              <div className="space-y-2">
                <p>
                  Deactivate <strong className="text-ink">{statusTarget.fullName}</strong> ({statusTarget.email})?
                </p>
                <p className="text-xs text-ink-soft">
                  Deactivated users are immediately blocked from signing in and accessing any portal resources, while all historical FYP groups, submissions, and evaluations remain preserved.
                </p>
              </div>
            ) : (
              <p>
                Reactivate <strong className="text-ink">{statusTarget.fullName}</strong> ({statusTarget.email}) so they can sign in and access their portal again?
              </p>
            )
          ) : null
        }
      />

      {/* Safe Deletion Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Remove user account"
      >
        {deleteTarget ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-cream/60 p-3.5">
              <p className="font-semibold text-ink">{deleteTarget.fullName}</p>
              <p className="text-xs text-ink-soft">
                {deleteTarget.email} · {roleLabel(deleteTarget.role)}
                {deleteTarget.registrationNumber ? ` · ${deleteTarget.registrationNumber}` : ""}
              </p>
            </div>

            {deleteCheckLoading ? <Spinner label="Checking associated academic records…" /> : null}

            {deleteCheckError ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {deleteCheckError}
              </div>
            ) : null}

            {deleteDetail && !deleteDetail.canPermanentlyDelete ? (
              <div className="space-y-3">
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div className="space-y-1">
                    <p className="font-semibold">Permanent deletion is blocked</p>
                    <p className="text-xs leading-relaxed">
                      {deleteDetail.deleteRestrictionReason}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                    Cancel
                  </Button>
                  {deleteDetail.isActive ? (
                    <Button variant="primary" onClick={handleSwitchToDeactivate}>
                      <Power className="h-4 w-4" /> Deactivate instead
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {deleteDetail && deleteDetail.canPermanentlyDelete ? (
              <div className="space-y-4">
                <p className="text-sm leading-relaxed text-ink-soft">
                  No FYP groups, submissions, evaluations, or advisor assignments are linked to this account. Removing this user will permanently delete their profile and authentication access. This action cannot be undone.
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                    Cancel
                  </Button>
                  <Button variant="danger" loading={deleteBusy} onClick={() => void handleConfirmDelete()}>
                    Permanently remove
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
