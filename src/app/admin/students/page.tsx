"use client";

import { useEffect, useMemo, useState } from "react";
import { GraduationCap, Pencil, Plus, Power } from "lucide-react";
import { Avatar, Button, Card, EmptyState, Field, Input, Modal, SearchInput, Select, SortableTh, StatusBadge, tdClass, thClass } from "@/components/ui";
import { Pagination } from "@/components/admin/pagination";
import { useToast } from "@/hooks/use-toast";
import { useRemoteRequest } from "@/hooks/use-remote-request";
import { createStudent, getStudents, updateStudent, type PagedResponse, type StudentRecord } from "@/services/admin-api";
import { binarySearchByKey } from "@/lib/binary-search";

const PAGE_SIZE = 20;

export default function StudentsPage() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [debouncedDepartment, setDebouncedDepartment] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [result, setResult] = useState<PagedResponse<StudentRecord> | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [addOpen, setAddOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [studentDepartment, setStudentDepartment] = useState("Computer Science");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [editing, setEditing] = useState<StudentRecord | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editRegNo, setEditRegNo] = useState("");
  const [editDepartment, setEditDepartment] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setDebouncedDepartment(department.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search, department]);

  const { loading, error } = useRemoteRequest(
    isActive => getStudents({
      page,
      pageSize: PAGE_SIZE,
      search: debouncedSearch || undefined,
      department: debouncedDepartment || undefined,
      isActive: activeFilter === "all" ? undefined : activeFilter === "active",
      sortDir,
    }).then(response => {
      if (isActive()) setResult(response);
    }),
    [page, debouncedSearch, debouncedDepartment, activeFilter, sortDir, reloadKey],
  );

  const rows = useMemo(() => result?.items ?? [], [result]);

  // Match an exact registration number efficiently when the list is sorted.
  const exactRegMatch = useMemo(() => {
    if (sortDir !== "asc" || !debouncedSearch) return undefined;
    return binarySearchByKey(rows, debouncedSearch, (s) => s.registrationNumber);
  }, [rows, debouncedSearch, sortDir]);

  const openAddModal = () => {
    setFormError(null);
    setFullName("");
    setEmail("");
    setPassword("");
    setRegistrationNumber("");
    setStudentDepartment("Computer Science");
    setAddOpen(true);
  };

  const openEditModal = (student: StudentRecord) => {
    setEditError(null);
    setEditing(student);
    setEditFullName(student.fullName);
    setEditRegNo(student.registrationNumber);
    setEditDepartment(student.department);
    setEditActive(student.isActive);
    setEditPassword("");
  };

  const handleCreateStudent = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!fullName.trim() || !email.trim() || !registrationNumber.trim() || !studentDepartment.trim()) {
      setFormError("All fields are required.");
      return;
    }
    if (password.length < 6) {
      setFormError("Temporary password must be at least 6 characters.");
      return;
    }

    setCreating(true);
    try {
      const created = await createStudent({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        registrationNumber: registrationNumber.trim().toUpperCase(),
        department: studentDepartment.trim(),
      });
      toast("success", "Student created", `${created.fullName} (${created.registrationNumber}) account has been created.`);
      setAddOpen(false);
      setPage(1);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create student.");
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
      const updated = await updateStudent(editing.id, {
        fullName: editFullName.trim(),
        registrationNumber: editRegNo.trim().toUpperCase(),
        department: editDepartment.trim(),
        isActive: editActive,
        newPassword: editPassword || undefined,
      });
      toast("success", "Student updated", `${updated.fullName} (${updated.registrationNumber}) saved.`);
      setEditing(null);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Could not update student.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleStatus = async (student: StudentRecord) => {
    setTogglingId(student.id);
    try {
      await updateStudent(student.id, {
        fullName: student.fullName,
        registrationNumber: student.registrationNumber,
        department: student.department,
        isActive: !student.isActive,
      });
      toast("info", student.isActive ? "Student deactivated" : "Student activated", student.fullName);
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
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Students</h2>
          <p className="mt-1 text-sm text-ink-soft">{result?.totalCount ?? "—"} registered students</p>
        </div>
        <Button onClick={openAddModal}>
          <Plus className="h-4 w-4" /> Add student
        </Button>
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:px-5">
          <SearchInput value={search} onChange={(value) => { setPage(1); setSearch(value); }} placeholder="Search name, reg no, email…" className="sm:w-80" />
          <Input value={department} onChange={(event) => { setPage(1); setDepartment(event.target.value); }} placeholder="Filter department" className="sm:w-60" />
          <Select value={activeFilter} onChange={(event) => { setPage(1); setActiveFilter(event.target.value); }} className="sm:w-40">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>

        {exactRegMatch ? (
          <div className="border-b border-line bg-brand-50/60 px-5 py-2 text-xs text-brand-900">
            Exact registration match: <span className="font-mono font-semibold">{exactRegMatch.registrationNumber}</span> — {exactRegMatch.fullName}
          </div>
        ) : null}

        <div className="scroll-slim overflow-x-auto">
          <table className="w-full min-w-[700px]">
            <thead className="border-b border-line bg-cream/70">
              <tr>
                <SortableTh
                  label="Reg. number"
                  active
                  direction={sortDir}
                  onClick={() => {
                    setPage(1);
                    setSortDir((d) => (d === "asc" ? "desc" : "asc"));
                  }}
                />
                <th className={thClass}>Student</th>
                <th className={thClass}>Department</th>
                <th className={thClass}>Status</th>
                <th className={`${thClass} text-right`}>Actions</th>
              </tr>
            </thead>
            {!loading && !error ? (
              <tbody className="divide-y divide-line/70">
                {rows.map((student) => (
                  <tr key={student.id} className="transition hover:bg-cream/60">
                    <td className={`${tdClass} font-mono text-[13px] font-medium text-brand-800`}>{student.registrationNumber}</td>
                    <td className={tdClass}>
                      <span className="flex items-center gap-3">
                        <Avatar name={student.fullName} size="sm" />
                        <span>
                          <span className="block font-medium">{student.fullName}</span>
                          <span className="block text-xs text-ink-soft">{student.email}</span>
                        </span>
                      </span>
                    </td>
                    <td className={`${tdClass} text-ink-soft`}>{student.department}</td>
                    <td className={tdClass}><StatusBadge status={student.isActive ? "Active" : "Inactive"} /></td>
                    <td className={`${tdClass} text-right`}>
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(student)}
                          title={`Edit ${student.fullName}`}
                          aria-label={`Edit ${student.fullName}`}
                          className="rounded-lg p-2 text-ink-soft transition hover:bg-stone-100 hover:text-ink"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={togglingId === student.id}
                          onClick={() => void handleToggleStatus(student)}
                          title={student.isActive ? `Deactivate ${student.fullName}` : `Activate ${student.fullName}`}
                          aria-label={student.isActive ? `Deactivate ${student.fullName}` : `Activate ${student.fullName}`}
                          className={`rounded-lg p-2 transition disabled:opacity-40 ${student.isActive ? "text-ink-soft hover:bg-red-50 hover:text-red-700" : "text-brand-700 hover:bg-brand-50"}`}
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
          {loading ? <p role="status" className="p-6 text-center text-sm text-ink-soft">Loading students…</p> : null}
          {error ? (
            <div className="p-6 text-center">
              <p role="alert" className="text-sm text-red-700">{error}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => setReloadKey((key) => key + 1)}>Retry</Button>
            </div>
          ) : null}
          {!loading && !error && rows.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<GraduationCap className="h-5 w-5" />} title="No students match" body="Try a different search or department filter." />
            </div>
          ) : null}
        </div>
        {!loading && !error && result ? (
          <Pagination page={result.page} pageSize={result.pageSize} totalCount={result.totalCount} totalPages={result.totalPages} onPageChange={setPage} />
        ) : null}
      </Card>

      <Modal open={addOpen} onClose={() => !creating && setAddOpen(false)} title="Add student">
        <form onSubmit={(e) => void handleCreateStudent(e)} className="space-y-4">
          <Field label="Full name" required>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Ayesha Khan" required maxLength={150} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Registration number" required>
              <Input value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} placeholder="e.g. FA22-BCS-014" required maxLength={50} />
            </Field>
            <Field label="Department" required>
              <Input value={studentDepartment} onChange={(e) => setStudentDepartment(e.target.value)} placeholder="e.g. Computer Science" required maxLength={150} />
            </Field>
          </div>
          <Field label="Email address" required>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="student@university.edu" required maxLength={255} />
          </Field>
          <Field label="Temporary password" required hint="Minimum 6 characters. Used for initial sign-in.">
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" required minLength={6} maxLength={128} />
          </Field>
          {formError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{formError}</p> : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" disabled={creating} onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" loading={creating}>Create student</Button>
          </div>
        </form>
      </Modal>

      <Modal open={editing !== null} onClose={() => !savingEdit && setEditing(null)} title="Edit student">
        <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
          <Field label="Full name" required>
            <Input value={editFullName} onChange={(e) => setEditFullName(e.target.value)} required maxLength={150} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Registration number" required>
              <Input value={editRegNo} onChange={(e) => setEditRegNo(e.target.value)} required maxLength={50} />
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
