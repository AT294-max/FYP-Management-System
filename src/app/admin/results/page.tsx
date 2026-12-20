"use client";

import { useEffect, useState } from "react";
import { Award, Check, CheckCircle2, FileEdit, Plus, X } from "lucide-react";
import { Pagination } from "@/components/admin/pagination";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, SearchInput, StatusBadge, Textarea } from "@/components/ui";
import { useToast } from "@/hooks/use-toast";
import type { PagedResponse } from "@/services/admin-api";
import {
  createAdminRubricCriterion,
  getAdminCorrectionRequests,
  getAdminProjects,
  getAdminRubric,
  getProjectEvaluations,
  publishEvaluation,
  requestEvaluationCorrection,
  reviewEvaluationCorrection,
  type EvaluationCorrectionRecord,
  type EvaluationRecord,
  type ProjectRecord,
  type RubricCriterionRecord,
} from "@/services/lifecycle-api";

const PAGE_SIZE = 10;

export default function ResultsPage() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [projectsPage, setProjectsPage] = useState<PagedResponse<ProjectRecord> | null>(null);
  const [evaluationsByProject, setEvaluationsByProject] = useState<Record<string, EvaluationRecord[]>>({});
  const [rubric, setRubric] = useState<RubricCriterionRecord[]>([]);
  const [corrections, setCorrections] = useState<EvaluationCorrectionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [rubricOpen, setRubricOpen] = useState(false);
  const [criterionName, setCriterionName] = useState("");
  const [criterionDesc, setCriterionDesc] = useState("");
  const [criterionMax, setCriterionMax] = useState("20");
  const [savingCriterion, setSavingCriterion] = useState(false);
  const [rubricError, setRubricError] = useState<string | null>(null);
  const [reviewingCorrId, setReviewingCorrId] = useState<string | null>(null);
  const [corrTarget, setCorrTarget] = useState<{ evaluation: EvaluationRecord; projectTitle: string } | null>(null);
  const [corrScores, setCorrScores] = useState<Record<string, number>>({});
  const [corrReason, setCorrReason] = useState("");
  const [corrBusy, setCorrBusy] = useState(false);
  const [corrError, setCorrError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void Promise.all([
      getAdminProjects(page, PAGE_SIZE, debouncedSearch || undefined),
      getAdminRubric(),
      getAdminCorrectionRequests().catch(() => [] as EvaluationCorrectionRecord[]),
    ])
      .then(async ([response, rubricList, corrRows]) => {
        const pairs = await Promise.all(
          response.items.map(async project => [project.id, await getProjectEvaluations(project.id)] as const),
        );
        if (active) {
          setProjectsPage(response);
          setEvaluationsByProject(Object.fromEntries(pairs));
          setRubric(rubricList);
          setCorrections(corrRows);
        }
      })
      .catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load evaluation results.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [page, debouncedSearch, reloadKey]);

  const handlePublish = async (evaluation: EvaluationRecord, projectTitle: string) => {
    setPublishingId(evaluation.id);
    try {
      await publishEvaluation(evaluation.id);
      toast("success", "Results published", `Official marks for “${projectTitle}” are now visible to students.`);
      setReloadKey(k => k + 1);
    } catch (reason) {
      toast("error", "Could not publish evaluation", reason instanceof Error ? reason.message : undefined);
    } finally {
      setPublishingId(null);
    }
  };

  const handleAddCriterion = async (event: React.FormEvent) => {
    event.preventDefault();
    setRubricError(null);
    const maxMarks = Number(criterionMax);
    if (!criterionName.trim() || Number.isNaN(maxMarks) || maxMarks <= 0) {
      setRubricError("Name and a positive maximum marks value are required.");
      return;
    }
    setSavingCriterion(true);
    try {
      await createAdminRubricCriterion({
        name: criterionName.trim(),
        description: criterionDesc.trim() || undefined,
        maximumMarks: maxMarks,
      });
      toast("success", "Rubric criterion added", criterionName.trim());
      setRubricOpen(false);
      setCriterionName("");
      setCriterionDesc("");
      setCriterionMax("20");
      setReloadKey(k => k + 1);
    } catch (reason) {
      setRubricError(reason instanceof Error ? reason.message : "Could not add criterion.");
    } finally {
      setSavingCriterion(false);
    }
  };

  const handleCorrectionDecision = async (corr: EvaluationCorrectionRecord, decision: "Approved" | "Rejected") => {
    setReviewingCorrId(corr.id);
    try {
      await reviewEvaluationCorrection(corr.id, { decision });
      toast("success", `Correction ${decision.toLowerCase()}`, `Marks updated for “${corr.projectTitle}”.`);
      setReloadKey(k => k + 1);
    } catch (reason) {
      toast("error", "Could not review correction", reason instanceof Error ? reason.message : undefined);
    } finally {
      setReviewingCorrId(null);
    }
  };

  const openAdminCorrection = (evaluation: EvaluationRecord, projectTitle: string) => {
    const initial: Record<string, number> = {};
    for (const s of evaluation.scores) initial[s.rubricCriterionId] = s.awardedMarks;
    setCorrTarget({ evaluation, projectTitle });
    setCorrScores(initial);
    setCorrReason("");
    setCorrError(null);
  };

  const submitAdminCorrection = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!corrTarget) return;
    setCorrBusy(true);
    setCorrError(null);
    try {
      await requestEvaluationCorrection(corrTarget.evaluation.id, {
        reason: corrReason.trim(),
        scores: corrTarget.evaluation.scores.map(s => ({
          rubricCriterionId: s.rubricCriterionId,
          awardedMarks: corrScores[s.rubricCriterionId] ?? s.awardedMarks,
        })),
      });
      toast("success", "Correction request logged", "Review and approve below to apply new published marks.");
      setCorrTarget(null);
      setReloadKey(k => k + 1);
    } catch (reason) {
      setCorrError(reason instanceof Error ? reason.message : "Could not request correction.");
    } finally {
      setCorrBusy(false);
    }
  };

  const projects = projectsPage?.items ?? [];
  const evaluations = projects.flatMap(project => (evaluationsByProject[project.id] ?? []).map(evaluation => ({ project, evaluation })));

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Evaluation results & rubric</h2>
          <p className="mt-1 text-sm text-ink-soft">Review submitted evaluations, manage rubric criteria, and publish official results.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={search} onChange={(val) => { setPage(1); setSearch(val); }} placeholder="Search project title…" className="sm:w-72" />
          <Button variant="outline" onClick={() => { setRubricError(null); setRubricOpen(true); }}>
            <Plus className="h-4 w-4" /> Add rubric criterion
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader title="Active rubric criteria" subtitle={`${rubric.length} criteria · ${rubric.reduce((s, r) => s + r.maximumMarks, 0)} total marks`} />
        {rubric.length === 0 ? (
          <p className="px-5 py-4 text-sm text-ink-soft">No active rubric criteria configured yet. Add criteria so advisors can score projects.</p>
        ) : (
          <div className="flex flex-wrap gap-2 px-5 py-4">
            {rubric.map(c => (
              <Badge key={c.id} tone="stone">{c.name} ({c.maximumMarks} marks)</Badge>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="Published-mark correction requests" subtitle="Audited mark adjustment workflow for published evaluations" />
        {corrections.length === 0 ? (
          <p className="px-5 py-4 text-sm text-ink-soft">No correction requests have been filed.</p>
        ) : (
          <ul className="divide-y divide-line/70">
            {corrections.map(corr => (
              <li key={corr.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink">{corr.projectTitle}</p>
                    <StatusBadge status={corr.status.toLowerCase()} />
                    <Badge tone="amber">{corr.oldTotal} → {corr.newTotal}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    Requested by {corr.requestedByName}
                    {corr.approvedByName ? ` · Reviewed by ${corr.approvedByName}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">Reason: {corr.reason}</p>
                </div>
                {corr.status === "Pending" ? (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      loading={reviewingCorrId === corr.id}
                      onClick={() => void handleCorrectionDecision(corr, "Rejected")}
                    >
                      <X className="h-3.5 w-3.5" /> Reject
                    </Button>
                    <Button
                      size="sm"
                      loading={reviewingCorrId === corr.id}
                      onClick={() => void handleCorrectionDecision(corr, "Approved")}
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

      {loading ? <p role="status" className="text-sm text-ink-soft">Loading evaluations…</p> : null}
      {error ? <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}<button type="button" className="ml-3 font-semibold underline" onClick={() => setReloadKey(key => key + 1)}>Retry</button></div> : null}
      {!loading && !error && evaluations.length === 0 ? <Card className="p-6"><EmptyState icon={<Award className="h-5 w-5" />} title="No evaluations" body="There are no evaluation records for matching projects." /></Card> : null}
      {!loading && !error ? evaluations.map(({ project, evaluation }) => {
        const totalAwarded = evaluation.scores.reduce((sum, s) => sum + s.awardedMarks, 0);
        const totalMax = evaluation.scores.reduce((sum, s) => sum + s.maximumMarks, 0);
        const canPublish = evaluation.status.toLowerCase() === "submitted";
        return (
          <Card key={evaluation.id} className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-ink">{project.title}</h3>
                <p className="mt-1 text-xs text-ink-soft">Project {project.id} · submission {evaluation.submissionId}</p>
              </div>
              <div className="flex items-center gap-2">
                {totalMax > 0 ? <Badge tone="brand">{totalAwarded} / {totalMax}</Badge> : null}
                <StatusBadge status={evaluation.status} />
                {canPublish ? (
                  <Button size="sm" loading={publishingId === evaluation.id} onClick={() => void handlePublish(evaluation, project.title)}>
                    <CheckCircle2 className="h-4 w-4" /> Publish results
                  </Button>
                ) : null}
                {evaluation.status.toLowerCase() === "published" ? (
                  <Button size="sm" variant="outline" onClick={() => openAdminCorrection(evaluation, project.title)}>
                    <FileEdit className="h-4 w-4" /> Correct marks
                  </Button>
                ) : null}
              </div>
            </div>
            {evaluation.feedback ? <p className="mt-4 whitespace-pre-line text-sm text-ink-soft">{evaluation.feedback}</p> : null}
            <div className="mt-4 space-y-2">
              {evaluation.scores.length ? evaluation.scores.map(score => (
                <div key={score.id} className="flex items-center justify-between gap-3 border-b border-line/60 py-2 text-sm">
                  <span>{score.criterionName}</span>
                  <span className="font-medium">{score.awardedMarks} / {score.maximumMarks}</span>
                  {score.comments ? <span className="text-xs text-ink-soft">{score.comments}</span> : null}
                </div>
              )) : <p className="text-sm text-stone-500">No criterion scores recorded.</p>}
            </div>
            <div className="mt-4 flex flex-wrap gap-2 text-xs text-stone-500">
              {evaluation.submittedAt ? <Badge tone="stone">Submitted {new Date(evaluation.submittedAt).toLocaleString()}</Badge> : null}
              {evaluation.publishedAt ? <Badge tone="brand">Published {new Date(evaluation.publishedAt).toLocaleString()}</Badge> : null}
            </div>
          </Card>
        );
      }) : null}
      {!loading && !error && projectsPage ? (
        <Card>
          <Pagination page={projectsPage.page} pageSize={projectsPage.pageSize} totalCount={projectsPage.totalCount} totalPages={projectsPage.totalPages} onPageChange={setPage} />
        </Card>
      ) : null}

      <Modal open={rubricOpen} onClose={() => !savingCriterion && setRubricOpen(false)} title="Add rubric criterion">
        <form onSubmit={(e) => void handleAddCriterion(e)} className="space-y-4">
          <Field label="Criterion name" required>
            <Input value={criterionName} onChange={e => setCriterionName(e.target.value)} placeholder="e.g. Problem Definition & Scope" required maxLength={150} />
          </Field>
          <Field label="Maximum marks" required>
            <Input type="number" min={1} max={100} step="0.5" value={criterionMax} onChange={e => setCriterionMax(e.target.value)} required />
          </Field>
          <Field label="Description">
            <Textarea rows={3} value={criterionDesc} onChange={e => setCriterionDesc(e.target.value)} maxLength={1000} />
          </Field>
          {rubricError ? <p role="alert" className="text-sm text-red-700">{rubricError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={savingCriterion} onClick={() => setRubricOpen(false)}>Cancel</Button>
            <Button type="submit" loading={savingCriterion}>Add criterion</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(corrTarget)} onClose={() => !corrBusy && setCorrTarget(null)} title={`Correct published marks · ${corrTarget?.projectTitle ?? ""}`}>
        <form onSubmit={(e) => void submitAdminCorrection(e)} className="space-y-4">
          <div className="space-y-2.5">
            {corrTarget?.evaluation.scores.map(s => (
              <div key={s.rubricCriterionId} className="flex items-center justify-between gap-3">
                <span className="text-sm text-ink">{s.criterionName}</span>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min={0}
                    max={s.maximumMarks}
                    step="0.5"
                    value={corrScores[s.rubricCriterionId] ?? s.awardedMarks}
                    onChange={e => setCorrScores(prev => ({ ...prev, [s.rubricCriterionId]: Number(e.target.value) }))}
                    className="w-24 text-center"
                    required
                  />
                  <span className="text-xs text-stone-400">/ {s.maximumMarks}</span>
                </div>
              </div>
            ))}
          </div>
          <Field label="Reason for correction" required>
            <Textarea rows={3} value={corrReason} onChange={e => setCorrReason(e.target.value)} placeholder="Document the official reason for this mark correction" required maxLength={500} />
          </Field>
          {corrError ? <p role="alert" className="text-sm text-red-700">{corrError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={corrBusy} onClick={() => setCorrTarget(null)}>Cancel</Button>
            <Button type="submit" loading={corrBusy} disabled={!corrReason.trim()}>Log correction</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
