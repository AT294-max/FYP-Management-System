"use client";

import { useEffect, useState } from "react";
import { BookOpen, CalendarClock, FileText, Users } from "lucide-react";
import { Avatar, Badge, Card, CardHeader, EmptyState, StatusBadge } from "@/components/ui";
import {
  getAdvisorGroupMilestones,
  getAdvisorGroups,
  getAdvisorGroupSubmissions,
  type AdvisorGroup,
  type MilestoneRecord,
  type SubmissionRecord,
} from "@/services/lifecycle-api";
import { formatDate, formatDateTime } from "@/lib/utils";

export default function AdvisorGroupsPage() {
  const [groups, setGroups] = useState<AdvisorGroup[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [milestones, setMilestones] = useState<MilestoneRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void getAdvisorGroups()
      .then(rows => {
        if (active) {
          setGroups(rows);
          setSelectedId(current => (current && rows.some(r => r.groupId === current) ? current : rows[0]?.groupId ?? null));
        }
      })
      .catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load assigned groups.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [reloadKey]);

  const selected = groups.find(group => group.groupId === selectedId) ?? groups[0];

  useEffect(() => {
    if (!selected) {
      setSubmissions([]);
      setMilestones([]);
      return;
    }
    let active = true;
    setDetailLoading(true);
    setDetailError(null);
    void Promise.all([
      getAdvisorGroupSubmissions(selected.groupId),
      getAdvisorGroupMilestones(selected.groupId),
    ])
      .then(([subRows, msRows]) => {
        if (active) {
          setSubmissions(subRows);
          setMilestones(msRows);
        }
      })
      .catch(reason => {
        if (active) setDetailError(reason instanceof Error ? reason.message : "Could not load group details.");
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => { active = false; };
  }, [selected?.groupId, reloadKey]);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">My groups</h2>
        <p className="mt-1 text-sm text-ink-soft">Groups currently assigned to your advisor profile.</p>
      </div>
      {loading ? <p role="status" className="text-sm text-ink-soft">Loading assigned groups…</p> : null}
      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
          <button type="button" className="ml-3 font-semibold underline" onClick={() => setReloadKey(key => key + 1)}>Retry</button>
        </div>
      ) : null}
      {!loading && !error && groups.length === 0 ? (
        <Card className="p-6"><EmptyState icon={<Users className="h-5 w-5" />} title="No groups assigned" body="The coordinator has not assigned groups to your advisor profile." /></Card>
      ) : null}
      {groups.length > 0 ? (
        <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
          <div className="space-y-2.5">
            {groups.map(group => (
              <button
                key={group.groupId}
                type="button"
                onClick={() => setSelectedId(group.groupId)}
                className={`w-full rounded-xl border p-4 text-left ${selected?.groupId === group.groupId ? "border-brand-600 bg-white shadow-lift" : "border-line bg-white hover:border-brand-300"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-ink-soft">{group.academicSessionName}</p>
                  <StatusBadge status={group.status.toLowerCase()} />
                </div>
                <p className="mt-2 font-semibold text-ink">{group.projectTitle ?? "Project not specified"}</p>
                <p className="mt-1 text-xs text-ink-soft">{group.members.length} members</p>
              </button>
            ))}
          </div>
          {selected ? (
            <div className="space-y-5">
              <Card>
                <CardHeader
                  title={selected.projectTitle ?? "Project details unavailable"}
                  subtitle={`${selected.academicSessionName} · ${selected.formationMethod}`}
                  action={<StatusBadge status={(selected.projectStatus ?? selected.status).toLowerCase()} />}
                />
                <div className="px-5 py-5">
                  <h3 className="flex items-center gap-2 text-xs font-bold uppercase text-stone-500"><Users className="h-4 w-4" /> Members</h3>
                  <div className="mt-3 flex flex-wrap gap-3">
                    {selected.members.map(member => (
                      <span key={member.studentId} className="inline-flex items-center gap-2 rounded-lg border border-line p-2 text-sm">
                        <Avatar name={member.fullName} size="xs" />
                        <span>
                          {member.fullName}
                          <span className="block text-xs text-ink-soft">{member.registrationNumber} · {member.email}</span>
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              </Card>

              {detailError ? (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  {detailError}
                  <button type="button" className="ml-3 font-semibold underline" onClick={() => setReloadKey(k => k + 1)}>Retry</button>
                </div>
              ) : null}

              <Card>
                <CardHeader title="Submissions" subtitle="Submitted records for this assigned group" />
                {detailLoading ? (
                  <p role="status" className="p-5 text-sm text-ink-soft">Loading submissions…</p>
                ) : submissions.length === 0 ? (
                  <div className="p-5"><EmptyState icon={<FileText className="h-5 w-5" />} title="No submissions yet" /></div>
                ) : (
                  <ul className="divide-y divide-line/70">
                    {submissions.map(submission => (
                      <li key={submission.id} className="flex items-center gap-3 px-5 py-3">
                        <FileText className="h-4 w-4 text-brand-700" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{submission.fileName ?? submission.type}</p>
                          <p className="text-xs text-ink-soft">{submission.type} v{submission.version} · {formatDateTime(submission.submittedAt)}</p>
                        </div>
                        <StatusBadge status={submission.status.toLowerCase()} />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card>
                <CardHeader title="Milestones" subtitle="Project milestones for this assigned group" />
                {detailLoading ? (
                  <p role="status" className="p-5 text-sm text-ink-soft">Loading milestones…</p>
                ) : milestones.length === 0 ? (
                  <div className="p-5"><EmptyState icon={<CalendarClock className="h-5 w-5" />} title="No milestones yet" body="Create milestones from the Milestones tab." /></div>
                ) : (
                  <ul className="divide-y divide-line/70">
                    {milestones.map(milestone => (
                      <li key={milestone.id} className="flex items-center justify-between gap-3 px-5 py-3">
                        <div>
                          <p className="text-sm font-medium text-ink">{milestone.title}</p>
                          <p className="text-xs text-ink-soft">Due {formatDate(milestone.dueDate)}</p>
                        </div>
                        <Badge tone={milestone.status.toLowerCase() === "completed" ? "brand" : "stone"}>{milestone.status}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card className="p-4">
                <p className="flex items-center gap-2 text-xs text-stone-600"><BookOpen className="h-4 w-4" /> All records shown above are fetched live from PostgreSQL.</p>
              </Card>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
