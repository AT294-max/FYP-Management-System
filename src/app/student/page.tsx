"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Award, CalendarCheck, FileText, FileUp, Lightbulb, MessageSquareText, Target } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { orderByDateAsc } from "@/lib/priority-queue";
import { cn, daysUntil, formatDate, formatDateTime, relativeTime } from "@/lib/utils";
import {
  getMyGroups,
  getMyProjects,
  getProjectMilestones,
  getProjectSubmissionHistory,
  getStudentProjectEvaluations,
  type EvaluationRecord,
  type GroupWorkflow,
  type MilestoneRecord,
  type ProjectRecord,
  type SubmissionRecord,
} from "@/services/lifecycle-api";
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ProgressBar, StatCard, StatusBadge } from "@/components/ui";

export default function StudentDashboard() {
  const { user } = useAuth();
  const [groups, setGroups] = useState<GroupWorkflow[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [milestones, setMilestones] = useState<MilestoneRecord[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [publishedEvaluations, setPublishedEvaluations] = useState<EvaluationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    void Promise.all([getMyGroups(), getMyProjects()])
      .then(async ([groupRows, projectRows]) => {
        const activeProjects = projectRows;
        const [milestoneLists, submissionLists, evalLists] = await Promise.all([
          Promise.all(activeProjects.map(p => getProjectMilestones(p.id).catch(() => [] as MilestoneRecord[]))),
          Promise.all(activeProjects.map(p => getProjectSubmissionHistory(p.id).catch(() => [] as SubmissionRecord[]))),
          Promise.all(activeProjects.map(p => getStudentProjectEvaluations(p.id).catch(() => [] as EvaluationRecord[]))),
        ]);
        if (!active) return;
        setGroups(groupRows);
        setProjects(projectRows);
        setMilestones(milestoneLists.flat());
        setSubmissions(submissionLists.flat());
        setPublishedEvaluations(evalLists.flat());
      })
      .catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load your dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [reloadKey]);

  const activeGroup = groups.find(g => g.status.toLowerCase() === "active");
  const pendingProposal = groups.find(g => g.formationMethod === "StudentProposal" && g.status.toLowerCase() === "pending");
  const project = projects.find(p => p.groupId === activeGroup?.id) ?? projects[0];

  const doneMilestones = milestones.filter(m => m.status.toLowerCase() === "completed").length;
  const progressPct = milestones.length > 0 ? Math.round((doneMilestones / milestones.length) * 100) : 0;

  // DSA: Binary Min-Heap orders open milestones by earliest due date first.
  const openMilestones = useMemo(
    () => orderByDateAsc(milestones.filter(m => m.status.toLowerCase() !== "completed"), m => m.dueDate).slice(0, 5),
    [milestones],
  );
  const nextMilestone = openMilestones[0];

  const recentFeedback = useMemo(
    () =>
      submissions
        .flatMap(s => s.reviews.map(r => ({ submission: s, review: r })))
        .sort((a, b) => b.review.reviewedAt.localeCompare(a.review.reviewedAt))
        .slice(0, 3),
    [submissions],
  );

  const publishedEval = publishedEvaluations[0];
  const publishedTotal = publishedEval ? publishedEval.scores.reduce((sum, s) => sum + s.awardedMarks, 0) : null;
  const publishedMax = publishedEval ? publishedEval.scores.reduce((sum, s) => sum + s.maximumMarks, 0) : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-brand-700">{activeGroup?.academicSessionName ?? "Student Portal"}</p>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">
            Welcome back, {user?.name.split(" ")[0] ?? "Student"}
          </h2>
        </div>
        {activeGroup ? (
          <Badge tone="violet">{activeGroup.academicSessionName} · Active group</Badge>
        ) : pendingProposal ? (
          <Badge tone="amber">Proposal pending review</Badge>
        ) : (
          <Badge tone="amber">No active group yet</Badge>
        )}
      </div>

      {loading ? <p role="status" className="text-sm text-ink-soft">Loading your workspace…</p> : null}
      {error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
          <button type="button" className="ml-3 font-semibold underline" onClick={() => setReloadKey(k => k + 1)}>Retry</button>
        </div>
      ) : null}

      {!loading && !error && !activeGroup ? (
        <Card className="p-8">
          <EmptyState
            icon={<Lightbulb className="h-5 w-5" />}
            title="You are not in an active group yet"
            body={
              pendingProposal
                ? `Your proposal “${pendingProposal.projectTitle ?? "Project proposal"}” is awaiting coordinator review.`
                : "Propose a group with your teammates, or wait for the coordinator to create one for you."
            }
            action={
              pendingProposal ? (
                <Link href="/student/propose"><Button variant="outline">View proposal</Button></Link>
              ) : (
                <Link href="/student/propose">
                  <Button><Lightbulb className="h-4 w-4" /> Propose a group</Button>
                </Link>
              )
            }
          />
        </Card>
      ) : null}

      {!loading && !error && activeGroup ? (
        <>
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-6 p-6 sm:p-7 lg:flex-row lg:items-center">
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={(project?.status ?? activeGroup.status).toLowerCase()} />
                  <Badge tone="stone">{activeGroup.members.length} members</Badge>
                </div>
                <h3 className="mt-3 font-display text-[22px] font-semibold leading-snug tracking-tight text-ink">
                  {project?.title ?? activeGroup.projectTitle ?? "Project details pending"}
                </h3>
                <p className="mt-2 line-clamp-2 max-w-2xl text-sm leading-relaxed text-ink-soft">
                  {project?.description ?? activeGroup.projectDescription ?? "No project description recorded yet."}
                </p>
                <div className="mt-4 max-w-md">
                  <div className="flex items-center justify-between text-xs font-medium text-ink-soft">
                    <span>Milestone completion</span>
                    <span className="text-brand-700">{progressPct}%</span>
                  </div>
                  <ProgressBar value={progressPct} className="mt-1.5" />
                </div>
              </div>
              <div className="grid shrink-0 grid-cols-2 gap-3 lg:w-96">
                <div className="rounded-2xl border border-line bg-cream/60 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">Advisor</p>
                  {activeGroup.advisorName ? (
                    <div className="mt-2 flex items-center gap-2.5">
                      <Avatar name={activeGroup.advisorName} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-ink">{activeGroup.advisorName}</p>
                        <p className="truncate text-[11px] text-ink-soft">Assigned supervisor</p>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-[13px] font-medium text-amber-700">Awaiting assignment</p>
                  )}
                </div>
                <div className="rounded-2xl border border-line bg-cream/60 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">Next milestone</p>
                  {nextMilestone ? (
                    <>
                      <p className="mt-2 truncate text-[13px] font-semibold text-ink">{nextMilestone.title}</p>
                      <p className={cn("text-[11px] font-medium", daysUntil(nextMilestone.dueDate) <= 10 ? "text-amber-700" : "text-ink-soft")}>
                        {formatDate(nextMilestone.dueDate)} · {daysUntil(nextMilestone.dueDate) < 0 ? `${Math.abs(daysUntil(nextMilestone.dueDate))}d overdue` : `in ${daysUntil(nextMilestone.dueDate)}d`}
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 text-[13px] text-ink-soft">No open milestones</p>
                  )}
                </div>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard icon={<Target className="h-5 w-5" />} label="Milestones" value={`${doneMilestones}/${milestones.length}`} tone="brand" sub="Completed so far" />
            <StatCard icon={<FileUp className="h-5 w-5" />} label="Submissions" value={submissions.length} tone="sky" sub={`${submissions.filter(s => ["submitted", "pendingreview", "pending-review"].includes(s.status.toLowerCase().replaceAll("-", ""))).length} awaiting review`} />
            <StatCard icon={<MessageSquareText className="h-5 w-5" />} label="Feedback threads" value={submissions.filter(s => s.reviews.length > 0).length} tone="violet" sub="From your advisor" />
            <StatCard
              icon={<Award className="h-5 w-5" />}
              label="Results"
              value={publishedTotal !== null && publishedMax ? `${publishedTotal}/${publishedMax}` : <span className="text-lg">—</span>}
              tone="amber"
              sub={publishedEval ? "Officially published" : "Visible after official publication"}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Upcoming milestones"
                subtitle="Ordered by due date (min-heap)"
                action={
                  <Link href="/student/milestones" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
                    All milestones <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              />
              <ul className="divide-y divide-line/70">
                {openMilestones.length === 0 ? (
                  <li className="px-5 py-6 text-sm text-ink-soft sm:px-6">No open milestones scheduled.</li>
                ) : (
                  openMilestones.map(milestone => {
                    const days = daysUntil(milestone.dueDate);
                    const overdue = days < 0;
                    return (
                      <li key={milestone.id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
                        <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", overdue ? "bg-red-50 text-red-600" : "bg-sky-50 text-sky-700")}>
                          <CalendarCheck className="h-[18px] w-[18px]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink">{milestone.title}</p>
                          <p className="text-xs text-ink-soft">Due {formatDate(milestone.dueDate)}</p>
                        </div>
                        {overdue ? <Badge tone="red">{Math.abs(days)}d overdue</Badge> : <Badge tone="sky">in {days}d</Badge>}
                      </li>
                    );
                  })
                )}
              </ul>
            </Card>

            <Card>
              <CardHeader
                title="Latest advisor feedback"
                subtitle="Newest first"
                action={
                  <Link href="/student/feedback" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
                    All feedback <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              />
              <ul className="divide-y divide-line/70">
                {recentFeedback.length === 0 ? (
                  <li className="px-5 py-6 text-sm text-ink-soft sm:px-6">No advisor reviews recorded yet.</li>
                ) : (
                  recentFeedback.map(({ submission, review }) => (
                    <li key={review.id} className="px-5 py-4 sm:px-6">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-stone-400" />
                          <p className="text-[13px] font-semibold text-ink">
                            {submission.type} v{submission.version}
                          </p>
                          <StatusBadge status={review.decision.toLowerCase()} />
                        </div>
                        <span className="shrink-0 text-[11px] text-stone-400">{relativeTime(review.reviewedAt)}</span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-ink-soft">
                        {review.comments ? `“${review.comments}”` : "No comment provided."}
                      </p>
                      <p className="mt-1 text-[11px] text-stone-400">{formatDateTime(review.reviewedAt)}</p>
                    </li>
                  ))
                )}
              </ul>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
