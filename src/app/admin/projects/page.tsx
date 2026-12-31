"use client";

import { useEffect, useState } from "react";
import { Download, FileText, FolderKanban } from "lucide-react";
import { Pagination } from "@/components/admin/pagination";
import { Badge, Button, Card, EmptyState, SearchInput, StatusBadge } from "@/components/ui";
import { useToast } from "@/hooks/use-toast";
import { useRemoteRequest } from "@/hooks/use-remote-request";
import type { PagedResponse } from "@/services/admin-api";
import {
  downloadAdminSubmission,
  getAdminProjects,
  getAdminProjectSubmissions,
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
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const { loading, error } = useRemoteRequest(
    async isActive => {
      const response = await getAdminProjects(page, PAGE_SIZE, debouncedSearch || undefined);
      const details = await Promise.all(
        response.items.map(async project => {
          const submissionsPage = await getAdminProjectSubmissions(project.id, 1, 20);
          return { projectId: project.id, submissions: submissionsPage.items };
        }),
      );
      if (!isActive()) return;
      setProjectsPage(response);
      setSubmissionsByProject(Object.fromEntries(details.map(d => [d.projectId, d.submissions])));
    },
    [page, debouncedSearch, reloadKey],
  );

  const projects = projectsPage?.items ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Project oversight</h2>
          <p className="mt-1 text-sm text-ink-soft">Monitor project progress, deliverables, and evaluation lifecycle.</p>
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
        <Card className="p-6"><EmptyState icon={<FolderKanban className="h-5 w-5" />} title="No projects yet" body="Projects will appear here when groups have project details." /></Card>
      ) : null}

      {!loading && !error && projects.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {projects.map(project => {
            const submissions = submissionsByProject[project.id] ?? [];
            return (
              <Card key={project.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <Badge tone="stone">FYP Project</Badge>
                  <StatusBadge status={project.status} />
                </div>
                <h3 className="mt-3 font-display text-lg font-semibold text-ink">{project.title}</h3>
                <p className="mt-2 whitespace-pre-line text-sm text-ink-soft">{project.description ?? "No description provided."}</p>
                <p className="mt-3 whitespace-pre-line text-xs text-ink-soft">Objectives: {project.objectives ?? "Not provided"}</p>
                <div className="mt-4 border-t border-line pt-3">
                  <p className="flex items-center gap-2 text-xs font-semibold text-stone-600">
                    <FileText className="h-4 w-4" /> Submission history ({submissions.length})
                  </p>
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
                  ) : <p className="mt-2 text-xs text-stone-500">No submissions on this page.</p>}
                </div>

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
