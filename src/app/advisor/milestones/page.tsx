"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarCheck, CalendarClock, CircleCheck, Plus, RotateCcw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { MilestoneAvlIndex, milestoneKey } from "@/lib/milestone-avl-index";
import { orderByDateAsc } from "@/lib/priority-queue";
import { cn, daysUntil, formatDate } from "@/lib/utils";
import {
  createAdvisorMilestone,
  createDeadlineChangeRequest,
  getAdvisorDeadlineRequests,
  getAdvisorGroupMilestones,
  getAdvisorGroups,
  updateAdvisorMilestone,
  type AdvisorGroup,
  type DeadlineChangeRequestRecord,
  type MilestoneRecord,
} from "@/services/lifecycle-api";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, Select, StatusBadge, Textarea } from "@/components/ui";

export default function AdvisorMilestonesPage() {
  const { toast } = useToast();
  const [groups, setGroups] = useState<AdvisorGroup[]>([]);
  const [milestones, setMilestones] = useState<MilestoneRecord[]>([]);
  const [deadlineRequests, setDeadlineRequests] = useState<DeadlineChangeRequestRecord[]>([]);
  const [groupFilter, setGroupFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ groupId: "", title: "", description: "", dueDate: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);

  const [reqTarget, setReqTarget] = useState<MilestoneRecord | null>(null);
  const [reqDueDate, setReqDueDate] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [reqBusy, setReqBusy] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void Promise.all([
      getAdvisorGroups(),
      getAdvisorDeadlineRequests().catch(() => [] as DeadlineChangeRequestRecord[]),
    ])
      .then(async ([groupRows, reqRows]) => {
        const milestoneLists = await Promise.all(
          groupRows.map(g => getAdvisorGroupMilestones(g.groupId).catch(() => [] as MilestoneRecord[])),
        );
        if (!active) return;
        setGroups(groupRows);
        setMilestones(milestoneLists.flat());
        setDeadlineRequests(reqRows);
      })
      .catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load milestones.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [reloadKey]);

  // DSA: AVL tree for O(log n + k) due-date range queries + MinHeap for urgency ordering.
  const milestoneIndex = useMemo(
    () => new MilestoneAvlIndex(milestones, m => milestoneKey(m.dueDate, m.id)),
    [milestones],
  );

  const visibleMilestones = useMemo(() => {
    const ranged = milestoneIndex.range(fromDate ? `${fromDate}|` : "", toDate ? `${toDate}|\uffff` : "\uffff");
    const byGroup = groupFilter === "all"
      ? ranged
      : ranged.filter(m => groups.find(g => g.groupId === groupFilter)?.projectId === m.projectId);
    return orderByDateAsc(byGroup, m => m.dueDate);
  }, [milestoneIndex, fromDate, toDate, groupFilter, groups]);

  const openModal = () => {
    const firstWithProject = groups.find(g => g.projectId) ?? groups[0];
    setForm({ groupId: firstWithProject?.groupId ?? "", title: "", description: "", dueDate: "" });
    setFormError(null);
    setOpen(true);
  };

  const save = async () => {
    if (!form.groupId) return;
    setBusy(true);
    setFormError(null);
    try {
      await createAdvisorMilestone(form.groupId, {
        title: form.title,
        description: form.description.trim() || undefined,
        dueDate: form.dueDate,
      });
      toast("success", "Milestone created", "Saved to PostgreSQL for this group's project.");
      setOpen(false);
      setReloadKey(k => k + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save milestone.");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (milestone: MilestoneRecord, completed: boolean) => {
    setToggling(milestone.id);
    try {
      await updateAdvisorMilestone(milestone.id, {
        title: milestone.title,
        description: milestone.description ?? undefined,
        dueDate: milestone.dueDate,
        status: completed ? "Completed" : "Pending",
      });
      toast(completed ? "success" : "info", completed ? "Milestone completed" : "Milestone reopened");
      setReloadKey(k => k + 1);
    } catch (err) {
      toast("error", "Could not update milestone", err instanceof Error ? err.message : undefined);
    } finally {
      setToggling(null);
    }
  };

  const openDeadlineModal = (milestone: MilestoneRecord) => {
    setReqTarget(milestone);
    setReqDueDate(milestone.dueDate);
    setReqReason("");
    setReqError(null);
  };

  const submitDeadlineRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reqTarget) return;
    setReqBusy(true);
    setReqError(null);
    try {
      await createDeadlineChangeRequest(reqTarget.id, {
        requestedDueDate: reqDueDate,
        reason: reqReason.trim(),
      });
      toast("success", "Deadline request submitted", "Sent to coordinator for approval.");
      setReqTarget(null);
      setReloadKey(k => k + 1);
    } catch (err) {
      setReqError(err instanceof Error ? err.message : "Could not submit deadline request.");
    } finally {
      setReqBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Milestones</h2>
          <p className="mt-1 text-sm text-ink-soft">Checkpoints for your assigned groups, indexed by AVL range and ordered by Min-Heap.</p>
        </div>
        <Button onClick={openModal} disabled={groups.filter(g => g.projectId).length === 0}>
          <Plus className="h-4 w-4" /> Add milestone
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setGroupFilter("all")}
          className={cn("rounded-full border px-4 py-2 text-[13px] font-medium transition", groupFilter === "all" ? "border-brand-600 bg-brand-700 text-white" : "border-line bg-white text-ink-soft hover:border-brand-300")}
        >
          All groups
        </button>
        {groups.map(group => (
          <button
            key={group.groupId}
            type="button"
            onClick={() => setGroupFilter(group.groupId)}
            className={cn("rounded-full border px-4 py-2 text-[13px] font-medium transition", groupFilter === group.groupId ? "border-brand-600 bg-brand-700 text-white" : "border-line bg-white text-ink-soft hover:border-brand-300")}
          >
            {group.projectTitle ?? group.groupId.slice(0, 8)}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Due from"><Input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} /></Field>
        <Field label="Due through"><Input type="date" value={toDate} onChange={e => setToDate(e.target.value)} /></Field>
      </div>

      {loading ? <p role="status" className="text-sm text-ink-soft">Loading milestones…</p> : null}
      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
          <button type="button" className="ml-3 font-semibold underline" onClick={() => setReloadKey(k => k + 1)}>Retry</button>
        </div>
      ) : null}

      {!loading && !error ? (
        <Card>
          <CardHeader title={`${visibleMilestones.length} milestone${visibleMilestones.length === 1 ? "" : "s"}`} subtitle="Priority-ordered by due date" />
          <ul className="divide-y divide-line/70">
            {visibleMilestones.length === 0 ? (
              <li className="p-6">
                <EmptyState icon={<CalendarCheck className="h-5 w-5" />} title="No milestones match" body="Create a milestone or clear your filters." />
              </li>
            ) : (
              visibleMilestones.map(milestone => {
                const group = groups.find(g => g.projectId === milestone.projectId);
                const days = daysUntil(milestone.dueDate);
                const done = milestone.status.toLowerCase() === "completed";
                return (
                  <li key={milestone.id} className="flex items-start gap-4 px-5 py-4 sm:px-6">
                    <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-xl", done ? "bg-brand-50 text-brand-700" : days < 0 ? "bg-red-50 text-red-600" : "bg-sky-50 text-sky-700")}>
                      <CalendarClock className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={cn("text-sm font-semibold text-ink", done && "line-through opacity-60")}>{milestone.title}</p>
                        {group?.projectTitle ? <Badge tone="stone">{group.projectTitle}</Badge> : null}
                        <Badge tone={done ? "brand" : "stone"}>{milestone.status}</Badge>
                      </div>
                      {milestone.description ? <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{milestone.description}</p> : null}
                      <p className="mt-1 text-xs font-medium text-stone-500">
                        Due {formatDate(milestone.dueDate)}
                        {!done ? (days < 0 ? ` · ${Math.abs(days)}d overdue` : ` · ${days}d left`) : milestone.completedAt ? ` · Done ${formatDate(milestone.completedAt)}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!done ? (
                        <Button size="sm" variant="outline" onClick={() => openDeadlineModal(milestone)}>
                          Request change
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant={done ? "ghost" : "outline"}
                        loading={toggling === milestone.id}
                        onClick={() => void toggle(milestone, !done)}
                      >
                        {done ? <RotateCcw className="h-3.5 w-3.5" /> : <CircleCheck className="h-3.5 w-3.5" />}
                        {done ? "Reopen" : "Mark complete"}
                      </Button>
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </Card>
      ) : null}

      <Card>
        <CardHeader title="My deadline change requests" subtitle="Requests sent to coordinator for official milestone adjustments" />
        {deadlineRequests.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={<CalendarClock className="h-5 w-5" />} title="No deadline requests" body="Use Request change on an open milestone to ask for an official date change." />
          </div>
        ) : (
          <ul className="divide-y divide-line/70">
            {deadlineRequests.map(req => (
              <li key={req.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-ink">{req.milestoneTitle}</p>
                    <StatusBadge status={req.status.toLowerCase()} />
                  </div>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {req.projectTitle} · {req.currentDueDate} → <span className="font-semibold text-ink">{req.requestedDueDate}</span>
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">Reason: {req.reason}</p>
                  {req.reviewNotes ? <p className="mt-0.5 text-xs text-brand-700">Admin note: {req.reviewNotes}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal open={open} onClose={() => !busy && setOpen(false)} title="Add project milestone">
        <div className="space-y-4">
          <Field label="Assigned group" required>
            <Select value={form.groupId} onChange={e => setForm({ ...form, groupId: e.target.value })}>
              {groups.filter(g => g.projectId).map(group => (
                <option key={group.groupId} value={group.groupId}>{group.projectTitle}</option>
              ))}
            </Select>
          </Field>
          <Field label="Title" required>
            <Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. Architecture & prototype sign-off" />
          </Field>
          <Field label="Description">
            <Textarea rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Deliverables and acceptance criteria" />
          </Field>
          <Field label="Due date" required>
            <Input type="date" value={form.dueDate} onChange={e => setForm({ ...form, dueDate: e.target.value })} />
          </Field>
          {formError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{formError}</p> : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => void save()} loading={busy} disabled={!form.title.trim() || !form.dueDate}>Add milestone</Button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(reqTarget)} onClose={() => !reqBusy && setReqTarget(null)} title={`Request deadline change · ${reqTarget?.title ?? ""}`}>
        <form onSubmit={(e) => void submitDeadlineRequest(e)} className="space-y-4">
          <Field label="Current due date">
            <Input value={reqTarget?.dueDate ?? ""} disabled />
          </Field>
          <Field label="Requested due date" required>
            <Input type="date" value={reqDueDate} onChange={e => setReqDueDate(e.target.value)} required />
          </Field>
          <Field label="Reason" required>
            <Textarea rows={3} value={reqReason} onChange={e => setReqReason(e.target.value)} placeholder="Explain why the official deadline should be changed" required maxLength={500} />
          </Field>
          {reqError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{reqError}</p> : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" disabled={reqBusy} onClick={() => setReqTarget(null)}>Cancel</Button>
            <Button type="submit" loading={reqBusy} disabled={!reqDueDate || !reqReason.trim()}>Submit request</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
