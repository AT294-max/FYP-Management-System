"use client";

import { useEffect, useState } from "react";
import { FileText, MessageSquareText } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { getMyProjects, getProjectSubmissionHistory, type SubmissionRecord } from "@/services/lifecycle-api";
import { Avatar, Badge, Button, Card, EmptyState, StatusBadge, Tabs } from "@/components/ui";

export default function FeedbackPage() {
  const [tab, setTab] = useState("all");
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void getMyProjects()
      .then(async projects => {
        const histories = await Promise.all(projects.map(p => getProjectSubmissionHistory(p.id)));
        if (active) {
          setSubmissions(histories.flat().sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)));
        }
      })
      .catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load advisor feedback.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [reloadKey]);

  const threads = submissions.filter(s => s.reviews.length > 0);
  const needsAction = threads.filter(s => s.status.toLowerCase() === "revision-requested");
  const filtered =
    tab === "action"
      ? needsAction
      : tab === "approved"
        ? threads.filter(s => s.status.toLowerCase() === "approved")
        : threads;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Advisor feedback</h2>
        <p className="mt-1 text-sm text-ink-soft">Review decisions and comments from your advisor stored in PostgreSQL.</p>
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "all", label: `All threads (${threads.length})` },
          {
            id: "action",
            label: (
              <span className="inline-flex items-center gap-2">
                Needs action
                {needsAction.length > 0 ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">{needsAction.length}</span> : null}
              </span>
            ),
          },
          { id: "approved", label: "Approved" },
        ]}
      />

      {loading ? <p role="status" className="text-sm text-ink-soft">Loading feedback threads…</p> : null}
      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
          <Button variant="outline" size="sm" className="ml-3" onClick={() => setReloadKey(k => k + 1)}>Retry</Button>
        </div>
      ) : null}

      {!loading && !error && filtered.length === 0 ? (
        <Card className="p-8">
          <EmptyState
            icon={<MessageSquareText className="h-5 w-5" />}
            title="No feedback in this view"
            body={threads.length === 0 ? "Feedback appears after your advisor reviews a submission." : "Switch tabs to see other threads."}
          />
        </Card>
      ) : null}

      {!loading && !error && filtered.length > 0 ? (
        <div className="space-y-5">
          {filtered.map(submission => (
            <Card key={submission.id}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-red-50 text-red-700">
                    <FileText className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink">{submission.fileName ?? submission.type}</p>
                    <p className="text-xs text-ink-soft">
                      {submission.type} · v{submission.version} · {formatDateTime(submission.submittedAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {submission.status.toLowerCase() === "revision-requested" ? <Badge tone="amber">Revision requested</Badge> : null}
                  <StatusBadge status={submission.status.toLowerCase()} />
                </div>
              </div>
              <ul className="divide-y divide-line/60">
                {submission.reviews.map(review => (
                  <li key={review.id} className="flex gap-4 px-5 py-4 sm:px-6">
                    <Avatar name="Advisor" size="sm" className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-ink">Advisor Review</p>
                        <StatusBadge status={review.decision.toLowerCase()} />
                        <span className="text-[11px] text-stone-400">{formatDateTime(review.reviewedAt)}</span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{review.comments || "No written comments."}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      ) : null}
    </div>
  );
}
