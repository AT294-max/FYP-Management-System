"use client";

import { useEffect, useState } from "react";
import { Download, FileText, FolderKanban, GitBranch } from "lucide-react";
import { Pagination } from "@/components/admin/pagination";
import { Badge, Button, Card, EmptyState, SearchInput, StatusBadge } from "@/components/ui";
import { useToast } from "@/hooks/use-toast";
import { buildProjectLifecycleGraph, type LifecycleNode } from "@/lib/project-lifecycle-graph";
import type { PagedResponse } from "@/services/admin-api";
import {
  downloadAdminSubmission,
  getAdminProjectMilestones,
  getAdminProjects,
  getAdminProjectSubmissions,
  getProjectEvaluations,
  type EvaluationRecord,
  type MilestoneRecord,
  type ProjectRecord,
  type SubmissionRecord,
} from "@/services/lifecycle-api";

const PAGE_SIZE = 10;

export default function ProjectsPage() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [projectsPage, setProjectsPage] = useState<PagedResponse<ProjectRecord> | null>(null);
  const [submissionsByProject, setSubmissionsByProject] = useState<Record<string, SubmissionRecord[]>>({});
  const [milestonesByProject, setMilestonesByProject] = useState<Record<string, MilestoneRecord[]>>({});
  const [evaluationsByProject, setEvaluationsByProject] = useState<Record<string, EvaluationRecord[]>>({});
  const [traceProjectId, setTraceProjectId] = useState<string | null>(null);
  const [traceMode, setTraceMode] = useState<"dfs" | "bfs">("dfs");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void getAdminProjects(page, PAGE_SIZE, debouncedSearch || undefined)
      .then(async response => {
        const details = await Promise.all(
          response.items.map(async project => {
            const [submissionsPage, milestones, evaluations] = await Promise.all([
              getAdminProjectSubmissions(project.id, 1, 20),
              getAdminProjectMilestones(project.id),
              getProjectEvaluations(project.id),
            ]);
            return { projectId: project.id, submissions: submissionsPage.items, milestones, evaluations };
          }),
        );
        if (!active) return;
        setProjectsPage(response);
        setSubmissionsByProject(Object.fromEntries(details.map(d => [d.projectId, d.submissions])));
        setMilestonesByProject(Object.fromEntries(details.map(d => [d.projectId, d.milestones])));
        setEvaluationsByProject(Object.fromEntries(details.map(d => [d.projectId, d.evaluations])));
      })
      .catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load projects.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [page, debouncedSearch, reloadKey]);

  const projects = projectsPage?.items ?? [];

  const getLifecycleTrace = (project: ProjectRecord): LifecycleNode[] => {
    const graph = buildProjectLifecycleGraph(
      project,
      milestonesByProject[project.id] ?? [],
      submissionsByProject[project.id] ?? [],
      evaluationsByProject[project.id] ?? [],
    );
    const startId = `group:${project.groupId}`;
    return traceMode === "dfs" ? graph.depthFirst(startId) : graph.breadthFirst(startId);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Project oversight</h2>
          <p className="mt-1 text-sm text-ink-soft">Projects, submissions, and graph-traced lifecycle from PostgreSQL.</p>
        </div>
        <SearchInput value={search} onChange={(val) => { setPage(1); setSearch(val); }} placeholder="Search project title or description…" className="sm:w-80" />
      </div>

      {loading ? <p role="status" className="text-sm text-ink-soft">Loading projects…</p> : null}
      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
          <button type="button" className="ml-3 font-semibold underline" onClick={() => setReloadKey(key => key + 1)}>Retry</button>
        </div>
      ) : null}
      {!loading && !error && projects.length === 0 ? (
        <Card className="p-6"><EmptyState icon={<FolderKanban className="h-5 w-5" />} title="No projects" body="Project records will appear here when groups have projects." /></Card>
      ) : null}

      {!loading && !error && projects.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {projects.map(project => {
            const submissions = submissionsByProject[project.id] ?? [];
            const showTrace = traceProjectId === project.id;
            const traceNodes = showTrace ? getLifecycleTrace(project) : [];
            return (
              <Card key={project.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <Badge tone="stone">Group {project.groupId.slice(0, 8)}</Badge>
                  <StatusBadge status={project.status} />
                </div>
                <h3 className="mt-3 font-display text-lg font-semibold text-ink">{project.title}</h3>
                <p className="mt-2 whitespace-pre-line text-sm text-ink-soft">{project.description ?? "No description recorded."}</p>
                <p className="mt-3 whitespace-pre-line text-xs text-ink-soft">Objectives: {project.objectives ?? "Not recorded"}</p>
                <div className="mt-4 border-t border-line pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-xs font-semibold text-stone-600">
                      <FileText className="h-4 w-4" /> Submission history ({submissions.length})
                    </p>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setTraceProjectId(showTrace ? null : project.id)}
                    >
                      <GitBranch className="h-3.5 w-3.5" /> {showTrace ? "Hide graph trace" : "Lifecycle graph"}
                    </Button>
                  </div>
                  {submissions.length ? (
                    <ul className="mt-2 space-y-2">
                      {submissions.map(submission => (
                        <li key={submission.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate">{submission.fileName ?? submission.type} · v{submission.version}</span>
                          <span className="flex items-center gap-2">
                            <StatusBadge status={submission.status} />
                            <button
                              type="button"
                              title="Download submission file"
                              onClick={() => void downloadAdminSubmission(submission.id, submission.fileName ?? `${submission.type}-v${submission.version}`).catch(err => toast("error", "Download unavailable", err instanceof Error ? err.message : undefined))}
                              className="rounded p-1 text-ink-soft hover:bg-stone-100 hover:text-ink"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mt-2 text-xs text-stone-500">No submission records on this page.</p>}
                </div>

                {showTrace ? (
                  <div className="mt-4 rounded-xl border border-line bg-cream/60 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                        Lifecycle graph ({traceMode.toUpperCase()} traversal · {traceNodes.length} nodes)
                      </p>
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          onClick={() => setTraceMode("dfs")}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${traceMode === "dfs" ? "bg-brand-700 text-white" : "bg-white text-ink-soft border border-line"}`}
                        >
                          DFS
                        </button>
                        <button
                          type="button"
                          onClick={() => setTraceMode("bfs")}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${traceMode === "bfs" ? "bg-brand-700 text-white" : "bg-white text-ink-soft border border-line"}`}
                        >
                          BFS
                        </button>
                      </div>
                    </div>
                    <ol className="space-y-1 text-xs">
                      {traceNodes.map((node, idx) => (
                        <li key={node.id} className="flex items-center gap-2">
                          <span className="w-5 text-right font-mono text-[10px] text-stone-400">{idx + 1}.</span>
                          <Badge tone="stone">{node.kind}</Badge>
                          <span className="truncate text-ink">{node.label}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      ) : null}

      {!loading && !error && projectsPage ? (
        <Card>
          <Pagination page={projectsPage.page} pageSize={projectsPage.pageSize} totalCount={projectsPage.totalCount} totalPages={projectsPage.totalPages} onPageChange={setPage} />
        </Card>
      ) : null}
    </div>
  );
}
