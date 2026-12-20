"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Award, CalendarCheck, FileSearch, FileText, Users } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { orderByDateAsc } from "@/lib/priority-queue";
import { formatDate, relativeTime } from "@/lib/utils";
import {
  getAdvisorEvaluations,
  getAdvisorGroupMilestones,
  getAdvisorGroups,
  getAdvisorGroupSubmissions,
  getAdvisorOverdueMilestones,
  type AdvisorGroup,
  type EvaluationRecord,
  type MilestoneRecord,
  type SubmissionRecord,
} from "@/services/lifecycle-api";
import type { OverdueMilestoneRecord } from "@/services/admin-api";
import { AvatarStack, Badge, Button, Card, CardHeader, EmptyState, StatCard, StatusBadge } from "@/components/ui";

export default function AdvisorDashboard() {
  const { user } = useAuth();
  const [groups, setGroups] = useState<AdvisorGroup[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [milestones, setMilestones] = useState<MilestoneRecord[]>([]);
  const [overdueMilestones, setOverdueMilestones] = useState<OverdueMilestoneRecord[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    void Promise.all([
      getAdvisorGroups(),
      getAdvisorEvaluations(),
      getAdvisorOverdueMilestones(5).catch(() => [] as OverdueMilestoneRecord[]),
    ])
      .then(async ([groupRows, evalRows, overdueRows]) => {
        const [subLists, milestoneLists] = await Promise.all([
          Promise.all(groupRows.map(g => getAdvisorGroupSubmissions(g.groupId).catch(() => [] as SubmissionRecord[]))),
          Promise.all(groupRows.map(g => getAdvisorGroupMilestones(g.groupId).catch(() => [] as MilestoneRecord[]))),
        ]);
        if (!active) return;
        setGroups(groupRows);
        setSubmissions(subLists.flat().sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)));
        setMilestones(milestoneLists.flat());
        setEvaluations(evalRows);
        setOverdueMilestones(overdueRows);
      })
      .catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load advisor dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [reloadKey]);

  const pending = useMemo(
    () => submissions.filter(s => ["submitted", "pendingreview", "pending-review"].includes(s.status.toLowerCase().replaceAll("-", ""))),
    [submissions],
  );
  const openMilestones = useMemo(
    () => orderByDateAsc(milestones.filter(m => m.status.toLowerCase() !== "completed"), m => m.dueDate),
    [milestones],
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-brand-700">Advisor Workspace</p>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">
            Welcome back, {user?.name ?? "Advisor"}
          </h2>
        </div>
        <Badge tone="sky">Scoped strictly to your assigned groups</Badge>
      </div>

      {loading ? <p role="status" className="text-sm text-ink-soft">Loading advisor workspace…</p> : null}
      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
          <button type="button" className="ml-3 font-semibold underline" onClick={() => setReloadKey(k => k + 1)}>Retry</button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={<Users className="h-5 w-5" />} label="Assigned groups" value={groups.length} tone="brand" sub="Active assignments" />
        <StatCard icon={<FileSearch className="h-5 w-5" />} label="Pending reviews" value={pending.length} tone="amber" sub={pending.length ? "Waiting on your decision" : "All caught up"} />
        <StatCard icon={<CalendarCheck className="h-5 w-5" />} label="Open milestones" value={openMilestones.length} tone="sky" sub="Across your groups" />
        <StatCard icon={<Award className="h-5 w-5" />} label="Evaluations submitted" value={evaluations.length} tone="violet" sub="Rubric assessments" />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="Review queue"
            subtitle="Submissions waiting for your decision"
            action={
              <Link href="/advisor/submissions" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
                All submissions <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="divide-y divide-line/70">
            {pending.length === 0 ? (
              <div className="p-6">
                <EmptyState icon={<FileSearch className="h-5 w-5" />} title="Nothing to review" body="New submissions from your assigned groups will appear here." />
              </div>
            ) : (
              pending.map(submission => {
                const group = groups.find(g => g.projectId === submission.projectId);
                return (
                  <div key={submission.id} className="flex items-center gap-4 px-5 py-4 sm:px-6">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-red-50 text-red-700">
                      <FileText className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{submission.fileName ?? submission.type}</p>
                      <p className="mt-0.5 text-xs text-ink-soft">
                        {group?.projectTitle ?? "Project"} · {submission.type} v{submission.version}
                      </p>
                    </div>
                    <span className="hidden shrink-0 text-[11px] font-medium text-stone-400 sm:block">{relativeTime(submission.submittedAt)}</span>
                    <Link href="/advisor/submissions">
                      <Button size="sm" variant="outline">Review</Button>
                    </Link>
                  </div>
                );
              })
            )}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Your groups"
            subtitle="Current supervision"
            action={
              <Link href="/advisor/groups" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
                Details <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="space-y-3 px-5 py-5 sm:px-6">
            {groups.length === 0 ? (
              <EmptyState icon={<Users className="h-5 w-5" />} title="No assigned groups" body="Groups assigned to you by the coordinator will appear here." />
            ) : (
              groups.map(group => {
                const nextMilestone = openMilestones.find(m => m.projectId === group.projectId);
                const latestSub = submissions.find(s => s.projectId === group.projectId);
                return (
                  <Link key={group.groupId} href="/advisor/groups" className="block rounded-xl border border-line p-4 transition hover:border-brand-300 hover:bg-brand-50/40">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-ink">{group.projectTitle ?? "Project not specified"}</p>
                      {group.projectStatus ? <StatusBadge status={group.projectStatus.toLowerCase()} /> : null}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <AvatarStack names={group.members.map(m => m.fullName)} max={4} />
                      {latestSub ? <StatusBadge status={latestSub.status.toLowerCase()} /> : <span className="text-[11px] text-stone-400">No submissions</span>}
                    </div>
                    {nextMilestone ? (
                      <p className="mt-2.5 truncate rounded-lg bg-cream px-2.5 py-1.5 text-[11px] text-ink-soft">
                        Next milestone: <span className="font-medium text-ink">{nextMilestone.title}</span>
                      </p>
                    ) : null}
                  </Link>
                );
              })
            )}
          </div>
        </Card>
      </div>
      <Card>
        <CardHeader
          title="Overdue milestones"
          subtitle="Assigned group milestones past their due date"
          action={
            <Link href="/advisor/milestones" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
              Manage milestones <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        />
        {overdueMilestones.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={<CalendarCheck className="h-5 w-5" />} title="No overdue milestones" body="All milestones for your assigned groups are on schedule." />
          </div>
        ) : (
          <div className="divide-y divide-line/70">
            {overdueMilestones.map(item => (
              <div key={item.milestoneId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700">
                    <AlertTriangle className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{item.milestoneTitle}</p>
                    <p className="truncate text-xs text-ink-soft">
                      {item.projectTitle} · Due {formatDate(item.dueDate)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="amber">{item.daysOverdue}d overdue</Badge>
                  <StatusBadge status={item.status.toLowerCase()} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
