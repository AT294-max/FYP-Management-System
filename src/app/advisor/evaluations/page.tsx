"use client";

import { useMemo, useState } from "react";
import { useRemoteRequest } from "@/hooks/use-remote-request";
import { Award, EyeOff, FileEdit, Lock, Save, Send } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn, formatDateTime, formatStatusLabel } from "@/lib/utils";
import {
  getAdvisorCorrectionRequests,
  getAdvisorEvaluations,
  getAdvisorGroups,
  getAdvisorGroupSubmissions,
  getAdvisorRubric,
  requestEvaluationCorrection,
  submitAdvisorEvaluation,
  type AdvisorGroup,
  type EvaluationCorrectionRecord,
  type EvaluationRecord,
  type RubricCriterionRecord,
  type SubmissionRecord,
} from "@/services/lifecycle-api";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, ProgressBar, Select, StatusBadge, Textarea } from "@/components/ui";

type FormScores = Record<string, number | undefined>;
interface EvaluationFormState {
  key: string;
  scores: FormScores;
  feedback: string;
  submissionId: string;
  error: string | null;
}

export default function AdvisorEvaluationsPage() {
  const { toast } = useToast();
  const [groups, setGroups] = useState<AdvisorGroup[]>([]);
  const [rubric, setRubric] = useState<RubricCriterionRecord[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluationRecord[]>([]);
  const [corrections, setCorrections] = useState<EvaluationCorrectionRecord[]>([]);
  const [submissionsByGroup, setSubmissionsByGroup] = useState<Record<string, SubmissionRecord[]>>({});
  const [groupId, setGroupId] = useState("");
  const [formSelection, setFormSelection] = useState(0);
  const [evaluationFormState, setEvaluationFormState] = useState<EvaluationFormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [corrTarget, setCorrTarget] = useState<EvaluationRecord | null>(null);
  const [corrScores, setCorrScores] = useState<Record<string, number>>({});
  const [corrReason, setCorrReason] = useState("");
  const [corrBusy, setCorrBusy] = useState(false);
  const [corrError, setCorrError] = useState<string | null>(null);

  const { loading, error: loadError } = useRemoteRequest(
    async isActive => {
      const [groupRows, rubricRows, evalRows, corrRows] = await Promise.all([
        getAdvisorGroups(),
        getAdvisorRubric(),
        getAdvisorEvaluations(),
        getAdvisorCorrectionRequests(),
      ]);
      const subEntries = await Promise.all(
        groupRows.map(async g => [g.groupId, await getAdvisorGroupSubmissions(g.groupId)] as const),
      );
      if (!isActive()) return;
      setGroups(groupRows);
      setRubric(rubricRows);
      setEvaluations(evalRows);
      setCorrections(corrRows);
      setSubmissionsByGroup(Object.fromEntries(subEntries));
      setGroupId(current => (current && groupRows.some(g => g.groupId === current) ? current : groupRows[0]?.groupId ?? ""));
    },
    [reloadKey],
  );

  const selectedGroup = groups.find(g => g.groupId === groupId);
  const rubricForGroup = useMemo(
    () => rubric.filter(criterion => criterion.academicSessionId === null || criterion.academicSessionId === selectedGroup?.academicSessionId),
    [rubric, selectedGroup?.academicSessionId],
  );
  const groupSubmissions = selectedGroup ? (submissionsByGroup[selectedGroup.groupId] ?? []) : [];
  const existing = selectedGroup?.projectId ? evaluations.find(e => e.projectId === selectedGroup.projectId) : undefined;
  const locked = existing?.status.toLowerCase() === "published";

  const selectGroup = (value: string) => {
    setGroupId(value);
    setFormSelection(version => version + 1);
  };
  const formKey = `${reloadKey}:${formSelection}:${groupId}:${existing?.id ?? "new"}:${existing?.status ?? ""}:${groupSubmissions[0]?.id ?? ""}`;
  const initialForm: EvaluationFormState = {
    key: formKey,
    scores: existing
      ? Object.fromEntries(existing.scores.map(score => [score.rubricCriterionId, score.awardedMarks]))
      : {},
    feedback: existing?.feedback ?? "",
    submissionId: existing?.submissionId ?? groupSubmissions[0]?.id ?? "",
    error: null,
  };
  const form = evaluationFormState?.key === formKey ? evaluationFormState : initialForm;
  const updateForm = (update: (current: EvaluationFormState) => EvaluationFormState) => {
    setEvaluationFormState(current => update(current?.key === formKey ? current : initialForm));
  };
  const scores = form.scores;
  const feedback = form.feedback;
  const submissionId = form.submissionId;
  const formError = form.error;
  const setScores = (update: (current: FormScores) => FormScores) => {
    updateForm(current => ({ ...current, scores: update(current.scores) }));
  };
  const setFeedback = (value: string) => updateForm(current => ({ ...current, feedback: value }));
  const setSubmissionId = (value: string) => updateForm(current => ({ ...current, submissionId: value }));
  const setFormError = (value: string | null) => updateForm(current => ({ ...current, error: value }));

  const computedTotal = useMemo(
    () => rubricForGroup.reduce((sum, criterion) => sum + (scores[criterion.id] ?? 0), 0),
    [rubricForGroup, scores],
  );
  const maxTotal = useMemo(() => rubricForGroup.reduce((sum, c) => sum + c.maximumMarks, 0), [rubricForGroup]);
  const allFilled = rubricForGroup.length > 0 && rubricForGroup.every(c => scores[c.id] !== undefined);

  const submit = async (isDraft = false) => {
    if (!selectedGroup?.projectId || !submissionId) return;
    setBusy(true);
    setFormError(null);
    try {
      const saved = await submitAdvisorEvaluation(selectedGroup.projectId, {
        submissionId,
        feedback: feedback.trim() || undefined,
        isDraft,
        scores: rubricForGroup.map(c => ({
          rubricCriterionId: c.id,
          awardedMarks: scores[c.id] ?? 0,
        })),
      });
      const currentCriterionIds = new Set(rubricForGroup.map(criterion => criterion.id));
      const totalSaved = saved.scores
        .filter(score => currentCriterionIds.has(score.rubricCriterionId))
        .reduce((sum, score) => sum + score.awardedMarks, 0);
      toast(
        isDraft ? "info" : "success",
        isDraft ? "Draft saved" : existing ? "Evaluation updated" : "Evaluation submitted",
        `Saved ${totalSaved}/${maxTotal} marks.`,
      );
      setReloadKey(k => k + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save evaluation.");
    } finally {
      setBusy(false);
    }
  };

  const openCorrectionModal = (evaluation: EvaluationRecord) => {
    const initial: Record<string, number> = {};
    for (const s of evaluation.scores) initial[s.rubricCriterionId] = s.awardedMarks;
    setCorrTarget(evaluation);
    setCorrScores(initial);
    setCorrReason("");
    setCorrError(null);
  };

  const submitCorrection = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!corrTarget) return;
    setCorrBusy(true);
    setCorrError(null);
    try {
      await requestEvaluationCorrection(corrTarget.id, {
        reason: corrReason.trim(),
        scores: corrTarget.scores.map(s => ({
          rubricCriterionId: s.rubricCriterionId,
          awardedMarks: corrScores[s.rubricCriterionId] ?? s.awardedMarks,
        })),
      });
      toast("success", "Correction request submitted", "Sent to coordinator for review and audit logging.");
      setCorrTarget(null);
      setReloadKey(k => k + 1);
    } catch (err) {
      setCorrError(err instanceof Error ? err.message : "Could not submit correction request.");
    } finally {
      setCorrBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Evaluations</h2>
        <p className="mt-1 text-sm text-ink-soft">Score assigned projects against active rubric criteria.</p>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3.5 text-sm text-sky-900">
        <EyeOff className="mt-0.5 h-5 w-5 shrink-0" />
        <p className="text-[13px] leading-relaxed">
          Students never see marks until an evaluation has status <strong>Published</strong>. Published evaluations are locked.
        </p>
      </div>

      {loading ? <p role="status" className="text-sm text-ink-soft">Loading rubric and evaluations…</p> : null}
      {loadError ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {loadError}
          <button type="button" className="ml-3 font-semibold underline" onClick={() => setReloadKey(k => k + 1)}>Retry</button>
        </div>
      ) : null}

      {!loading && !loadError ? (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <CardHeader
              title="Marking rubric"
              subtitle={`${rubricForGroup.length} active criteria · ${maxTotal} marks total`}
              action={
                <Select value={groupId} onChange={e => selectGroup(e.target.value)} className="w-56">
                  {groups.map(group => (
                    <option key={group.groupId} value={group.groupId}>{group.projectTitle ?? "Assigned project"}</option>
                  ))}
                </Select>
              }
            />
            {groups.length === 0 ? (
              <div className="p-6"><EmptyState icon={<Award className="h-5 w-5" />} title="No groups assigned" body="You can only evaluate groups assigned to you." /></div>
            ) : rubricForGroup.length === 0 ? (
              <div className="p-6"><EmptyState icon={<Award className="h-5 w-5" />} title="No rubric criteria configured" body="Contact an administrator to configure active rubric criteria." /></div>
            ) : !selectedGroup?.projectId || groupSubmissions.length === 0 ? (
              <div className="p-6"><EmptyState icon={<Award className="h-5 w-5" />} title="No submissions to evaluate" body="This group needs a project and at least one submission before an evaluation can be recorded." /></div>
            ) : (
              <div className="px-5 py-5 sm:px-6">
                {locked ? (
                  <p className="mb-4 flex items-start gap-2.5 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-[13px] leading-relaxed text-brand-900">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                    These marks are published and locked.
                  </p>
                ) : null}
                <Field label="Evaluated submission" required>
                  <Select value={submissionId} onChange={e => setSubmissionId(e.target.value)} disabled={locked} className="mb-4">
                    {groupSubmissions.map(sub => (
                      <option key={sub.id} value={sub.id}>{sub.fileName ?? sub.type} · v{sub.version} ({formatStatusLabel(sub.status)})</option>
                    ))}
                  </Select>
                </Field>
                <div className="space-y-3.5">
                  {rubricForGroup.map(criterion => {
                    const value = scores[criterion.id];
                    const invalid = value !== undefined && (value < 0 || value > criterion.maximumMarks);
                    return (
                      <div key={criterion.id} className="flex items-center gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-ink">{criterion.name}</p>
                          <ProgressBar value={value !== undefined && criterion.maximumMarks > 0 ? (Math.min(value, criterion.maximumMarks) / criterion.maximumMarks) * 100 : 0} className="mt-1.5 h-1" tone={invalid ? "bg-red-500" : "bg-brand-500"} />
                        </div>
                        <div className="flex w-32 shrink-0 items-center gap-1.5">
                          <Input
                            type="number"
                            min={0}
                            max={criterion.maximumMarks}
                            step="0.5"
                            value={value ?? ""}
                            disabled={locked}
                            placeholder="0"
                            onChange={e => {
                              const next = e.target.value === "" ? undefined : Number(e.target.value);
                              setScores(prev => ({ ...prev, [criterion.id]: next }));
                            }}
                            className={cn("text-center font-semibold", invalid && "border-red-400 ring-2 ring-red-100")}
                          />
                          <span className="shrink-0 text-xs text-stone-400">/ {criterion.maximumMarks}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-5 flex items-center justify-between rounded-xl bg-brand-950 px-5 py-4 text-cream">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-300">Computed total</p>
                    <p className="text-[11px] text-brand-200/80">{allFilled ? "All criteria scored" : "Score every criterion to submit"}</p>
                  </div>
                  <p className="font-display text-3xl font-semibold">
                    {computedTotal}
                    <span className="text-base font-normal text-brand-300">/{maxTotal}</span>
                  </p>
                </div>

                <Field label="Overall remarks" hint="Shown to students only after publication.">
                  <Textarea rows={3} value={feedback} onChange={e => setFeedback(e.target.value)} disabled={locked} className="mt-4" placeholder="Strengths, weaknesses, and panel notes…" />
                </Field>

                {formError ? <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{formError}</p> : null}
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  {locked && existing ? (
                    <Button variant="outline" onClick={() => openCorrectionModal(existing)}>
                      <FileEdit className="h-4 w-4" /> Request mark correction
                    </Button>
                  ) : (
                    <>
                      <Button variant="outline" onClick={() => void submit(true)} loading={busy} disabled={locked || !allFilled || !submissionId}>
                        <Save className="h-4 w-4" /> Save draft
                      </Button>
                      <Button onClick={() => void submit(false)} loading={busy} disabled={locked || !allFilled || !submissionId}>
                        <Send className="h-4 w-4" />
                        {existing && existing.status !== "Draft" ? "Update evaluation" : "Submit evaluation"}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            )}
          </Card>

          <Card className="h-fit lg:col-span-2">
            <CardHeader title="Your submitted evaluations" subtitle="Status and breakdowns" />
            <div className="space-y-3 px-5 py-5 sm:px-6">
              {evaluations.length === 0 ? (
                <EmptyState icon={<Award className="h-5 w-5" />} title="Nothing submitted yet" body="Use the rubric form to evaluate an assigned project." />
              ) : (
                evaluations.map(evaluation => {
                  const group = groups.find(g => g.projectId === evaluation.projectId);
                  const totalAwarded = evaluation.scores.reduce((sum, s) => sum + s.awardedMarks, 0);
                  const totalMax = evaluation.scores.reduce((sum, s) => sum + s.maximumMarks, 0);
                  return (
                    <div key={evaluation.id} className="rounded-xl border border-line p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-ink">{group?.projectTitle ?? "Assigned project"}</p>
                        <StatusBadge status={evaluation.status.toLowerCase()} />
                      </div>
                      <p className="mt-1 font-display text-2xl font-semibold text-ink">
                        {totalAwarded}
                        <span className="text-sm font-normal text-stone-400">/{totalMax}</span>
                      </p>
                      <div className="mt-2 space-y-1">
                        {evaluation.scores.map(score => (
                          <div key={score.id} className="flex items-center gap-2 text-[10.5px] text-ink-soft">
                            <span className="w-32 shrink-0 truncate">{score.criterionName}</span>
                            <ProgressBar value={score.maximumMarks > 0 ? (score.awardedMarks / score.maximumMarks) * 100 : 0} className="h-1 flex-1" tone="bg-brand-500" />
                            <span className="w-10 shrink-0 text-right font-medium">{score.awardedMarks}/{score.maximumMarks}</span>
                          </div>
                        ))}
                      </div>
                      <p className="mt-2 text-[11px] text-stone-400">
                        {evaluation.submittedAt ? `Submitted ${formatDateTime(evaluation.submittedAt)}` : "Draft"}
                        {evaluation.publishedAt ? ` · Published ${formatDateTime(evaluation.publishedAt)}` : " · Awaiting publication"}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </div>
      ) : null}

      {!loading && !loadError && corrections.length > 0 ? (
        <Card>
          <CardHeader title="Published-mark correction requests" subtitle="Audit history of your requested mark adjustments" />
          <ul className="divide-y divide-line/70">
            {corrections.map(corr => (
              <li key={corr.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-ink">{corr.projectTitle}</p>
                    <StatusBadge status={corr.status.toLowerCase()} />
                    <Badge tone="stone">{corr.oldTotal} → {corr.newTotal}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink-soft">Reason: {corr.reason}</p>
                  {corr.reviewNotes ? <p className="mt-0.5 text-xs text-brand-700">Admin note: {corr.reviewNotes}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Modal open={Boolean(corrTarget)} onClose={() => !corrBusy && setCorrTarget(null)} title="Request published-mark correction">
        <form onSubmit={(e) => void submitCorrection(e)} className="space-y-4">
          <p className="text-xs text-ink-soft">
            Published marks cannot be edited directly. Submit proposed scores with a formal justification for coordinator approval.
          </p>
          <div className="space-y-2.5">
            {corrTarget?.scores.map(s => (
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
            <Textarea rows={3} value={corrReason} onChange={e => setCorrReason(e.target.value)} placeholder="Explain the grading error or panel recalculation" required maxLength={500} />
          </Field>
          {corrError ? <p role="alert" className="text-sm text-red-700">{corrError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={corrBusy} onClick={() => setCorrTarget(null)}>Cancel</Button>
            <Button type="submit" loading={corrBusy} disabled={!corrReason.trim()}>Submit correction request</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
