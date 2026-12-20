import type { Evaluation, Group, GroupProposal, Milestone, Submission } from "@/types";
import { mockLatency, mockStore as db } from "./store";
import { findStudentByReg } from "./admin";

/**
 * Student service — maps to /api/student/* endpoints. Students can never
 * read another group's data, and unpublished marks are never returned
 * (least privilege, agent.md §4.4).
 */

export const MAX_UPLOAD_KB = 10 * 1024; // 10 MB, mirrors docs/PROJECT_REQUIREMENTS.md

function myGroupOrThrow(studentId: string): Group {
  const group = db.activeGroupOf(studentId);
  if (!group) throw new Error("You are not a member of an active group yet.");
  if (!group.memberIds.includes(studentId)) throw new Error("You are not a member of this group.");
  return group;
}

export function myProposal(studentId: string): GroupProposal | undefined {
  return db
    .listAsArray(db.proposals)
    .filter((p) => p.proposedById === studentId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
}

export function submissionsForGroup(groupId: string): Submission[] {
  return db
    .listAsArray(db.submissions)
    .filter((s) => s.groupId === groupId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function milestonesForGroup(groupId: string): Milestone[] {
  return db
    .listAsArray(db.milestones)
    .filter((m) => m.groupId === groupId)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

// -------------------------------------------------------------- proposals

export async function proposeGroup(
  studentId: string,
  studentName: string,
  input: { title: string; domain: string; summary: string; objectives: string[]; memberRegNos: string[] },
): Promise<GroupProposal> {
  if (!input.title.trim()) throw new Error("Project title is required.");
  if (!input.domain.trim()) throw new Error("Choose a project domain.");
  if (input.summary.trim().length < 40) throw new Error("Summary should be at least 40 characters so reviewers understand the idea.");
  const objectives = input.objectives.map((o) => o.trim()).filter(Boolean);
  if (objectives.length < 2) throw new Error("Add at least two objectives.");
  if (db.activeGroupOf(studentId)) throw new Error("You already belong to an active group — a student can only be in one per session.");
  const existingPending = db
    .listAsArray(db.proposals)
    .find((p) => p.proposedById === studentId && p.status === "pending");
  if (existingPending) throw new Error("You already have a proposal awaiting review.");
  if (input.memberRegNos.length < 1 || input.memberRegNos.length > 3) {
    throw new Error("Add 1–3 teammates (groups are 2–4 students including you).");
  }
  const memberIds = [studentId];
  for (const regNo of input.memberRegNos) {
    const student = findStudentByReg(regNo); // O(1) hash lookup by registration number
    if (!student) throw new Error(`No student found with registration number ${regNo.toUpperCase()}.`);
    if (memberIds.includes(student.id)) throw new Error(`${student.name} was added twice.`);
    const active = db.activeGroupOf(student.id);
    if (active) throw new Error(`${student.name} already belongs to ${active.code} and cannot join another group.`);
    memberIds.push(student.id);
  }
  await mockLatency();
  const id = db.nextId("prop");
  const proposal: GroupProposal = {
    id,
    title: input.title.trim(),
    domain: input.domain.trim(),
    summary: input.summary.trim(),
    objectives,
    sessionId: db.activeSession()?.id ?? "ses-2",
    proposedById: studentId,
    memberIds,
    status: "pending",
    submittedAt: new Date().toISOString(),
  };
  db.proposals.set(id, proposal);
  db.log({ actorName: studentName, actorRole: "student", action: "Submitted proposal", entity: `GroupProposal ${id}`, details: `“${proposal.title}” proposed with ${memberIds.length} members.` });
  db.enqueueNotification({ userId: "usr-admin", title: "Group proposal awaiting review", body: `${studentName} proposed “${proposal.title}” (${memberIds.length} members).`, type: "warning" });
  db.commit();
  return proposal;
}

// ---------------------------------------------------------------- project

export async function updateProject(
  studentId: string,
  studentName: string,
  patch: { title?: string; domain?: string; description?: string; objectives?: string[] },
): Promise<void> {
  const group = myGroupOrThrow(studentId);
  const project = db.projectForGroup(group.id);
  if (!project) throw new Error("No project exists for this group yet.");
  if (patch.title !== undefined && !patch.title.trim()) throw new Error("Title cannot be empty.");
  await mockLatency();
  if (patch.title) project.title = patch.title.trim();
  if (patch.domain) project.domain = patch.domain;
  if (patch.description !== undefined) project.description = patch.description.trim();
  if (patch.objectives) project.objectives = patch.objectives.map((o) => o.trim()).filter(Boolean);
  project.updatedAt = new Date().toISOString();
  db.log({ actorName: studentName, actorRole: "student", action: "Updated project", entity: `Project ${project.id}`, details: `${group.code} project details updated.` });
  if (group.advisorId) {
    db.enqueueNotification({ userId: group.advisorId, title: "Project details updated", body: `${group.code} updated their project information.`, type: "info" });
  }
  db.commit();
}

// -------------------------------------------------------------- submission

/**
 * Registers a new submission VERSION from picked-file metadata. No file
 * content leaves the browser in this prototype — the production flow uploads
 * to private storage through the API with type/size checks and authorized
 * downloads (agent.md §4.9).
 */
export async function submitDocument(
  studentId: string,
  studentName: string,
  input: { type: Submission["type"]; fileName: string; fileSizeKB: number; note: string },
): Promise<Submission> {
  const group = myGroupOrThrow(studentId);
  const ext = input.fileName.split(".").pop()?.toLowerCase();
  if (ext !== "pdf" && ext !== "docx") throw new Error("Only PDF or DOCX files are accepted.");
  if (input.fileSizeKB <= 0) throw new Error("The selected file appears to be empty.");
  if (input.fileSizeKB > MAX_UPLOAD_KB) throw new Error("Files are limited to 10 MB.");
  await mockLatency(420);
  const siblings = db
    .listAsArray(db.submissions)
    .filter((s) => s.groupId === group.id && s.type === input.type);
  const version = siblings.reduce((max, s) => Math.max(max, s.version), 0) + 1;
  const id = db.nextId("sub");
  const submission: Submission = {
    id,
    groupId: group.id,
    type: input.type,
    version,
    fileName: input.fileName,
    fileType: ext,
    fileSizeKB: Math.round(input.fileSizeKB),
    note: input.note.trim(),
    submittedById: studentId,
    submittedAt: new Date().toISOString(),
    status: "pending-review",
    feedback: [],
  };
  db.submissions.set(id, submission);
  db.log({ actorName: studentName, actorRole: "student", action: "Submitted document", entity: `Submission ${id}`, details: `${group.code} ${input.type} v${version} registered (${input.fileName}).` });
  if (group.advisorId) {
    db.enqueueNotification({ userId: group.advisorId, title: "New submission to review", body: `${group.name} submitted ${input.type} v${version} (${input.fileName}).`, type: "info" });
  }
  db.commit();
  return submission;
}

// ------------------------------------------------------------------ invites

export async function inviteByRegNo(
  studentId: string,
  studentName: string,
  regNo: string,
  context: "active-group" | "proposal-draft",
): Promise<string> {
  const target = findStudentByReg(regNo);
  if (!target) throw new Error(`No student found with registration number ${regNo.toUpperCase()}.`);
  if (target.id === studentId) throw new Error("That is your own registration number.");
  const existingGroup = db.activeGroupOf(target.id);
  if (existingGroup) throw new Error(`${target.name} already belongs to ${existingGroup.code}.`);
  const already = db.listAsArray(db.invites).find((i) => i.fromStudentId === studentId && i.toStudentId === target.id);
  if (already) throw new Error(`You already invited ${target.name}.`);
  await mockLatency(220);
  const myGroup = db.activeGroupOf(studentId);
  const id = db.nextId("inv");
  db.invites.set(id, {
    id,
    fromStudentId: studentId,
    toStudentId: target.id,
    groupId: myGroup?.id ?? null,
    context,
    createdAt: new Date().toISOString(),
  });
  const groupLabel = myGroup ? `${myGroup.code} (${myGroup.name})` : "a proposed group";
  db.enqueueNotification({
    userId: target.id,
    title: "Group invitation",
    body: `${studentName} invited you to join ${groupLabel}. (Simulated — acceptance flow arrives with the backend.)`,
    type: "info",
  });
  db.commit();
  return target.name;
}

export function invitesSentBy(studentId: string) {
  return db
    .listAsArray(db.invites)
    .filter((i) => i.fromStudentId === studentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// ------------------------------------------------------------------ results

/**
 * Returns the group's evaluation ONLY when officially published — students
 * must never see unpublished marks (agent.md §6).
 */
export function publishedResultFor(studentId: string): Evaluation | null {
  const group = db.activeGroupOf(studentId);
  if (!group) return null;
  const evaluation = db.listAsArray(db.evaluations).find((e) => e.groupId === group.id);
  return evaluation && evaluation.status === "published" ? evaluation : null;
}

export function evaluationExistsForGroup(groupId: string): boolean {
  return db.listAsArray(db.evaluations).some((e) => e.groupId === groupId);
}
