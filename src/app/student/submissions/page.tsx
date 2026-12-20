"use client";

import { useEffect, useState } from "react";
import { Download, FileText, FileUp, Inbox } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Modal, Select, StatusBadge, tdClass, thClass } from "@/components/ui";
import { useToast } from "@/hooks/use-toast";
import { formatDateTime } from "@/lib/utils";
import {
  downloadStudentSubmission,
  getMyProjects,
  getProjectMilestones,
  getProjectSubmissionHistory,
  uploadStudentSubmission,
  type MilestoneRecord,
  type ProjectRecord,
  type SubmissionRecord,
} from "@/services/lifecycle-api";

export default function SubmissionsPage() {
  const { toast } = useToast();
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [milestonesByProject, setMilestonesByProject] = useState<Record<string, MilestoneRecord[]>>({});
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [projectId, setProjectId] = useState("");
  const [type, setType] = useState("Proposal");
  const [milestoneId, setMilestoneId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true); setError(null);
    void getMyProjects().then(async rows => {
      const [histories, milestoneLists] = await Promise.all([
        Promise.all(rows.map(project => getProjectSubmissionHistory(project.id).catch(() => [] as SubmissionRecord[]))),
        Promise.all(rows.map(async project => [project.id, await getProjectMilestones(project.id).catch(() => [] as MilestoneRecord[])] as const)),
      ]);
      if (active) {
        setProjects(rows);
        setMilestonesByProject(Object.fromEntries(milestoneLists));
        setSubmissions(histories.flat().sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)));
        setProjectId(current => (current && rows.some(p => p.id === current) ? current : rows[0]?.id ?? ""));
      }
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Could not load submission history."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  const openUploadModal = () => {
    setUploadError(null);
    setFile(null);
    setMilestoneId("");
    setProjectId(current => current || projects[0]?.id || "");
    setUploadOpen(true);
  };

  const handleUpload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!projectId || !file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const created = await uploadStudentSubmission(projectId, {
        type,
        milestoneId: milestoneId || undefined,
        file,
      });
      toast("success", "Deliverable uploaded", `${created.type} v${created.version} (${created.fileName ?? file.name}) saved.`);
      setUploadOpen(false);
      setFile(null);
      setReloadKey(k => k + 1);
    } catch (reason) {
      setUploadError(reason instanceof Error ? reason.message : "Could not upload submission.");
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (submission: SubmissionRecord) => {
    try {
      await downloadStudentSubmission(submission.id, submission.fileName ?? `${submission.type}-v${submission.version}`);
    } catch (reason) {
      toast("error", "Download unavailable", reason instanceof Error ? reason.message : undefined);
    }
  };

  const projectMilestones = projectId ? (milestonesByProject[projectId] ?? []) : [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Submissions</h2>
          <p className="mt-1 text-sm text-ink-soft">Upload PDF or DOCX deliverables and track advisor reviews.</p>
        </div>
        <Button disabled={projects.length === 0} onClick={openUploadModal}>
          <FileUp className="h-4 w-4" /> Upload deliverable
        </Button>
      </div>

      {loading ? <p role="status" className="text-sm text-ink-soft">Loading submission history…</p> : null}
      {error ? <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}<button type="button" className="ml-3 font-semibold underline" onClick={() => setReloadKey(key => key + 1)}>Retry</button></div> : null}
      {!loading && !error && projects.length === 0 ? <Card className="p-6"><EmptyState icon={<FileUp className="h-5 w-5" />} title="No project yet" body="Submission history appears when your group has an active project." /></Card> : null}
      {!loading && !error && projects.length > 0 && submissions.length === 0 ? <Card className="p-6"><EmptyState icon={<Inbox className="h-5 w-5" />} title="No submissions yet" body="Upload your first PDF or DOCX deliverable using the Upload button." /></Card> : null}
      {projects.map(project => {
        const rows = submissions.filter(submission => submission.projectId === project.id);
        if (!rows.length) return null;
        return (
          <Card key={project.id}>
            <CardHeader title={project.title} subtitle="Version history · newest first" />
            <div className="scroll-slim overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead className="border-b border-line bg-cream/70">
                  <tr>
                    <th className={thClass}>File</th>
                    <th className={thClass}>Type</th>
                    <th className={thClass}>Version</th>
                    <th className={thClass}>Submitted</th>
                    <th className={thClass}>Status</th>
                    <th className={thClass}>Reviews</th>
                    <th className={`${thClass} text-right`}>Download</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {rows.map(submission => (
                    <tr key={submission.id}>
                      <td className={tdClass}>
                        <span className="flex items-center gap-2"><FileText className="h-4 w-4 text-brand-700" />{submission.fileName ?? "File metadata"}</span>
                      </td>
                      <td className={tdClass}>{submission.type}</td>
                      <td className={tdClass}><Badge tone="stone">v{submission.version}</Badge></td>
                      <td className={`${tdClass} text-ink-soft`}>{formatDateTime(submission.submittedAt)}</td>
                      <td className={tdClass}><StatusBadge status={submission.status} /></td>
                      <td className={tdClass}>
                        {submission.reviews.length ? submission.reviews.map(review => (
                          <p key={review.id} className="mb-1 text-xs">{review.decision}{review.comments ? ` · ${review.comments}` : ""}</p>
                        )) : <span className="text-xs text-stone-400">No review</span>}
                      </td>
                      <td className={`${tdClass} text-right`}>
                        <Button size="sm" variant="outline" onClick={() => void handleDownload(submission)}>
                          <Download className="h-3.5 w-3.5" /> File
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        );
      })}

      <Modal open={uploadOpen} onClose={() => !uploading && setUploadOpen(false)} title="Upload deliverable">
        <form onSubmit={(e) => void handleUpload(e)} className="space-y-4">
          <Field label="Project" required>
            <Select value={projectId} onChange={e => { setProjectId(e.target.value); setMilestoneId(""); }}>
              {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
            </Select>
          </Field>
          <Field label="Deliverable type" required>
            <Select value={type} onChange={e => setType(e.target.value)}>
              <option value="Proposal">Proposal</option>
              <option value="Progress">Progress Report</option>
              <option value="Final">Final Report</option>
            </Select>
          </Field>
          <Field label="Milestone (optional)">
            <Select value={milestoneId} onChange={e => setMilestoneId(e.target.value)}>
              <option value="">Not linked to a specific milestone</option>
              {projectMilestones.map(m => <option key={m.id} value={m.id}>{m.title} (due {m.dueDate})</option>)}
            </Select>
          </Field>
          <Field label="Document file (PDF or DOCX, max 10 MB)" required>
            <input
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={e => setFile(e.target.files?.[0] ?? null)}
              className="block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-800"
              required
            />
          </Field>
          {uploadError ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{uploadError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={uploading} onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button type="submit" loading={uploading} disabled={!projectId || !file}>Upload version</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
