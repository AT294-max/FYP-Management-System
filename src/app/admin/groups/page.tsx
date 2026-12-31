"use client";

import { useEffect, useMemo, useState } from "react";
import { Archive, Plus, Users } from "lucide-react";
import { Pagination } from "@/components/admin/pagination";
import { Avatar, Badge, Button, Card, EmptyState, Field, Input, Modal, SearchInput, Select, StatusBadge, Tabs, Textarea, tdClass, thClass } from "@/components/ui";
import { useToast } from "@/hooks/use-toast";
import { useRemoteRequest } from "@/hooks/use-remote-request";
import { PrefixTrie } from "@/lib/prefix-trie";
import { formatFormationMethod } from "@/lib/utils";
import { getAdvisors, getAdminSessions, getStudents, type AcademicSessionRecord, type PagedResponse } from "@/services/admin-api";
import { archiveAdminGroup, assignAdvisor, createAdminGroup, getAdminGroups, getAdminProposals, reviewGroupProposal, type GroupWorkflow } from "@/services/lifecycle-api";

const PAGE_SIZE = 20;
interface PickOption { id: string; label: string; name: string; regNo: string; }

export default function GroupsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState("groups");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [groups, setGroups] = useState<PagedResponse<GroupWorkflow> | null>(null);
  const [proposals, setProposals] = useState<PagedResponse<GroupWorkflow> | null>(null);
  const [sessions, setSessions] = useState<AcademicSessionRecord[]>([]);
  const [students, setStudents] = useState<PickOption[]>([]);
  const [advisors, setAdvisors] = useState<PickOption[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [createOpen, setCreateOpen] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [projectTitle, setProjectTitle] = useState("");
  const [description, setDescription] = useState("");
  const [studentIds, setStudentIds] = useState<string[]>([]);
  const [studentFilter, setStudentFilter] = useState("");
  const [advisorId, setAdvisorId] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const { loading, error } = useRemoteRequest(
    isActive => {
      const request = tab === "proposals"
        ? getAdminProposals(page, PAGE_SIZE).then(value => ({ proposals: value }))
        : getAdminGroups(page, PAGE_SIZE, undefined, undefined, debouncedQuery || undefined).then(value => ({ groups: value }));
      return request.then(value => {
        if (!isActive()) return;
        if ("groups" in value) setGroups(value.groups);
        if ("proposals" in value) setProposals(value.proposals);
      });
    },
    [tab, page, debouncedQuery, reloadKey],
  );

  useEffect(() => {
    let active = true;
    void Promise.all([
      getStudents({ page: 1, pageSize: 100, isActive: true }),
      getAdvisors({ page: 1, pageSize: 100, isActive: true }),
      getAdminSessions(),
      getAdminProposals(1, 1),
    ]).then(([studentPage, advisorPage, sessionList, proposalBadge]) => {
      if (!active) return;
      setStudents(studentPage.items.map(item => ({
        id: item.id,
        label: `${item.fullName} · ${item.registrationNumber}`,
        name: item.fullName,
        regNo: item.registrationNumber,
      })));
      setAdvisors(advisorPage.items.map(item => ({
        id: item.id,
        label: `${item.fullName} · ${item.department}`,
        name: item.fullName,
        regNo: "",
      })));
      setSessions(sessionList);
      const preferred = sessionList.find(s => s.status.toLowerCase() === "active") ?? sessionList[0];
      setSessionId(current => {
        if (current && sessionList.some(session => session.id === current)) return current;
        return preferred?.id ?? "";
      });
      setProposals(current => current ?? proposalBadge);
    }).catch((reason: unknown) => {
      if (active) setActionError(reason instanceof Error ? reason.message : "Could not load directory options.");
    });
    return () => { active = false; };
  }, [reloadKey]);

  // Match registration-number and name prefixes when selecting students.
  const studentTrie = useMemo(() => {
    const trie = new PrefixTrie<PickOption>();
    for (const s of students) {
      trie.insert(s.regNo, s);
      trie.insert(s.name, s);
    }
    return trie;
  }, [students]);

  const filteredStudents = useMemo(() => {
    const term = studentFilter.trim();
    if (!term) return students;
    const prefixHits = studentTrie.searchPrefix(term, 50);
    const seen = new Set(prefixHits.map(item => item.id));
    const lower = term.toLowerCase();
    const substringHits = students.filter(
      item => !seen.has(item.id) && (item.name.toLowerCase().includes(lower) || item.regNo.toLowerCase().includes(lower)),
    );
    return [...prefixHits, ...substringHits];
  }, [students, studentFilter, studentTrie]);

  const createGroup = async () => {
    setCreating(true);
    setModalError(null);
    try {
      await createAdminGroup({
        academicSessionId: sessionId.trim(),
        studentIds,
        advisorId: advisorId || undefined,
        projectTitle: projectTitle.trim() || undefined,
        projectDescription: description.trim() || undefined,
      });
      toast("success", "Group created", "Group and member profiles have been saved.");
      setCreateOpen(false);
      setProjectTitle(""); setDescription(""); setStudentIds([]); setStudentFilter(""); setAdvisorId("");
      setReloadKey(key => key + 1);
    } catch (reason) {
      setModalError(reason instanceof Error ? reason.message : "Could not create group.");
    } finally { setCreating(false); }
  };

  const doProposalReview = async (proposal: GroupWorkflow, decision: "approved" | "rejected") => {
    setBusyId(proposal.id); setActionError(null);
    try {
      await reviewGroupProposal(proposal.id, decision);
      toast("success", decision === "approved" ? "Proposal approved" : "Proposal rejected", proposal.projectTitle ?? "Proposal updated.");
      setReloadKey(key => key + 1);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Could not review proposal.");
    } finally { setBusyId(null); }
  };

  const doArchive = async (groupId: string) => {
    setBusyId(groupId); setActionError(null);
    try {
      await archiveAdminGroup(groupId);
      toast("info", "Group archived", "Members and advisor assignments were closed.");
      setReloadKey(key => key + 1);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Could not archive group.");
    } finally { setBusyId(null); }
  };

  const doAssign = async (groupId: string, value: string) => {
    if (!value) return;
    setBusyId(groupId); setActionError(null);
    try {
      await assignAdvisor(groupId, value);
      toast("success", "Advisor assigned", "Advisor assignment saved.");
      setReloadKey(key => key + 1);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Could not assign advisor.");
    } finally { setBusyId(null); }
  };

  const pageData = tab === "proposals" ? proposals : groups;
  const rows = pageData?.items ?? [];
  const selectedSession = sessions.find(session => session.id === sessionId);
  const minGroupSize = selectedSession?.minGroupSize ?? 2;
  const maxGroupSize = selectedSession?.maxGroupSize ?? 4;
  const selectedStudentCountIsValid = studentIds.length >= minGroupSize && studentIds.length <= maxGroupSize;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Groups & proposals</h2>
          <p className="mt-1 text-sm text-ink-soft">Manage student groups, memberships, and project proposals.</p>
        </div>
        <Button onClick={() => { setModalError(null); setCreateOpen(true); }}><Plus className="h-4 w-4" /> Create group</Button>
      </div>

      <Tabs active={tab} onChange={(value) => { setTab(value); setPage(1); }} tabs={[
        { id: "groups", label: `Groups${groups ? ` (${groups.totalCount})` : ""}` },
        { id: "proposals", label: `Pending proposals${proposals ? ` (${proposals.totalCount})` : ""}` },
      ]} />

      <Card>
        {tab === "groups" ? <div className="border-b border-line p-4 sm:px-5"><SearchInput value={query} onChange={(value) => { setPage(1); setQuery(value); }} placeholder="Search by project, session, or group type…" className="sm:w-96" /></div> : null}
        {actionError ? <p role="alert" className="mx-4 mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 sm:mx-5">{actionError}</p> : null}
        <div className="scroll-slim overflow-x-auto">
          <table className="w-full min-w-[860px]">
            <thead className="border-b border-line bg-cream/70"><tr>
              <th className={thClass}>Group / project</th><th className={thClass}>Session</th><th className={thClass}>Members</th><th className={thClass}>Status</th><th className={thClass}>Advisor</th><th className={`${thClass} text-right`}>Actions</th>
            </tr></thead>
            {!loading && !error ? (
              <tbody className="divide-y divide-line/70">
                {rows.map(group => <tr key={group.id} className="hover:bg-cream/50">
                  <td className={tdClass}><span className="block font-medium">{group.projectTitle ?? "Project title not provided"}</span><span className="block text-xs text-ink-soft">{formatFormationMethod(group.formationMethod)}</span></td>
                  <td className={tdClass}>{group.academicSessionName}</td>
                  <td className={tdClass}><div className="flex flex-wrap gap-2">{group.members.map(member => <span key={member.studentId} className="inline-flex items-center gap-1.5 text-xs"><Avatar name={member.fullName} size="xs" />{member.fullName}</span>)}</div></td>
                  <td className={tdClass}><StatusBadge status={group.status} /></td>
                  <td className={tdClass}>
                    {group.status === "Active" ? (
                      <div className="space-y-1">
                        {group.advisorName ? <Badge tone="sky">{group.advisorName}</Badge> : null}
                        <Select aria-label="Assign advisor" value={group.advisorId ?? ""} onChange={event => void doAssign(group.id, event.target.value)} disabled={busyId === group.id}>
                          <option value="">Assign / replace…</option>
                          {advisors.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
                        </Select>
                      </div>
                    ) : <span className="text-xs text-stone-400">{group.advisorName ?? "Not assigned"}</span>}
                  </td>
                  <td className={`${tdClass} text-right`}>
                    {tab === "proposals" ? (
                      <span className="inline-flex gap-2">
                        <Button size="sm" loading={busyId === group.id} onClick={() => void doProposalReview(group, "approved")}>Approve</Button>
                        <Button size="sm" variant="danger" disabled={busyId === group.id} onClick={() => void doProposalReview(group, "rejected")}>Reject</Button>
                      </span>
                    ) : (
                      <Button size="sm" variant="outline" disabled={busyId === group.id || group.status !== "Active"} onClick={() => void doArchive(group.id)}><Archive className="h-3.5 w-3.5" /> Archive</Button>
                    )}
                  </td>
                </tr>)}
              </tbody>
            ) : null}
          </table>
          {loading ? <p role="status" className="p-6 text-center text-sm text-ink-soft">Loading groups…</p> : null}
          {error ? <div className="p-6 text-center"><p role="alert" className="text-sm text-red-700">{error}</p><Button variant="outline" size="sm" className="mt-3" onClick={() => setReloadKey(key => key + 1)}>Retry</Button></div> : null}
          {!loading && !error && rows.length === 0 ? <div className="p-6"><EmptyState icon={<Users className="h-5 w-5" />} title={tab === "proposals" ? "No pending proposals" : "No groups found"} body={tab === "proposals" ? "Student project proposals will appear here." : "Create a group or adjust your search."} /></div> : null}
        </div>
        {!loading && !error && pageData ? <Pagination page={pageData.page} pageSize={pageData.pageSize} totalCount={pageData.totalCount} totalPages={pageData.totalPages} onPageChange={setPage} /> : null}
      </Card>

      <Modal open={createOpen} onClose={() => !creating && setCreateOpen(false)} title="Create group">
        <div className="space-y-4">
          <Field label="Academic session" required>
            {sessions.length > 0 ? (
              <Select value={sessionId} onChange={event => setSessionId(event.target.value)}>
                <option value="">Select academic session…</option>
                {sessions.map(session => (
                  <option key={session.id} value={session.id}>
                    {session.name} ({session.status})
                  </option>
                ))}
              </Select>
            ) : (
              <Input value="" readOnly aria-label="Academic session" placeholder="No academic session available. Create one under Sessions & Deadlines." />
            )}
          </Field>
          <Field label={`Students (${studentIds.length} selected; ${minGroupSize}–${maxGroupSize} required)`} required hint={`Choose ${minGroupSize}–${maxGroupSize} active students by name or registration number.`}>
            <Input value={studentFilter} onChange={event => setStudentFilter(event.target.value)} placeholder="Filter by name or registration prefix…" className="mb-2" />
            <div className="max-h-44 space-y-2 overflow-y-auto rounded-lg border border-line p-3">
              {filteredStudents.length === 0 ? (
                <p className="text-xs text-stone-500">No active students match.</p>
              ) : filteredStudents.map(item => {
                const checked = studentIds.includes(item.id);
                return (
                  <label key={item.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!checked && studentIds.length >= maxGroupSize}
                      onChange={event => setStudentIds(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id))}
                    />
                    {item.label}
                  </label>
                );
              })}
            </div>
          </Field>
          <Field label="Advisor (optional)">
            <Select value={advisorId} onChange={event => setAdvisorId(event.target.value)}>
              <option value="">Unassigned</option>
              {advisors.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </Select>
          </Field>
          <Field label="Project title (optional)"><Input value={projectTitle} onChange={event => setProjectTitle(event.target.value)} /></Field>
          <Field label="Project description"><Textarea value={description} onChange={event => setDescription(event.target.value)} rows={3} /></Field>
          {modalError ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{modalError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={creating} onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button loading={creating} disabled={!selectedSession || !selectedStudentCountIsValid} onClick={() => void createGroup()}>Create</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
