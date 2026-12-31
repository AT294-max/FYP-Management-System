"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Check, Plus, SlidersHorizontal, Trash2, X } from "lucide-react";
import { Pagination } from "@/components/admin/pagination";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, Select, StatusBadge, Textarea } from "@/components/ui";
import { useToast } from "@/hooks/use-toast";
import { createAdminSession, getAdminSessions, updateAdminSessionRules, type AcademicSessionRecord, type PagedResponse } from "@/services/admin-api";
import { createMilestone, deleteMilestone, getAdminDeadlineRequests, getAdminMilestones, getAdminProjects, reviewDeadlineChangeRequest, updateMilestone, type DeadlineChangeRequestRecord, type MilestoneRecord, type ProjectRecord } from "@/services/lifecycle-api";

const PAGE_SIZE = 20;

export default function SessionsPage() {
  const { toast } = useToast();
  const [sessions, setSessions] = useState<AcademicSessionRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [milestonesPage, setMilestonesPage] = useState<PagedResponse<MilestoneRecord> | null>(null);
  const [deadlineRequests, setDeadlineRequests] = useState<DeadlineChangeRequestRecord[]>([]);
  const [page, setPage] = useState(1);
  const [projectFilter, setProjectFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [busy, setBusy] = useState(false);

  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [sessionName, setSessionName] = useState("");
  const [sessionStart, setSessionStart] = useState("");
  const [sessionEnd, setSessionEnd] = useState("");
  const [sessionStatus, setSessionStatus] = useState<"Active" | "Upcoming" | "Archived">("Active");
  const [sessionMinGroup, setSessionMinGroup] = useState("2");
  const [sessionMaxGroup, setSessionMaxGroup] = useState("4");
  const [sessionEvalStart, setSessionEvalStart] = useState("");
  const [sessionEvalEnd, setSessionEvalEnd] = useState("");
  const [sessionBusy, setSessionBusy] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [rulesTarget, setRulesTarget] = useState<AcademicSessionRecord | null>(null);
  const [rulesStatus, setRulesStatus] = useState<"Active" | "Upcoming" | "Archived">("Active");
  const [rulesMinGroup, setRulesMinGroup] = useState("2");
  const [rulesMaxGroup, setRulesMaxGroup] = useState("4");
  const [rulesEvalStart, setRulesEvalStart] = useState("");
  const [rulesEvalEnd, setRulesEvalEnd] = useState("");
  const [rulesBusy, setRulesBusy] = useState(false);
  const [rulesError, setRulesError] = useState<string | null>(null);

  const [reviewingReqId, setReviewingReqId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void Promise.all([
      getAdminSessions(),
      getAdminProjects(1, 100),
      getAdminMilestones(page, PAGE_SIZE, projectFilter === "all" ? undefined : projectFilter),
      getAdminDeadlineRequests().catch(() => [] as DeadlineChangeRequestRecord[]),
    ])
      .then(([sessionList, projectPage, milestoneResult, reqRows]) => {
        if (!active) return;
        setSessions(sessionList);
        setProjects(projectPage.items);
        setMilestonesPage(milestoneResult);
        setDeadlineRequests(reqRows);
        if (!projectId && projectPage.items.length) setProjectId(projectPage.items[0].id);
      })
      .catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load sessions and milestones.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [page, projectFilter, reloadKey]);

  const milestones = milestonesPage?.items ?? [];

  const addMilestone = async () => {
    if (!projectId) return;
    setBusy(true);
    setActionError(null);
    try {
      await createMilestone({ projectId, title, description: description.trim() || undefined, dueDate });
      toast("success", "Milestone created", `“${title.trim()}” was added.`);
      setOpen(false);
      setTitle(""); setDescription(""); setDueDate("");
      setReloadKey(key => key + 1);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Could not create milestone.");
    } finally {
      setBusy(false);
    }
  };

  const addSession = async (event: React.FormEvent) => {
    event.preventDefault();
    setSessionBusy(true);
    setSessionError(null);
    try {
      const created = await createAdminSession({
        name: sessionName.trim(),
        startDate: sessionStart,
        endDate: sessionEnd,
        status: sessionStatus,
        minGroupSize: Number(sessionMinGroup) || 2,
        maxGroupSize: Number(sessionMaxGroup) || 4,
        evaluationStartDate: sessionEvalStart || undefined,
        evaluationEndDate: sessionEvalEnd || undefined,
      });
      toast("success", "Academic session created", `“${created.name}” has been created.`);
      setSessionModalOpen(false);
      setSessionName(""); setSessionStart(""); setSessionEnd("");
      setSessionMinGroup("2"); setSessionMaxGroup("4"); setSessionEvalStart(""); setSessionEvalEnd("");
      setReloadKey(key => key + 1);
    } catch (reason) {
      setSessionError(reason instanceof Error ? reason.message : "Could not create academic session.");
    } finally {
      setSessionBusy(false);
    }
  };

  const openRulesModal = (session: AcademicSessionRecord) => {
    setRulesTarget(session);
    setRulesStatus((session.status as "Active" | "Upcoming" | "Archived") || "Active");
    setRulesMinGroup(String(session.minGroupSize ?? 2));
    setRulesMaxGroup(String(session.maxGroupSize ?? 4));
    setRulesEvalStart(session.evaluationStartDate ?? "");
    setRulesEvalEnd(session.evaluationEndDate ?? "");
    setRulesError(null);
  };

  const saveRules = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!rulesTarget) return;
    setRulesBusy(true);
    setRulesError(null);
    try {
      await updateAdminSessionRules(rulesTarget.id, {
        status: rulesStatus,
        minGroupSize: Number(rulesMinGroup) || 2,
        maxGroupSize: Number(rulesMaxGroup) || 4,
        evaluationStartDate: rulesEvalStart || null,
        evaluationEndDate: rulesEvalEnd || null,
      });
      toast("success", "Academic rules updated", `Rules for “${rulesTarget.name}” saved.`);
      setRulesTarget(null);
      setReloadKey(key => key + 1);
    } catch (reason) {
      setRulesError(reason instanceof Error ? reason.message : "Could not update academic rules.");
    } finally {
      setRulesBusy(false);
    }
  };

  const handleDeadlineDecision = async (req: DeadlineChangeRequestRecord, decision: "Approved" | "Rejected") => {
    setReviewingReqId(req.id);
    setActionError(null);
    try {
      await reviewDeadlineChangeRequest(req.id, { decision });
      toast("success", `Deadline request ${decision.toLowerCase()}`, `“${req.milestoneTitle}” updated.`);
      setReloadKey(key => key + 1);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Could not review deadline change request.");
    } finally {
      setReviewingReqId(null);
    }
  };

  const setStatus = async (milestone: MilestoneRecord, status: "Pending" | "Completed") => {
    setActionError(null);
    try {
      await updateMilestone(milestone.id, { title: milestone.title, description: milestone.description ?? undefined, dueDate: milestone.dueDate, status });
      setReloadKey(key => key + 1);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Could not update milestone.");
    }
  };

  const remove = async (milestoneId: string) => {
    setActionError(null);
    try {
      await deleteMilestone(milestoneId);
      toast("info", "Milestone deleted", "Milestone removed from project.");
      setReloadKey(key => key + 1);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Could not delete milestone.");
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Sessions & Milestones</h2>
          <p className="mt-1 text-sm text-ink-soft">View academic sessions, important deadlines, and project milestones.</p>
        </div>
        <Button variant="outline" onClick={() => { setSessionError(null); setSessionModalOpen(true); }}>
          <Plus className="h-4 w-4" /> Add academic session
        </Button>
      </div>

      {/* Academic Sessions */}
      <Card>
        <CardHeader title="Academic sessions" subtitle="Active, upcoming, and archived academic terms" />
        {loading ? <p role="status" className="p-5 text-sm text-ink-soft">Loading sessions…</p> : null}
        {!loading && !error && sessions.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={<CalendarClock className="h-5 w-5" />} title="No academic sessions" body="Create an active academic session so students can propose groups." />
          </div>
        ) : (
          <ul className="divide-y divide-line/70">
            {sessions.map(session => (
              <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="font-semibold text-ink">{session.name}</p>
                  <p className="mt-1 text-xs text-ink-soft">
                    Start date: {new Date(`${session.startDate}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })} · End date: {new Date(`${session.endDate}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })} · Group size: {session.minGroupSize ?? 2}–{session.maxGroupSize ?? 4} · Evaluation window:{" "}
                    {session.evaluationStartDate && session.evaluationEndDate
                      ? `${new Date(`${session.evaluationStartDate}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })} – ${new Date(`${session.evaluationEndDate}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}`
                      : "Unrestricted"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={session.status.toLowerCase()} />
                  <Button size="sm" variant="outline" onClick={() => openRulesModal(session)}>
                    <SlidersHorizontal className="h-3.5 w-3.5" /> Rules
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Advisor Deadline Change Requests */}
      <Card>
        <CardHeader
          title="Deadline change requests"
          subtitle="Advisor requests to adjust official milestone due dates"
        />
        {!loading && deadlineRequests.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={<CalendarClock className="h-5 w-5" />} title="No deadline change requests" body="Requests submitted by advisors will appear here for approval." />
          </div>
        ) : (
          <ul className="divide-y divide-line/70">
            {deadlineRequests.map(req => (
              <li key={req.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink">{req.milestoneTitle}</p>
                    <StatusBadge status={req.status.toLowerCase()} />
                  </div>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {req.projectTitle} · Requested by {req.requestedByAdvisorName} · {req.currentDueDate} → <span className="font-semibold text-ink">{req.requestedDueDate}</span>
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">Reason: {req.reason}</p>
                </div>
                {req.status === "Pending" ? (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      loading={reviewingReqId === req.id}
                      onClick={() => void handleDeadlineDecision(req, "Rejected")}
                    >
                      <X className="h-3.5 w-3.5" /> Reject
                    </Button>
                    <Button
                      size="sm"
                      loading={reviewingReqId === req.id}
                      onClick={() => void handleDeadlineDecision(req, "Approved")}
                    >
                      <Check className="h-3.5 w-3.5" /> Approve
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Project Milestones */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select value={projectFilter} onChange={event => { setPage(1); setProjectFilter(event.target.value); }} className="max-w-lg">
          <option value="all">All projects</option>
          {projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}
        </Select>
        <Button disabled={!projects.length} onClick={() => { setProjectId(projectFilter === "all" ? projects[0]?.id ?? "" : projectFilter); setActionError(null); setOpen(true); }}>
          <Plus className="h-4 w-4" /> Add milestone
        </Button>
      </div>

      {actionError ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{actionError}</p> : null}

      <Card>
        <CardHeader title="Project milestones" subtitle={`${milestonesPage?.totalCount ?? 0} total records`} />
        {loading ? <p role="status" className="p-5 text-sm text-ink-soft">Loading milestones…</p> : null}
        {error ? <div className="p-5 text-sm text-red-700">{error}<button type="button" className="ml-3 underline" onClick={() => setReloadKey(key => key + 1)}>Retry</button></div> : null}
        {!loading && !error && !milestones.length ? <div className="p-6"><EmptyState icon={<CalendarClock className="h-5 w-5" />} title="No milestones" body="Create a milestone for an existing project." /></div> : null}
        {!loading && !error ? (
          <ul className="divide-y divide-line/70">
            {milestones.map(milestone => (
              <li key={milestone.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-ink">{milestone.title}</p>
                    <Badge tone={milestone.status === "Completed" ? "brand" : "stone"}>{milestone.status}</Badge>
                  </div>
                  <p className="text-xs text-ink-soft">{projects.find(project => project.id === milestone.projectId)?.title ?? milestone.projectId} · due {milestone.dueDate}</p>
                  {milestone.description ? <p className="mt-1 text-xs text-ink-soft">{milestone.description}</p> : null}
                </div>
                <Select value={milestone.status} onChange={event => void setStatus(milestone, event.target.value as "Pending" | "Completed")} className="w-36">
                  <option value="Pending">Pending</option>
                  <option value="Completed">Completed</option>
                </Select>
                <button type="button" aria-label={`Delete ${milestone.title}`} onClick={() => void remove(milestone.id)} className="rounded-lg p-2 text-ink-soft hover:bg-red-50 hover:text-red-700">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {!loading && !error && milestonesPage ? (
          <Pagination page={milestonesPage.page} pageSize={milestonesPage.pageSize} totalCount={milestonesPage.totalCount} totalPages={milestonesPage.totalPages} onPageChange={setPage} />
        ) : null}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Add project milestone">
        <div className="space-y-4">
          <Field label="Project" required><Select value={projectId} onChange={event => setProjectId(event.target.value)}>{projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}</Select></Field>
          <Field label="Title" required><Input value={title} onChange={event => setTitle(event.target.value)} /></Field>
          <Field label="Description"><Textarea rows={3} value={description} onChange={event => setDescription(event.target.value)} /></Field>
          <Field label="Due date" required><Input type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} /></Field>
          {actionError ? <p role="alert" className="text-sm text-red-700">{actionError}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button loading={busy} disabled={!projectId || !title.trim() || !dueDate} onClick={() => void addMilestone()}>Create milestone</Button></div>
        </div>
      </Modal>

      <Modal open={sessionModalOpen} onClose={() => !sessionBusy && setSessionModalOpen(false)} title="Add academic session">
        <form onSubmit={(e) => void addSession(e)} className="space-y-4">
          <Field label="Session name" required><Input value={sessionName} onChange={e => setSessionName(e.target.value)} placeholder="e.g. Fall 2026" required maxLength={100} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start date" required><Input type="date" value={sessionStart} onChange={e => setSessionStart(e.target.value)} required /></Field>
            <Field label="End date" required><Input type="date" value={sessionEnd} onChange={e => setSessionEnd(e.target.value)} required /></Field>
          </div>
          <Field label="Status" required>
            <Select value={sessionStatus} onChange={e => setSessionStatus(e.target.value as "Active" | "Upcoming" | "Archived")}>
              <option value="Active">Active</option>
              <option value="Upcoming">Upcoming</option>
              <option value="Archived">Archived</option>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Min group size" required><Input type="number" min={1} max={10} value={sessionMinGroup} onChange={e => setSessionMinGroup(e.target.value)} required /></Field>
            <Field label="Max group size" required><Input type="number" min={1} max={10} value={sessionMaxGroup} onChange={e => setSessionMaxGroup(e.target.value)} required /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Evaluation start (optional)"><Input type="date" value={sessionEvalStart} onChange={e => setSessionEvalStart(e.target.value)} /></Field>
            <Field label="Evaluation end (optional)"><Input type="date" value={sessionEvalEnd} onChange={e => setSessionEvalEnd(e.target.value)} /></Field>
          </div>
          {sessionError ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{sessionError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={sessionBusy} onClick={() => setSessionModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={sessionBusy} disabled={!sessionName.trim() || !sessionStart || !sessionEnd}>Create session</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(rulesTarget)} onClose={() => !rulesBusy && setRulesTarget(null)} title={`Academic rules · ${rulesTarget?.name ?? ""}`}>
        <form onSubmit={(e) => void saveRules(e)} className="space-y-4">
          <Field label="Status" required>
            <Select value={rulesStatus} onChange={e => setRulesStatus(e.target.value as "Active" | "Upcoming" | "Archived")}>
              <option value="Active">Active</option>
              <option value="Upcoming">Upcoming</option>
              <option value="Archived">Archived</option>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Min group size" required><Input type="number" min={1} max={10} value={rulesMinGroup} onChange={e => setRulesMinGroup(e.target.value)} required /></Field>
            <Field label="Max group size" required><Input type="number" min={1} max={10} value={rulesMaxGroup} onChange={e => setRulesMaxGroup(e.target.value)} required /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Evaluation window start"><Input type="date" value={rulesEvalStart} onChange={e => setRulesEvalStart(e.target.value)} /></Field>
            <Field label="Evaluation window end"><Input type="date" value={rulesEvalEnd} onChange={e => setRulesEvalEnd(e.target.value)} /></Field>
          </div>
          {rulesError ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{rulesError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={rulesBusy} onClick={() => setRulesTarget(null)}>Cancel</Button>
            <Button type="submit" loading={rulesBusy}>Save rules</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
