"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight, Users } from "lucide-react";
import { Pagination } from "@/components/admin/pagination";
import { Avatar, Badge, Button, Card, EmptyState, SearchInput, Select, StatusBadge, tdClass, thClass } from "@/components/ui";
import { useToast } from "@/hooks/use-toast";
import { getAdvisors, type PagedResponse } from "@/services/admin-api";
import { assignAdvisor, getAdminGroups, type GroupWorkflow } from "@/services/lifecycle-api";

const PAGE_SIZE = 20;

export default function AssignmentsPage() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [groupsPage, setGroupsPage] = useState<PagedResponse<GroupWorkflow> | null>(null);
  const [advisors, setAdvisors] = useState<Array<{ id: string; label: string }>>([]);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void Promise.all([
      getAdminGroups(page, PAGE_SIZE, "Active", undefined, debouncedSearch || undefined),
      getAdvisors({ page: 1, pageSize: 100, isActive: true }),
    ])
      .then(([groupPage, advisorPage]) => {
        if (!active) return;
        setGroupsPage(groupPage);
        setAdvisors(advisorPage.items.map(item => ({ id: item.id, label: `${item.fullName} · ${item.department}` })));
      })
      .catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load assignment records.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [page, debouncedSearch, reloadKey]);

  const groups = groupsPage?.items ?? [];

  const assign = async (groupId: string) => {
    const advisorId = selected[groupId];
    if (!advisorId) return;
    setBusy(groupId);
    setActionError(null);
    try {
      await assignAdvisor(groupId, advisorId);
      toast("success", "Advisor assigned", "Assignment history preserved in PostgreSQL.");
      setReloadKey(key => key + 1);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Could not assign advisor.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Advisor assignment</h2>
        <p className="mt-1 text-sm text-ink-soft">Assign active advisors to active groups. Previous assignments are preserved in the database.</p>
      </div>
      {actionError ? <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{actionError}</div> : null}
      <Card>
        <div className="border-b border-line p-4 sm:px-5">
          <SearchInput value={search} onChange={(val) => { setPage(1); setSearch(val); }} placeholder="Search project title or session…" className="sm:w-80" />
        </div>
        <div className="scroll-slim overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-line bg-cream/70">
              <tr>
                <th className={thClass}>Group / project</th>
                <th className={thClass}>Members</th>
                <th className={thClass}>Current advisor</th>
                <th className={thClass}>Assign advisor</th>
                <th className={thClass}>Action</th>
              </tr>
            </thead>
            {!loading && !error ? (
              <tbody className="divide-y divide-line/70">
                {groups.map(group => {
                  const chosen = selected[group.id] ?? group.advisorId ?? "";
                  return (
                    <tr key={group.id}>
                      <td className={tdClass}>
                        <span className="block font-medium">{group.projectTitle ?? "Project not specified"}</span>
                        <span className="mt-1 flex items-center gap-2 text-xs text-ink-soft">
                          <StatusBadge status={group.status} />
                          {group.academicSessionName}
                        </span>
                      </td>
                      <td className={tdClass}>
                        {group.members.map(member => (
                          <span key={member.studentId} className="mr-2 inline-flex items-center gap-1 text-xs">
                            <Avatar name={member.fullName} size="xs" />{member.fullName}
                          </span>
                        ))}
                      </td>
                      <td className={tdClass}>
                        {group.advisorName ? <Badge tone="sky">{group.advisorName}</Badge> : <span className="text-xs text-stone-400">Unassigned</span>}
                      </td>
                      <td className={tdClass}>
                        <Select value={chosen} onChange={event => setSelected(current => ({ ...current, [group.id]: event.target.value }))}>
                          <option value="">Select advisor</option>
                          {advisors.map(advisor => <option key={advisor.id} value={advisor.id}>{advisor.label}</option>)}
                        </Select>
                      </td>
                      <td className={tdClass}>
                        <Button size="sm" disabled={!chosen || chosen === group.advisorId} loading={busy === group.id} onClick={() => void assign(group.id)}>
                          <ArrowLeftRight className="h-4 w-4" /> Assign
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ) : null}
          </table>
          {loading ? <p role="status" className="p-6 text-center text-sm text-ink-soft">Loading assignments…</p> : null}
          {error ? (
            <div className="p-6 text-center">
              <p role="alert" className="text-sm text-red-700">{error}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => setReloadKey(key => key + 1)}>Retry</Button>
            </div>
          ) : null}
          {!loading && !error && !groups.length ? (
            <div className="p-6"><EmptyState icon={<Users className="h-5 w-5" />} title="No active groups" body="Active groups will be available for assignment here." /></div>
          ) : null}
        </div>
        {!loading && !error && groupsPage ? (
          <Pagination page={groupsPage.page} pageSize={groupsPage.pageSize} totalCount={groupsPage.totalCount} totalPages={groupsPage.totalPages} onPageChange={setPage} />
        ) : null}
      </Card>
    </div>
  );
}
