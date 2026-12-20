"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, Plus, RotateCcw, Send, Trash2 } from "lucide-react";
import { Avatar, Button, Card, CardHeader, EmptyState, Field, Input, Textarea, StatusBadge } from "@/components/ui";
import { getMyGroups, removeProposalMember, submitGroupProposal, addProposalMember, type GroupWorkflow } from "@/services/lifecycle-api";
import { UndoStack } from "@/lib/undo-stack";

interface ProposalDraft {
  projectTitle: string;
  description: string;
  objectives: string;
  memberRegistrationNumbers: string[];
}

export default function ProposeGroupPage() {
  const [groups, setGroups] = useState<GroupWorkflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [projectTitle, setProjectTitle] = useState("");
  const [description, setDescription] = useState("");
  const [objectives, setObjectives] = useState("");
  const [memberRegistrationNumbers, setMemberRegistrationNumbers] = useState<string[]>([""]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [memberGroup, setMemberGroup] = useState("");
  const [memberRegistrationNumber, setMemberRegistrationNumber] = useState("");
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const undoStack = useRef(new UndoStack<ProposalDraft>());
  const [undoCount, setUndoCount] = useState(0);

  const rememberDraft = () => {
    undoStack.current.push({ projectTitle, description, objectives, memberRegistrationNumbers: [...memberRegistrationNumbers] });
    setUndoCount(undoStack.current.size);
  };

  const undoDraft = () => {
    const previous = undoStack.current.pop();
    if (!previous) return;
    setProjectTitle(previous.projectTitle);
    setDescription(previous.description);
    setObjectives(previous.objectives);
    setMemberRegistrationNumbers(previous.memberRegistrationNumbers);
    setUndoCount(undoStack.current.size);
    setFormError(null);
  };

  useEffect(() => {
    let active = true;
    setLoading(true); setLoadError(null);
    void getMyGroups().then(value => { if (active) setGroups(value); })
      .catch(error => { if (active) setLoadError(error instanceof Error ? error.message : "Could not load your group records."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  const activeGroup = groups.find(group => group.status.toLowerCase() === "active");
  const pendingProposal = groups.find(group => group.formationMethod === "StudentProposal" && group.status.toLowerCase() === "pending");
  const latestProposal = groups.find(group => group.formationMethod === "StudentProposal");

  const submit = async () => {
    setSubmitting(true); setFormError(null);
    try {
      await submitGroupProposal({
        projectTitle,
        description: description.trim() || undefined,
        objectives: objectives.trim() || undefined,
        memberRegistrationNumbers: memberRegistrationNumbers.map(value => value.trim()).filter(Boolean),
      });
      setProjectTitle(""); setDescription(""); setObjectives(""); setMemberRegistrationNumbers([""]);
      undoStack.current.clear(); setUndoCount(0);
      setReloadKey(key => key + 1);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not submit the proposal.");
    } finally { setSubmitting(false); }
  };

  const addMember = async () => {
    if (!pendingProposal || !memberRegistrationNumber.trim()) return;
    setMemberBusy(true); setMemberError(null);
    try {
      await addProposalMember(pendingProposal.id, memberRegistrationNumber.trim());
      setMemberRegistrationNumber(""); setReloadKey(key => key + 1);
    } catch (error) {
      setMemberError(error instanceof Error ? error.message : "Could not add teammate.");
    } finally { setMemberBusy(false); }
  };

  const removeMember = async (groupId: string, studentId: string) => {
    setMemberBusy(true); setMemberError(null);
    try {
      await removeProposalMember(groupId, studentId);
      setReloadKey(key => key + 1);
    } catch (error) {
      setMemberError(error instanceof Error ? error.message : "Could not remove teammate.");
    } finally { setMemberBusy(false); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Propose a group</h2>
        <p className="mt-1 text-sm text-ink-soft">Proposals are stored as pending groups with a project and roster; the coordinator activates them after review.</p>
      </div>

      {loading ? <p role="status" className="text-sm text-ink-soft">Loading your groups…</p> : null}
      {loadError ? <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">{loadError}<Button variant="outline" size="sm" className="ml-3" onClick={() => setReloadKey(key => key + 1)}>Retry</Button></div> : null}

      {groups.filter(group => group.formationMethod === "StudentProposal").map(proposal => (
        <Card key={proposal.id} className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div><h3 className="font-display text-lg font-semibold text-ink">{proposal.projectTitle ?? "Project proposal"}</h3><p className="mt-1 text-xs text-ink-soft">{proposal.academicSessionName} · created {new Date(proposal.createdAt).toLocaleDateString()}</p></div>
            <StatusBadge status={proposal.status} />
          </div>
          {proposal.projectDescription ? <p className="mt-3 text-sm text-ink-soft">{proposal.projectDescription}</p> : null}
          {proposal.projectObjectives ? <p className="mt-2 whitespace-pre-line text-sm text-ink-soft">{proposal.projectObjectives}</p> : null}
          <div className="mt-4 flex flex-wrap gap-2">{proposal.members.map(member => <span key={member.studentId} className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs"><Avatar name={member.fullName} size="xs" />{member.fullName} · {member.registrationNumber}{proposal.status === "Pending" && member.status === "Pending" ? <button type="button" title="Remove member from pending proposal" disabled={memberBusy} onClick={() => void removeMember(proposal.id, member.studentId)} className="text-red-600 disabled:opacity-50"><Trash2 className="h-3 w-3" /></button> : null}</span>)}</div>
          {proposal.status === "Pending" ? <div className="mt-4 flex gap-2"><Input value={memberGroup === proposal.id ? memberRegistrationNumber : ""} onFocus={() => setMemberGroup(proposal.id)} onChange={event => { setMemberGroup(proposal.id); setMemberRegistrationNumber(event.target.value); }} placeholder="Teammate registration number" /><Button variant="outline" loading={memberBusy} disabled={memberGroup !== proposal.id || !memberRegistrationNumber.trim()} onClick={() => void addMember()}><Plus className="h-4 w-4" /> Add</Button></div> : null}
        </Card>
      ))}

      {memberError ? <p role="alert" className="text-sm text-red-700">{memberError}</p> : null}
      {activeGroup ? <Card className="flex items-start gap-3 border-brand-200 bg-brand-50/60 p-5"><CheckCircle2 className="h-5 w-5 shrink-0 text-brand-700" /><p className="text-sm text-brand-900">Your group is active for {activeGroup.academicSessionName}. You cannot submit another proposal for this session.</p></Card> : null}
      {pendingProposal ? <Card className="flex items-center gap-3 border-amber-200 bg-amber-50/70 p-5"><Loader2 className="h-5 w-5 animate-spin text-amber-700" /><p className="text-sm text-amber-900">Your proposal is awaiting Admin review.</p></Card> : null}

      {!activeGroup && !pendingProposal ? <Card>
        <CardHeader title={latestProposal?.status === "Rejected" ? "Submit a new proposal" : "New project proposal"} subtitle="The current schema stores project title, description and objectives; it has no separate domain or review-note fields." action={<Button type="button" size="sm" variant="outline" disabled={!undoCount || submitting} onClick={undoDraft}><RotateCcw className="h-3.5 w-3.5" /> Undo draft edit</Button>} />
        <div className="space-y-5 px-5 py-5 sm:px-6">
          <Field label="Project title" required><Input value={projectTitle} onChange={event => { rememberDraft(); setProjectTitle(event.target.value); }} placeholder="Project title" /></Field>
          <Field label="Teammates" required hint="Enter 1–3 registration numbers; you are included automatically.">
            <div className="space-y-2">{memberRegistrationNumbers.map((value, index) => <div key={index} className="flex gap-2"><Input value={value} onChange={event => { rememberDraft(); setMemberRegistrationNumbers(list => list.map((item, itemIndex) => itemIndex === index ? event.target.value : item)); }} placeholder="Student registration number" />{memberRegistrationNumbers.length > 1 ? <button type="button" aria-label="Remove teammate field" onClick={() => { rememberDraft(); setMemberRegistrationNumbers(list => list.filter((_, itemIndex) => itemIndex !== index)); }}><Trash2 className="h-4 w-4 text-stone-500" /></button> : null}</div>)}</div>
            {memberRegistrationNumbers.length < 3 ? <Button type="button" variant="ghost" size="sm" onClick={() => { rememberDraft(); setMemberRegistrationNumbers(list => [...list, ""]); }}><Plus className="h-3.5 w-3.5" /> Add teammate</Button> : null}
          </Field>
          <Field label="Project description"><Textarea rows={4} value={description} onChange={event => { rememberDraft(); setDescription(event.target.value); }} /></Field>
          <Field label="Objectives" hint="Enter objectives as text; the current Project entity stores this field as text."><Textarea rows={4} value={objectives} onChange={event => { rememberDraft(); setObjectives(event.target.value); }} /></Field>
          {formError ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{formError}</p> : null}
          <div className="flex justify-end"><Button loading={submitting} disabled={!projectTitle.trim() || memberRegistrationNumbers.every(value => !value.trim())} onClick={() => void submit()}><Send className="h-4 w-4" /> Submit for review</Button></div>
        </div>
      </Card> : null}
    </div>
  );
}
