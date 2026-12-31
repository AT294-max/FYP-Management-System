"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileText, Inbox } from "lucide-react";
import { Button, Card, EmptyState, Field, Modal, Select, StatusBadge, Textarea, tdClass, thClass } from "@/components/ui";
import { useToast } from "@/hooks/use-toast";
import { LinkedQueue } from "@/lib/linked-queue";
import { downloadAdvisorSubmission, getAdvisorGroups, getAdvisorGroupSubmissions, reviewSubmission, type AdvisorGroup, type SubmissionRecord } from "@/services/lifecycle-api";
import { formatDateTime } from "@/lib/utils";

export default function AdvisorSubmissionsPage() {
  const { toast } = useToast();
  const [groups, setGroups] = useState<AdvisorGroup[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [groupId, setGroupId] = useState("all");
  const [decision, setDecision] = useState("approved");
  const [comments, setComments] = useState("");
  const [reviewing, setReviewing] = useState<SubmissionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true); setError(null);
    void getAdvisorGroups().then(async rows => {
      const histories = await Promise.all(rows.map(group => getAdvisorGroupSubmissions(group.groupId)));
      if (active) { setGroups(rows); setSubmissions(histories.flat().sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))); }
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Could not load assigned submissions."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  const visible = useMemo(() => {
    const base = groupId === "all"
      ? submissions
      : submissions.filter(submission => groups.find(group => group.groupId === groupId)?.projectId === submission.projectId);

    // DSA: LinkedQueue orders awaiting-review items FIFO (earliest submitted first) before already-reviewed history.
    const pendingQueue = new LinkedQueue<SubmissionRecord>();
    const reviewed: SubmissionRecord[] = [];
    for (const s of [...base].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))) {
      const awaiting = ["submitted", "pendingreview", "pending-review"].includes(s.status.toLowerCase().replaceAll("-", ""));
      if (awaiting) pendingQueue.enqueue(s);
      else reviewed.push(s);
    }
    const orderedPending: SubmissionRecord[] = [];
    while (!pendingQueue.isEmpty) orderedPending.push(pendingQueue.dequeue()!);
    return [...orderedPending, ...reviewed.reverse()];
  }, [groupId, submissions, groups]);

  const saveReview = async () => {
    if (!reviewing) return;
    setBusy(true); setReviewError(null);
    try {
      await reviewSubmission(reviewing.id, decision, comments);
      toast("success", "Review saved", `Submission marked ${decision}.`);
      setReviewing(null); setComments(""); setReloadKey(key => key + 1);
    } catch (reason) { setReviewError(reason instanceof Error ? reason.message : "Could not save review."); }
    finally { setBusy(false); }
  };

  const handleDownload = async (submission: SubmissionRecord) => {
    try {
      await downloadAdvisorSubmission(submission.id, submission.fileName ?? `${submission.type}-v${submission.version}`);
    } catch (reason) {
      toast("error", "Download unavailable", reason instanceof Error ? reason.message : undefined);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div><h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Submission reviews</h2><p className="mt-1 text-sm text-ink-soft">Awaiting-review deliverables are queued FIFO ahead of reviewed history.</p></div>
      <div className="flex flex-wrap items-center gap-3">
        <Select value={groupId} onChange={event => setGroupId(event.target.value)} className="w-64">
          <option value="all">All assigned groups</option>
          {groups.map(group => <option key={group.groupId} value={group.groupId}>{group.projectTitle ?? "Assigned group"}</option>)}
        </Select>
      </div>
      {loading ? <p role="status" className="text-sm text-ink-soft">Loading assigned submissions…</p> : null}
      {error ? <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}<button type="button" className="ml-3 font-semibold underline" onClick={() => setReloadKey(key => key + 1)}>Retry</button></div> : null}
      <Card>
        <div className="scroll-slim overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-line bg-cream/70">
              <tr><th className={thClass}>Document</th><th className={thClass}>Project</th><th className={thClass}>Version</th><th className={thClass}>Submitted</th><th className={thClass}>Status</th><th className={`${thClass} text-right`}>Actions</th></tr>
            </thead>
            {!loading && !error ? (
              <tbody className="divide-y divide-line/70">
                {visible.map(submission => (
                  <tr key={submission.id}>
                    <td className={tdClass}><span className="flex items-center gap-2"><FileText className="h-4 w-4 text-brand-700" />{submission.fileName ?? submission.type}</span></td>
                    <td className={tdClass}>{groups.find(group => group.projectId === submission.projectId)?.projectTitle ?? "Project"}</td>
                    <td className={tdClass}>{submission.type} v{submission.version}</td>
                    <td className={tdClass}>{formatDateTime(submission.submittedAt)}</td>
                    <td className={tdClass}><StatusBadge status={submission.status} /></td>
                    <td className={`${tdClass} text-right`}>
                      <span className="inline-flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => void handleDownload(submission)}>
                          <Download className="h-3.5 w-3.5" /> File
                        </Button>
                        <Button
                          size="sm"
                          disabled={!(["submitted", "pendingreview", "pending-review"].includes(submission.status.toLowerCase().replaceAll("-", "")))}
                          onClick={() => { setReviewing(submission); setDecision("approved"); setComments(""); setReviewError(null); }}
                        >
                          Review
                        </Button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            ) : null}
          </table>
          {!loading && !error && visible.length === 0 ? <div className="p-6"><EmptyState icon={<Inbox className="h-5 w-5" />} title="No submissions" body="There are no submission records for your assigned groups." /></div> : null}
        </div>
      </Card>
      <Modal open={reviewing !== null} onClose={() => setReviewing(null)} title="Review submission">
        {reviewing ? (
          <div className="space-y-4">
            <div className="rounded-lg bg-cream p-3">
              <p className="font-medium">{reviewing.fileName ?? reviewing.type}</p>
              <p className="text-xs text-ink-soft">{reviewing.type} v{reviewing.version} · {formatDateTime(reviewing.submittedAt)}</p>
            </div>
            <Field label="Decision" required>
              <Select value={decision} onChange={event => setDecision(event.target.value)}>
                <option value="approved">Approve</option>
                <option value="revision-requested">Request revision</option>
                <option value="rejected">Reject</option>
              </Select>
            </Field>
            <Field label="Comments"><Textarea rows={4} value={comments} onChange={event => setComments(event.target.value)} /></Field>
            {reviewError ? <p role="alert" className="text-sm text-red-700">{reviewError}</p> : null}
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setReviewing(null)}>Cancel</Button><Button loading={busy} onClick={() => void saveReview()}>Save review</Button></div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
