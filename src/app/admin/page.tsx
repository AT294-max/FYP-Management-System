"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlarmClock, AlertTriangle, ArrowRight, Award, ClipboardList, FileSearch, GraduationCap, Megaphone, Users, UserCheck } from "lucide-react";
import {
  getAdminDashboardSummary,
  getAdminOverdueMilestones,
  getMilestoneDeadlines,
  getRecentActivity,
  type AdminDashboardSummary,
  type MilestoneDeadlineRecord,
  type OverdueMilestoneRecord,
  type RecentActivityRecord,
} from "@/services/admin-api";
import { orderByDateAsc } from "@/lib/priority-queue";
import { daysUntil, formatDate, relativeTime } from "@/lib/utils";
import { Badge, Card, CardHeader, EmptyState, ProgressBar, StatCard, StatusBadge } from "@/components/ui";

function activityDotTone(role: string | undefined): string {
  switch (role?.toLowerCase()) {
    case "admin": return "bg-brand-600";
    case "advisor": return "bg-sky-500";
    case "student": return "bg-violet-500";
    default: return "bg-stone-400";
  }
}

export default function AdminDashboard() {
  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null);
  const [deadlines, setDeadlines] = useState<MilestoneDeadlineRecord[]>([]);
  const [overdue, setOverdue] = useState<OverdueMilestoneRecord[]>([]);
  const [activity, setActivity] = useState<RecentActivityRecord[]>([]);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [deadlinesLoading, setDeadlinesLoading] = useState(true);
  const [activityLoading, setActivityLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [deadlinesError, setDeadlinesError] = useState<string | null>(null);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setSummaryLoading(true);
    setDeadlinesLoading(true);
    setActivityLoading(true);
    setSummaryError(null);
    setDeadlinesError(null);
    setActivityError(null);

    void getAdminDashboardSummary()
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch((error: unknown) => {
        if (active) setSummaryError(error instanceof Error ? error.message : "Could not load dashboard summary.");
      })
      .finally(() => {
        if (active) setSummaryLoading(false);
      });

    void getMilestoneDeadlines(1, 10)
      .then((response) => {
        if (active) setDeadlines(response.items);
      })
      .catch((error: unknown) => {
        if (active) setDeadlinesError(error instanceof Error ? error.message : "Could not load milestone deadlines.");
      })
      .finally(() => {
        if (active) setDeadlinesLoading(false);
      });

    void getRecentActivity(1, 7)
      .then((response) => {
        if (active) setActivity(response.items);
      })
      .catch((error: unknown) => {
        if (active) setActivityError(error instanceof Error ? error.message : "Could not load recent activity.");
      })
      .finally(() => {
        if (active) setActivityLoading(false);
      });

    void getAdminOverdueMilestones(5)
      .then((items) => {
        if (active) setOverdue(items);
      })
      .catch(() => {
        if (active) setOverdue([]);
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  // DSA: Binary Min-Heap priority ordering puts earliest milestone deadlines first.
  const orderedDeadlines = useMemo(
    () => orderByDateAsc(deadlines, (d) => d.dueDate).slice(0, 5),
    [deadlines],
  );

  const submissionEntries = useMemo(() => {
    const counts = summary?.submissionCountsByStatus ?? {};
    const entries = Object.entries(counts);
    const total = entries.reduce((sum, [, count]) => sum + count, 0);
    return { entries, total };
  }, [summary]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Coordinator overview</h2>
          <p className="mt-1 text-sm text-ink-soft">Live counts, milestone deadlines, and audit trail from PostgreSQL.</p>
        </div>
        <Badge tone="brand">Database-backed overview</Badge>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard icon={<GraduationCap className="h-5 w-5" />} label="Active students" value={summary?.activeStudents ?? "—"} tone="brand" sub={summaryLoading ? "Loading…" : summaryError ? "Unavailable" : "Database records"} />
        <StatCard icon={<Users className="h-5 w-5" />} label="Advisors" value={summary?.advisors ?? "—"} tone="sky" sub={summaryLoading ? "Loading…" : summaryError ? "Unavailable" : "Database records"} />
        <StatCard icon={<UserCheck className="h-5 w-5" />} label="Active groups" value={summary?.activeGroups ?? "—"} tone="violet" sub={summaryLoading ? "Loading…" : summaryError ? "Unavailable" : "Currently active"} />
        <StatCard icon={<ClipboardList className="h-5 w-5" />} label="Proposals pending" value={summary?.pendingProposals ?? "—"} tone="amber" sub={summaryLoading ? "Loading…" : summaryError ? "Unavailable" : "Awaiting review"} />
        <StatCard icon={<FileSearch className="h-5 w-5" />} label="Reviews pending" value={summary?.pendingReviews ?? "—"} tone="sky" sub={summaryLoading ? "Loading…" : summaryError ? "Unavailable" : "Submitted files"} />
        <StatCard icon={<Award className="h-5 w-5" />} label="Awaiting publication" value={summary?.awaitingPublication ?? "—"} tone="red" sub={summaryLoading ? "Loading…" : summaryError ? "Unavailable" : "Submitted evaluations"} />
      </div>
      {summaryError ? (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>Could not load dashboard summary: {summaryError}</span>
          <button type="button" className="font-semibold underline" onClick={() => setReloadKey((key) => key + 1)}>Retry</button>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Milestone deadlines */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="Milestone deadlines"
            subtitle="Earliest due dates first (min-heap ordered)"
          />
          <ul className="divide-y divide-line/70">
            {orderedDeadlines.map((deadline) => {
              const days = daysUntil(deadline.dueDate);
              const overdue = days < 0;
              return (
                <li key={deadline.id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${overdue ? "bg-red-50 text-red-600" : days <= 10 ? "bg-amber-50 text-amber-700" : "bg-brand-50 text-brand-700"}`}>
                    <AlarmClock className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{deadline.title}</p>
                    <p className="truncate text-xs text-ink-soft">{deadline.projectTitle} · {deadline.academicSessionName}</p>
                    <p className="text-xs text-ink-soft">{formatDate(deadline.dueDate)}</p>
                  </div>
                  <Badge tone={overdue ? "red" : days <= 10 ? "amber" : "brand"}>
                    {overdue ? `${Math.abs(days)}d overdue` : days === 0 ? "Due today" : `in ${days}d`}
                  </Badge>
                </li>
              );
            })}
          </ul>
          {deadlinesLoading ? <p role="status" className="px-5 py-5 text-sm text-ink-soft">Loading milestone deadlines…</p> : null}
          {deadlinesError ? (
            <div className="px-5 py-4">
              <p role="alert" className="text-sm text-red-700">{deadlinesError}</p>
              <button type="button" className="mt-2 text-xs font-medium text-brand-700 hover:underline" onClick={() => setReloadKey((key) => key + 1)}>Retry</button>
            </div>
          ) : null}
          {!deadlinesLoading && !deadlinesError && orderedDeadlines.length === 0 ? (
            <div className="p-5"><EmptyState title="No milestone deadlines" body="There are no milestone dates to show." /></div>
          ) : null}
        </Card>

        {/* Recent activity */}
        <Card className="lg:col-span-3">
          <CardHeader
            title="Recent activity"
            subtitle="Append-only audit trail"
            action={
              <Link href="/admin/audit" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
                Full log <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <ul className="divide-y divide-line/70">
            {activity.map((entry) => (
              <li key={entry.id} className="flex items-start gap-3 px-5 py-3 sm:px-6">
                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${activityDotTone(entry.actor?.role)}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm leading-snug text-ink">
                    <span className="font-semibold">{entry.actor?.fullName ?? "System / Admin"}</span> — {entry.action.toLowerCase()}
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-ink-soft">{entry.details ?? entry.entityType}</p>
                </div>
                <span className="shrink-0 text-[11px] font-medium text-stone-400">{relativeTime(entry.createdAt)}</span>
              </li>
            ))}
          </ul>
          {activityLoading ? <p role="status" className="px-5 py-5 text-sm text-ink-soft">Loading recent activity…</p> : null}
          {activityError ? (
            <div className="px-5 py-4">
              <p role="alert" className="text-sm text-red-700">{activityError}</p>
              <button type="button" className="mt-2 text-xs font-medium text-brand-700 hover:underline" onClick={() => setReloadKey((key) => key + 1)}>Retry</button>
            </div>
          ) : null}
          {!activityLoading && !activityError && activity.length === 0 ? (
            <div className="p-5"><EmptyState title="No recent activity" body="The audit log is empty." /></div>
          ) : null}
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Overdue milestones"
          subtitle="Incomplete milestones past their due date, prioritized by urgency"
          action={
            <Link href="/admin/sessions" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
              Manage milestones <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        />
        {overdue.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No overdue milestones" body="All active project milestones are currently within their deadlines." />
          </div>
        ) : (
          <div className="divide-y divide-line/70">
            {overdue.map((item) => (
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

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Submission status */}
        <Card className="lg:col-span-3">
          <CardHeader title="Submission pipeline" subtitle="All deliverables recorded in PostgreSQL, by review status" />
          <div className="px-5 py-5 sm:px-6">
            {summaryLoading ? (
              <p role="status" className="text-sm text-ink-soft">Loading submission pipeline…</p>
            ) : summaryError ? (
              <p role="alert" className="text-sm text-red-700">{summaryError}</p>
            ) : submissionEntries.total === 0 ? (
              <EmptyState title="No submissions recorded yet" body="Submissions from student groups will appear here by review status." />
            ) : (
              <div className="space-y-3.5">
                {submissionEntries.entries.map(([status, count]) => (
                  <div key={status} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <StatusBadge status={status.toLowerCase()} />
                      <span className="font-medium text-ink">{count} ({Math.round((count / submissionEntries.total) * 100)}%)</span>
                    </div>
                    <ProgressBar value={(count / submissionEntries.total) * 100} className="h-2" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* Quick actions */}
        <Card className="lg:col-span-2">
          <CardHeader title="Quick actions" subtitle="Jump to a task" />
          <div className="space-y-2.5 px-5 py-5 sm:px-6">
            {[
              { href: "/admin/groups", icon: ClipboardList, title: "Review groups and proposals", desc: "Open group management" },
              { href: "/admin/results", icon: Award, title: "Review project results", desc: "Open results management" },
              { href: "/admin/guidelines", icon: Megaphone, title: "Post an announcement", desc: "Notify students and advisors" },
              { href: "/admin/assignments", icon: UserCheck, title: "Reassign an advisor", desc: "History is always preserved" },
            ].map((action) => (
              <Link
                key={action.href + action.title}
                href={action.href}
                className="group flex items-center gap-3 rounded-xl border border-line px-4 py-3 transition hover:border-brand-300 hover:bg-brand-50/50"
              >
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-50 text-brand-700 transition group-hover:bg-brand-700 group-hover:text-white">
                  <action.icon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink">{action.title}</span>
                  <span className="block text-xs text-ink-soft">{action.desc}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-stone-300 transition group-hover:translate-x-0.5 group-hover:text-brand-700" />
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
