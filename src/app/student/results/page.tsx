"use client";

import { useEffect, useState } from "react";
import { Award, Lock, ShieldCheck } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { getMyProjects, getStudentProjectEvaluations, type EvaluationRecord, type ProjectRecord } from "@/services/lifecycle-api";
import { Badge, Button, Card, CardHeader, ProgressBar } from "@/components/ui";

export default function ResultsPage() {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void getMyProjects()
      .then(async projectRows => {
        const evalLists = await Promise.all(projectRows.map(p => getStudentProjectEvaluations(p.id)));
        if (active) {
          setProjects(projectRows);
          setEvaluations(evalLists.flat());
        }
      })
      .catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load published results.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [reloadKey]);

  const result = evaluations[0];
  const project = result ? projects.find(p => p.id === result.projectId) : projects[0];

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Results</h2>
          <p className="mt-1 text-sm text-ink-soft">Criterion-based marks, released by the coordinator.</p>
        </div>
        <p role="status" className="text-sm text-ink-soft">Loading results…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Results</h2>
          <p className="mt-1 text-sm text-ink-soft">Criterion-based marks, released by the coordinator.</p>
        </div>
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
          <Button variant="outline" size="sm" className="ml-3" onClick={() => setReloadKey(k => k + 1)}>Retry</Button>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Results</h2>
          <p className="mt-1 text-sm text-ink-soft">Criterion-based marks, released by the coordinator.</p>
        </div>
        <Card className="overflow-hidden">
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-stone-100 text-stone-500">
              <Lock className="h-7 w-7" />
            </span>
            <h3 className="mt-5 font-display text-2xl font-semibold tracking-tight text-ink">Marks are not published yet</h3>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
              Once your advisor submits the evaluation and the coordinator officially publishes results, the criterion
              breakdown appears here — never before.
            </p>
          </div>
        </Card>
      </div>
    );
  }

  const total = result.scores.reduce((sum, s) => sum + s.awardedMarks, 0);
  const maxTotal = result.scores.reduce((sum, s) => sum + s.maximumMarks, 0);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Results</h2>
          <p className="mt-1 text-sm text-ink-soft">{project?.title ?? "Project evaluation"}</p>
        </div>
        <Badge tone="brand" dot>
          Officially published {result.publishedAt ? `· ${formatDateTime(result.publishedAt)}` : ""}
        </Badge>
      </div>

      <Card className="overflow-hidden">
        <div className="bg-brand-950 px-6 py-8 text-cream sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-300">Official total</p>
              <p className="mt-2 font-display text-[56px] font-semibold leading-none tracking-tight">
                {total}
                <span className="text-2xl font-normal text-brand-300">/{maxTotal}</span>
              </p>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-brand-900/70 px-4 py-3 ring-1 ring-brand-100/15">
              <Award className="h-6 w-6 text-brand-300" />
              <div className="text-[13px] leading-snug">
                <p className="font-semibold">Criterion-computed total</p>
                <p className="text-brand-200/85">Sum of the rubric scores below</p>
              </div>
            </div>
          </div>
        </div>

        <CardHeader title="Criterion breakdown" subtitle="Published rubric scores" />
        <ul className="divide-y divide-line/70">
          {result.scores.map(score => {
            const pct = score.maximumMarks > 0 ? (score.awardedMarks / score.maximumMarks) * 100 : 0;
            return (
              <li key={score.id} className="px-5 py-4 sm:px-7">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-ink">{score.criterionName}</p>
                  <p className="font-display text-lg font-semibold text-ink">
                    {score.awardedMarks}<span className="text-xs font-normal text-stone-400">/{score.maximumMarks}</span>
                  </p>
                </div>
                <ProgressBar value={pct} className="mt-2 h-2" tone={pct >= 70 ? "bg-brand-600" : pct >= 50 ? "bg-amber-500" : "bg-red-500"} />
                {score.comments ? <p className="mt-1 text-xs text-ink-soft">{score.comments}</p> : null}
              </li>
            );
          })}
        </ul>

        {result.feedback ? (
          <div className="border-t border-line bg-cream/50 px-5 py-5 sm:px-7">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-stone-400">
              <ShieldCheck className="h-3.5 w-3.5" /> Advisor remarks
            </p>
            <p className="mt-3 text-sm leading-relaxed text-ink">{result.feedback}</p>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
