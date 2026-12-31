"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarCheck, CircleCheck } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, Field, Input } from "@/components/ui";
import { cn, daysUntil, formatDate } from "@/lib/utils";
import { getMyProjects, getProjectMilestones, type MilestoneRecord, type ProjectRecord } from "@/services/lifecycle-api";
import { milestoneKey, MilestoneAvlIndex } from "@/lib/milestone-avl-index";

export default function MilestonesPage() {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [milestones, setMilestones] = useState<MilestoneRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true); setError(null);
    void getMyProjects().then(async rows => {
      const lists = await Promise.all(rows.map(project => getProjectMilestones(project.id)));
      if (active) { setProjects(rows); setMilestones(lists.flat()); }
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Could not load milestones."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  const milestoneIndex = useMemo(() => new MilestoneAvlIndex(milestones, item => milestoneKey(item.dueDate, item.id)), [milestones]);
  const visibleMilestones = useMemo(() => milestoneIndex.range(
    fromDate ? `${fromDate}|` : "",
    toDate ? `${toDate}|\uffff` : "\uffff",
  ), [milestoneIndex, fromDate, toDate]);
  const completeCount = visibleMilestones.filter(item => item.status.toLowerCase() === "completed").length;
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Milestones</h2><p className="mt-1 text-sm text-ink-soft">Milestones recorded against your projects.</p></div>{!loading && !error && milestones.length ? <Badge tone="brand">{completeCount}/{milestones.length} completed</Badge> : null}</div>
      {loading ? <p role="status" className="text-sm text-ink-soft">Loading project milestones…</p> : null}
      {error ? <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}<button type="button" className="ml-3 font-semibold underline" onClick={() => setReloadKey(key => key + 1)}>Retry</button></div> : null}
      {!loading && !error && projects.length === 0 ? <Card className="p-6"><EmptyState title="No project yet" body="Milestones appear when your group has a project." /></Card> : null}
      {!loading && !error && milestones.length > 0 ? <div className="grid gap-3 sm:grid-cols-2"><Field label="Due from"><Input type="date" value={fromDate} onChange={event => setFromDate(event.target.value)} /></Field><Field label="Due through"><Input type="date" value={toDate} onChange={event => setToDate(event.target.value)} /></Field></div> : null}
      {!loading && !error && projects.length > 0 && milestones.length === 0 ? <Card className="p-6"><EmptyState icon={<CalendarCheck className="h-5 w-5" />} title="No milestones set" body="There are no milestone records for your projects yet." /></Card> : null}
      {!loading && !error && milestones.length > 0 && visibleMilestones.length === 0 ? <Card className="p-6"><EmptyState title="No milestones in this date range" body="Adjust or clear the due-date filters." /></Card> : null}
      {projects.map(project => {
        const rows = visibleMilestones.filter(milestone => milestone.projectId === project.id);
        if (!rows.length) return null;
        return <Card key={project.id}>
          <CardHeader title={project.title} subtitle="Project milestone schedule" />
          <ol className="relative px-5 py-6 sm:px-8">
            {rows.map(milestone => {
              const done = milestone.status.toLowerCase() === "completed";
              const days = daysUntil(milestone.dueDate);
              return <li key={milestone.id} className="flex gap-5 border-b border-line/60 py-4 last:border-0">
                <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full", done ? "bg-brand-600 text-white" : "bg-sky-50 text-sky-700")}>{done ? <CircleCheck className="h-5 w-5" /> : <CalendarCheck className="h-5 w-5" />}</span>
                <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold text-ink">{milestone.title}</p><Badge tone={done ? "brand" : "stone"}>{milestone.status}</Badge></div><p className="mt-1 text-sm text-ink-soft">{milestone.description ?? "No description recorded."}</p><p className="mt-2 text-xs text-stone-500">Due {formatDate(milestone.dueDate)}{done && milestone.completedAt ? ` · completed ${formatDate(milestone.completedAt)}` : !done ? (days < 0 ? ` · ${Math.abs(days)}d overdue` : ` · ${days}d left`) : ""}</p></div>
              </li>;
            })}
          </ol>
        </Card>;
      })}
      <p className="text-xs text-stone-500">Official session deadlines are separate from project milestones; no session deadline API is available in this integration.</p>
    </div>
  );
}
