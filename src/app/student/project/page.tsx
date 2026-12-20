"use client";

import { useEffect, useState } from "react";
import { FolderKanban, Pencil } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, Textarea } from "@/components/ui";
import { useToast } from "@/hooks/use-toast";
import { getMyProjects, updateStudentProject, type ProjectRecord } from "@/services/lifecycle-api";

export default function ProjectPage() {
  const { toast } = useToast();
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [editing, setEditing] = useState<ProjectRecord | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [objectives, setObjectives] = useState("");
  const [methodology, setMethodology] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true); setError(null);
    void getMyProjects().then(rows => { if (active) setProjects(rows); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Could not load projects."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  const openEdit = (project: ProjectRecord) => {
    setSaveError(null);
    setEditing(project);
    setTitle(project.title);
    setDescription(project.description ?? "");
    setObjectives(project.objectives ?? "");
    setMethodology(project.methodology ?? "");
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await updateStudentProject(editing.id, {
        title: title.trim(),
        description: description.trim() || undefined,
        objectives: objectives.trim() || undefined,
        methodology: methodology.trim() || undefined,
      });
      toast("success", "Project updated", `“${updated.title}” saved to PostgreSQL.`);
      setEditing(null);
      setReloadKey(k => k + 1);
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : "Could not update project.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div><h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Project details</h2><p className="mt-1 text-sm text-ink-soft">Projects associated with your group memberships.</p></div>
      {loading ? <p role="status" className="text-sm text-ink-soft">Loading projects…</p> : null}
      {error ? <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}<Button variant="outline" size="sm" className="ml-3" onClick={() => setReloadKey(key => key + 1)}>Retry</Button></div> : null}
      {!loading && !error && projects.length === 0 ? <Card className="p-8"><EmptyState icon={<FolderKanban className="h-5 w-5" />} title="No project yet" body="Project records will appear here when associated with your group." /></Card> : null}
      {projects.map(project => (
        <Card key={project.id}>
          <CardHeader
            title={project.title}
            subtitle={<Badge tone="violet">{project.status}</Badge>}
            action={
              <Button size="sm" variant="outline" onClick={() => openEdit(project)}>
                <Pencil className="h-3.5 w-3.5" /> Edit details
              </Button>
            }
          />
          <div className="space-y-6 px-5 py-6 sm:px-7">
            <div><h4 className="text-xs font-bold uppercase tracking-[0.1em] text-stone-400">Description</h4><p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-ink-soft">{project.description || "No description recorded."}</p></div>
            <div><h4 className="text-xs font-bold uppercase tracking-[0.1em] text-stone-400">Objectives</h4><p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{project.objectives || "No objectives recorded."}</p></div>
            <div><h4 className="text-xs font-bold uppercase tracking-[0.1em] text-stone-400">Methodology</h4><p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{project.methodology || "No methodology recorded yet."}</p></div>
          </div>
        </Card>
      ))}

      <Modal open={editing !== null} onClose={() => !saving && setEditing(null)} title="Edit project details" wide>
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <Field label="Project title" required>
            <Input value={title} onChange={e => setTitle(e.target.value)} required maxLength={200} />
          </Field>
          <Field label="Description">
            <Textarea rows={4} value={description} onChange={e => setDescription(e.target.value)} maxLength={2000} />
          </Field>
          <Field label="Objectives">
            <Textarea rows={4} value={objectives} onChange={e => setObjectives(e.target.value)} maxLength={2000} />
          </Field>
          <Field label="Methodology">
            <Textarea rows={4} value={methodology} onChange={e => setMethodology(e.target.value)} maxLength={2000} />
          </Field>
          {saveError ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{saveError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" loading={saving} disabled={!title.trim()}>Save changes</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
