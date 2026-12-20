"use client";

import { useEffect, useState } from "react";
import { BookOpen, Pencil, Plus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/utils";
import {
  createAdminGuideline,
  getAdminGuidelines,
  updateAdminGuideline,
  type GuidelineRecord,
} from "@/services/lifecycle-api";
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Select, Textarea } from "@/components/ui";

export default function GuidelinesPage() {
  const { toast } = useToast();
  const [guidelines, setGuidelines] = useState<GuidelineRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [editor, setEditor] = useState<GuidelineRecord | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] = useState("General");
  const [editContent, setEditContent] = useState("");
  const [editActive, setEditActive] = useState(true);

  const [publisher, setPublisher] = useState(false);
  const [publishForm, setPublishForm] = useState({ title: "", category: "General", contentText: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void getAdminGuidelines()
      .then(rows => { if (active) setGuidelines(rows); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Could not load guidelines."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  const openEditor = (g: GuidelineRecord) => {
    setFormError(null);
    setEditor(g);
    setEditTitle(g.title);
    setEditCategory(g.category);
    setEditContent(g.contentText);
    setEditActive(g.isActive);
  };

  const saveEdit = async () => {
    if (!editor) return;
    setBusy(true);
    setFormError(null);
    try {
      await updateAdminGuideline(editor.id, {
        title: editTitle.trim(),
        category: editCategory.trim(),
        contentText: editContent.trim(),
        isActive: editActive,
      });
      toast("success", "Guideline updated", `“${editTitle.trim()}” saved to PostgreSQL.`);
      setEditor(null);
      setReloadKey(k => k + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save guideline.");
    } finally {
      setBusy(false);
    }
  };

  const saveNew = async () => {
    setBusy(true);
    setFormError(null);
    try {
      await createAdminGuideline({
        title: publishForm.title.trim(),
        category: publishForm.category,
        contentText: publishForm.contentText.trim(),
      });
      toast("success", "Guideline published", `“${publishForm.title.trim()}” is now active for the Student Guideline Assistant.`);
      setPublisher(false);
      setPublishForm({ title: "", category: "General", contentText: "" });
      setReloadKey(k => k + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not publish guideline.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Official FYP guidelines</h2>
          <p className="mt-1 text-sm text-ink-soft">Admin-approved documents stored in PostgreSQL and used to ground the Student Guideline Assistant.</p>
        </div>
        <Button onClick={() => { setFormError(null); setPublisher(true); }}>
          <Plus className="h-4 w-4" /> Publish guideline
        </Button>
      </div>

      {loading ? <p role="status" className="text-sm text-ink-soft">Loading guidelines…</p> : null}
      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
          <button type="button" className="ml-3 font-semibold underline" onClick={() => setReloadKey(k => k + 1)}>Retry</button>
        </div>
      ) : null}

      {!loading && !error && guidelines.length === 0 ? (
        <Card className="p-8">
          <EmptyState
            icon={<BookOpen className="h-5 w-5" />}
            title="No official guidelines yet"
            body="Publish guidelines here so students and the grounded Guideline Assistant can cite them."
          />
        </Card>
      ) : null}

      <div className="space-y-4">
        {guidelines.map((guideline) => (
          <Card key={guideline.id} className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                  <BookOpen className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-display text-[17px] font-semibold leading-snug tracking-tight text-ink">{guideline.title}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <Badge tone="violet">{guideline.category}</Badge>
                    <Badge tone={guideline.isActive ? "brand" : "stone"}>{guideline.isActive ? "Active" : "Inactive"}</Badge>
                    <span className="text-xs text-stone-400">v{guideline.version} · Updated {formatDate(guideline.uploadedAt)}</span>
                  </div>
                </div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => openEditor(guideline)}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Button>
            </div>
            <p className="mt-3.5 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{guideline.contentText}</p>
          </Card>
        ))}
      </div>

      <Modal open={editor !== null} onClose={() => !busy && setEditor(null)} title={editor ? `Edit — ${editor.title}` : ""} wide>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" required>
              <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={200} />
            </Field>
            <Field label="Category" required>
              <Select value={editCategory} onChange={(e) => setEditCategory(e.target.value)}>
                {["General", "Submissions", "Policy", "Assessment", "Groups"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Status">
            <Select value={editActive ? "active" : "inactive"} onChange={(e) => setEditActive(e.target.value === "active")}>
              <option value="active">Active (visible to assistant)</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
          <Field label="Content" required>
            <Textarea rows={9} value={editContent} onChange={(e) => setEditContent(e.target.value)} maxLength={50000} />
          </Field>
          {formError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{formError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setEditor(null)}>Cancel</Button>
            <Button onClick={() => void saveEdit()} loading={busy} disabled={!editTitle.trim() || !editContent.trim()}>Save changes</Button>
          </div>
        </div>
      </Modal>

      <Modal open={publisher} onClose={() => !busy && setPublisher(false)} title="Publish new guideline" wide>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" required>
              <Input value={publishForm.title} onChange={(e) => setPublishForm({ ...publishForm, title: e.target.value })} placeholder="e.g. Proposal Formatting & Submission Rules" maxLength={200} />
            </Field>
            <Field label="Category" required>
              <Select value={publishForm.category} onChange={(e) => setPublishForm({ ...publishForm, category: e.target.value })}>
                {["General", "Submissions", "Policy", "Assessment", "Groups"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Content" required>
            <Textarea rows={8} value={publishForm.contentText} onChange={(e) => setPublishForm({ ...publishForm, contentText: e.target.value })} placeholder="Write the official guideline…" maxLength={50000} />
          </Field>
          {formError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{formError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setPublisher(false)}>Cancel</Button>
            <Button onClick={() => void saveNew()} loading={busy} disabled={!publishForm.title.trim() || !publishForm.contentText.trim()}>Publish guideline</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
