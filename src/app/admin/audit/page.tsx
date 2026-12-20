"use client";

import { useEffect, useState } from "react";
import { ScrollText } from "lucide-react";
import { Badge, Button, Card, EmptyState, SearchInput, Select, tdClass, thClass } from "@/components/ui";
import { Pagination } from "@/components/admin/pagination";
import { formatDateTime } from "@/lib/utils";
import { getRecentActivity, type PagedResponse, type RecentActivityRecord } from "@/services/admin-api";

const PAGE_SIZE = 20;

function roleTone(role: string | undefined): "brand" | "sky" | "violet" | "stone" {
  switch (role?.toLowerCase()) {
    case "admin": return "brand";
    case "advisor": return "sky";
    case "student": return "violet";
    default: return "stone";
  }
}

export default function AuditPage() {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PagedResponse<RecentActivityRecord> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void getRecentActivity(
      page,
      PAGE_SIZE,
      debouncedQuery || undefined,
      roleFilter === "all" ? undefined : roleFilter,
    ).then((response) => {
      if (active) setResult(response);
    }).catch((requestError: unknown) => {
      if (active) setError(requestError instanceof Error ? requestError.message : "Could not load recent activity.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [page, debouncedQuery, roleFilter, reloadKey]);

  const rows = result?.items ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Audit log</h2>
        <p className="mt-1 text-sm text-ink-soft">Append-only activity recorded by the application.</p>
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:px-5">
          <SearchInput value={query} onChange={(value) => { setPage(1); setQuery(value); }} placeholder="Search actor, action, entity, details…" className="sm:w-96" />
          <Select value={roleFilter} onChange={(event) => { setPage(1); setRoleFilter(event.target.value); }} className="sm:w-48">
            <option value="all">All roles</option>
            <option value="admin">Administrators</option>
            <option value="advisor">Advisors</option>
            <option value="student">Students</option>
          </Select>
          <span className="ml-auto text-xs text-ink-soft">{result?.totalCount ?? "—"} matching entries</span>
        </div>
        <div className="scroll-slim overflow-x-auto">
          <table className="w-full min-w-[880px]">
            <thead className="border-b border-line bg-cream/70">
              <tr>
                <th className={thClass}>When</th>
                <th className={thClass}>Actor</th>
                <th className={thClass}>Action</th>
                <th className={thClass}>Entity</th>
                <th className={thClass}>Details</th>
              </tr>
            </thead>
            {!loading && !error ? (
              <tbody className="divide-y divide-line/70">
                {rows.map((entry) => (
                  <tr key={entry.id} className="transition hover:bg-cream/60">
                    <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{formatDateTime(entry.createdAt)}</td>
                    <td className={tdClass}>
                      {entry.actor ? (
                        <>
                          <span className="block font-medium">{entry.actor.fullName}</span>
                          <Badge tone={roleTone(entry.actor.role)} className="mt-1">{entry.actor.role}</Badge>
                        </>
                      ) : <span className="text-ink-soft">System / Unknown actor</span>}
                    </td>
                    <td className={`${tdClass} font-medium`}>{entry.action}</td>
                    <td className={`${tdClass} font-mono text-xs text-ink-soft`}>
                      {entry.entityType}{entry.entityId ? ` · ${entry.entityId}` : ""}
                    </td>
                    <td className={`${tdClass} max-w-[360px] text-[13px] leading-snug text-ink-soft`}>{entry.details ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            ) : null}
          </table>
          {loading ? <p role="status" className="p-6 text-center text-sm text-ink-soft">Loading audit activity…</p> : null}
          {error ? (
            <div className="p-6 text-center">
              <p role="alert" className="text-sm text-red-700">{error}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => setReloadKey((key) => key + 1)}>Retry</Button>
            </div>
          ) : null}
          {!loading && !error && rows.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<ScrollText className="h-5 w-5" />} title="No log entries match" body="Adjust the search or role filter." />
            </div>
          ) : null}
        </div>
        {!loading && !error && result ? (
          <Pagination page={result.page} pageSize={result.pageSize} totalCount={result.totalCount} totalPages={result.totalPages} onPageChange={setPage} />
        ) : null}
      </Card>
    </div>
  );
}
