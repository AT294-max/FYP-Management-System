"use client";

import { useEffect, useState } from "react";
import { Pencil, Plus, Power, Users } from "lucide-react";
import { Avatar, Badge, Button, Card, EmptyState, Field, Input, Modal, SearchInput, Select, SortableTh, tdClass, thClass } from "@/components/ui";
import { Pagination } from "@/components/admin/pagination";
import { useToast } from "@/hooks/use-toast";
import { useRemoteRequest } from "@/hooks/use-remote-request";
import { createAdvisor, getAdvisors, updateAdvisor, type AdvisorRecord, type PagedResponse } from "@/services/admin-api";
import { useTable } from "@/hooks/use-table";

const PAGE_SIZE = 20;

export default function AdvisorsPage() {
  const { toast } = useToast();
  const table = useTable<"name">("name");
  const [page, setPage] = useState(1);
  const [department, setDepartment] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [debouncedDepartment, setDebouncedDepartment] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [result, setResult] = useState<PagedResponse<AdvisorRecord> | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [addOpen, setAddOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [advisorDepartment, setAdvisorDepartment] = useState("Computer Science");
  const [designation, setDesignation] = useState("Assistant Professor");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [editing, setEditing] = useState<AdvisorRecord | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editDepartment, setEditDepartment] = useState("");
  const [editDesignation, setEditDesignation] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(table.query.trim());
      setDebouncedDepartment(department.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [table.query, department]);

  const { loading, error } = useRemoteRequest(
    isActive => getAdvisors({
      page,
      pageSize: PAGE_SIZE,
      search: debouncedSearch || undefined,
      department: debouncedDepartment || undefined,
      isActive: activeFilter === "all" ? undefined : activeFilter === "active",
      sortDir: table.direction,
    }).then(response => {
      if (isActive()) setResult(response);
    }),
    [page, debouncedSearch, debouncedDepartment, activeFilter, table.direction, reloadKey],
  );

  const rows = result?.items ?? [];

  const openAddModal = () => {
    setFormError(null);
    setFullName("");
    setEmail("");
    setPassword("");
    setAdvisorDepartment("Computer Science");
    setDesignation("Assistant Professor");
    setAddOpen(true);
  };

  const openEditModal = (advisor: AdvisorRecord) => {
    setEditError(null);
    setEditing(advisor);
    setEditFullName(advisor.fullName);
    setEditDepartment(advisor.department);
    setEditDesignation(advisor.designation);
    setEditActive(advisor.isActive);
    setEditPassword("");
  };

  const handleCreateAdvisor = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!fullName.trim() || !email.trim() || !advisorDepartment.trim() || !designation.trim()) {
      setFormError("All fields are required.");
      return;
    }
    if (password.length < 6) {
      setFormError("Temporary password must be at least 6 characters.");
      return;
    }

    setCreating(true);
    try {
      const created = await createAdvisor({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        department: advisorDepartment.trim(),
        designation: designation.trim(),
      });
      toast("success", "Advisor created", `${created.fullName} (${created.designation}) account has been created.`);
      setAddOpen(false);
      setPage(1);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create advisor.");
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setEditError(null);
    setSavingEdit(true);
    try {
      const updated = await updateAdvisor(editing.id, {
        fullName: editFullName.trim(),
        department: editDepartment.trim(),
        designation: editDesignation.trim(),
        isActive: editActive,
        newPassword: editPassword || undefined,
      });
      toast("success", "Advisor updated", `${updated.fullName} saved.`);
      setEditing(null);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Could not update advisor.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleStatus = async (advisor: AdvisorRecord) => {
    setTogglingId(advisor.id);
    try {
      await updateAdvisor(advisor.id, {
        fullName: advisor.fullName,
        department: advisor.department,
        designation: advisor.designation,
        isActive: !advisor.isActive,
      });
      toast("info", advisor.isActive ? "Advisor deactivated" : "Advisor activated", advisor.fullName);
      setReloadKey((key) => key + 1);
    } catch (err) {
      toast("error", "Could not update status", err instanceof Error ? err.message : undefined);
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Advisors</h2>
          <p className="mt-1 text-sm text-ink-soft">{result?.totalCount ?? "—"} registered advisors</p>
        </div>
        <Button onClick={openAddModal}>
          <Plus className="h-4 w-4" /> Add advisor
        </Button>
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:px-5">
          <SearchInput value={table.query} onChange={(value) => { setPage(1); table.setQuery(value); }} placeholder="Search name, email, department, designation…" className="sm:w-96" />
          <Input value={department} onChange={(event) => { setPage(1); setDepartment(event.target.value); }} placeholder="Filter department" className="sm:w-60" />
          <Select value={activeFilter} onChange={(event) => { setPage(1); setActiveFilter(event.target.value); }} className="sm:w-40">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>

        <div className="scroll-slim overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-line bg-cream/70">
              <tr>
                <SortableTh
                  label="Advisor"
                  active
                  direction={table.direction}
                  onClick={() => {
                    setPage(1);
                    table.toggleSort("name");
                  }}
                />
                <th className={thClass}>Department</th>
                <th className={thClass}>Designation</th>
                <th className={thClass}>Status</th>
                <th className={`${thClass} text-right`}>Actions</th>
              </tr>
            </thead>
            {!loading && !error ? (
              <tbody className="divide-y divide-line/70">
                {rows.map((advisor) => (
                  <tr key={advisor.id} className="transition hover:bg-cream/60">
                    <td className={tdClass}>
                      <span className="flex items-center gap-3">
                        <Avatar name={advisor.fullName} size="sm" />
                        <span>
                          <span className="block font-medium">{advisor.fullName}</span>
                          <span className="block text-xs text-ink-soft">{advisor.email}</span>
                        </span>
                      </span>
                    </td>
                    <td className={`${tdClass} text-ink-soft`}>{advisor.department}</td>
                    <td className={`${tdClass} text-ink-soft`}>{advisor.designation}</td>
                    <td className={tdClass}><Badge tone={advisor.isActive ? "brand" : "stone"}>{advisor.isActive ? "Active" : "Inactive"}</Badge></td>
                    <td className={`${tdClass} text-right`}>
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(advisor)}
                          title={`Edit ${advisor.fullName}`}
                          aria-label={`Edit ${advisor.fullName}`}
                          className="rounded-lg p-2 text-ink-soft transition hover:bg-stone-100 hover:text-ink"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={togglingId === advisor.id}
                          onClick={() => void handleToggleStatus(advisor)}
                          title={advisor.isActive ? `Deactivate ${advisor.fullName}` : `Activate ${advisor.fullName}`}
                          aria-label={advisor.isActive ? `Deactivate ${advisor.fullName}` : `Activate ${advisor.fullName}`}
                          className={`rounded-lg p-2 transition disabled:opacity-40 ${advisor.isActive ? "text-ink-soft hover:bg-red-50 hover:text-red-700" : "text-brand-700 hover:bg-brand-50"}`}
                        >
                          <Power className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            ) : null}
          </table>
          {loading ? <p role="status" className="p-6 text-center text-sm text-ink-soft">Loading advisors…</p> : null}
          {error ? (
            <div className="p-6 text-center">
              <p role="alert" className="text-sm text-red-700">{error}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => setReloadKey((key) => key + 1)}>Retry</Button>
            </div>
          ) : null}
          {!loading && !error && rows.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<Users className="h-5 w-5" />} title="No advisors match" body="Try a different search or department filter." />
            </div>
          ) : null}
        </div>
        {!loading && !error && result ? (
          <Pagination page={result.page} pageSize={result.pageSize} totalCount={result.totalCount} totalPages={result.totalPages} onPageChange={setPage} />
        ) : null}
      </Card>

      <Modal open={addOpen} onClose={() => !creating && setAddOpen(false)} title="Add advisor">
        <form onSubmit={(e) => void handleCreateAdvisor(e)} className="space-y-4">
          <Field label="Full name" required>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Dr. Tariq Mahmood" required maxLength={150} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Designation" required>
              <Input value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="e.g. Assistant Professor" required maxLength={100} />
            </Field>
            <Field label="Department" required>
              <Input value={advisorDepartment} onChange={(e) => setAdvisorDepartment(e.target.value)} placeholder="e.g. Computer Science" required maxLength={150} />
            </Field>
          </div>
          <Field label="Email address" required>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="advisor@university.edu" required maxLength={255} />
          </Field>
          <Field label="Temporary password" required hint="Minimum 6 characters. Used for initial sign-in.">
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" required minLength={6} maxLength={128} />
          </Field>
          {formError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{formError}</p> : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" disabled={creating} onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" loading={creating}>Create advisor</Button>
          </div>
        </form>
      </Modal>

      <Modal open={editing !== null} onClose={() => !savingEdit && setEditing(null)} title="Edit advisor">
        <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
          <Field label="Full name" required>
            <Input value={editFullName} onChange={(e) => setEditFullName(e.target.value)} required maxLength={150} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Designation" required>
              <Input value={editDesignation} onChange={(e) => setEditDesignation(e.target.value)} required maxLength={100} />
            </Field>
            <Field label="Department" required>
              <Input value={editDepartment} onChange={(e) => setEditDepartment(e.target.value)} required maxLength={150} />
            </Field>
          </div>
          <Field label="Account status">
            <Select value={editActive ? "active" : "inactive"} onChange={(e) => setEditActive(e.target.value === "active")}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
          <Field label="New password" hint="Leave blank to keep the current password. Minimum 6 characters.">
            <Input type="password" autoComplete="new-password" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} placeholder="••••••" minLength={6} maxLength={128} />
          </Field>
          {editError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{editError}</p> : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" disabled={savingEdit} onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" loading={savingEdit}>Save changes</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
