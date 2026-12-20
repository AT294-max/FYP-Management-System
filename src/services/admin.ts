import type {
  Advisor,
  AssignmentRecord,
  AuditLog,
  DeliverableType,
  Group,
  GroupProposal,
  Guideline,
  OfficialDeadline,
  Role,
  Student,
} from "@/types";
import { mockLatency, mockStore as db } from "./store";

/**
 * Admin service — every function maps to a future protected ASP.NET Core
 * endpoint (docs/API.md → /api/admin/*). Validation happens HERE, not in
 * components, mirroring server-side DTO validation (agent.md §4.5).
 */

const REG_NO_PATTERN = /^[A-Z]{2}\d{2}-[A-Z]{2,4}-\d{3}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_FILE_NOTE = "";

export function findStudentByReg(regNo: string): Student | undefined {
  // Secondary hash index lookup — O(1) (DSA: dictionary)
  const id = db.studentsByReg.get(regNo.trim().toUpperCase());
  return id ? db.students.get(id) : undefined;
}

export function listStudents(): Student[] {
  return db.listAsArray(db.students).sort((a, b) => a.regNo.localeCompare(b.regNo));
}

export function listAdvisors(): Advisor[] {
  return db.listAsArray(db.advisors).sort((a, b) => a.name.localeCompare(b.name));
}

export function listGroups(): Group[] {
  return db.listAsArray(db.groups).sort((a, b) => a.code.localeCompare(b.code));
}

export function listProposals(): GroupProposal[] {
  return db.listAsArray(db.proposals).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function listAssignments(): AssignmentRecord[] {
  return db.listAsArray(db.assignments).sort((a, b) => b.assignedAt.localeCompare(a.assignedAt));
}

export function assignmentForGroup(groupId: string): AssignmentRecord | undefined {
  return db.listAsArray(db.assignments).find((a) => a.groupId === groupId && !a.endedAt);
}

function nextGroupCode(sessionId: string): string {
  const session = db.sessions.get(sessionId);
  const year = session?.name.match(/(\d{4})/)?.[1].slice(-2) ?? "26";
  let max = 0;
  for (const g of db.groups.values()) {
    if (g.sessionId !== sessionId) continue;
    const n = Number(g.code.split("-").pop());
    if (!Number.isNaN(n)) max = Math.max(max, n);
  }
  for (const p of db.proposals.values()) void p; // proposals get codes only on approval
  return `FYP-${year}-${String(max + 1).padStart(2, "0")}`;
}

function assertAdvisorCapacity(advisorId: string): Advisor {
  const advisor = db.advisors.get(advisorId);
  if (!advisor) throw new Error("Advisor not found.");
  if (advisor.status !== "active") throw new Error(`${advisor.name} is not currently active.`);
  const load = db.advisorLoad(advisorId);
  if (load >= advisor.maxGroups) {
    throw new Error(`${advisor.name} already supervises the maximum of ${advisor.maxGroups} active groups.`);
  }
  return advisor;
}

// ---------------------------------------------------------------- students

export async function addStudent(
  actor: string,
  input: { regNo: string; name: string; email: string; program: string; semester: number },
): Promise<Student> {
  if (!REG_NO_PATTERN.test(input.regNo.trim())) throw new Error("Registration number must look like FA22-BCS-014.");
  if (!input.name.trim()) throw new Error("Name is required.");
  if (!EMAIL_PATTERN.test(input.email.trim())) throw new Error("Enter a valid email address.");
  if (input.semester < 1 || input.semester > 12) throw new Error("Semester must be between 1 and 12.");
  if (findStudentByReg(input.regNo)) throw new Error(`A student with ${input.regNo.toUpperCase()} already exists.`);
  const session = db.activeSession();
  if (!session) throw new Error("No active academic session.");
  await mockLatency();
  const student: Student = {
    id: db.nextId("stu"),
    regNo: input.regNo.trim().toUpperCase(),
    name: input.name.trim(),
    email: input.email.trim(),
    program: input.program.trim() || "BS Computer Science",
    semester: input.semester,
    sessionId: session.id,
    groupId: null,
    status: "active",
  };
  db.students.set(student.id, student);
  db.studentsByReg.set(student.regNo, student.id);
  db.log({ actorName: actor, actorRole: "admin", action: "Added student", entity: `Student ${student.regNo}`, details: `${student.name} enrolled in ${session.name}.` });
  db.commit();
  return student;
}

export async function updateStudent(
  actor: string,
  id: string,
  patch: Partial<Pick<Student, "regNo" | "name" | "email" | "program" | "semester" | "status">>,
): Promise<void> {
  const student = db.students.get(id);
  if (!student) throw new Error("Student not found.");
  if (patch.regNo && !REG_NO_PATTERN.test(patch.regNo)) throw new Error("Registration number must look like FA22-BCS-014.");
  if (patch.regNo && patch.regNo.toUpperCase() !== student.regNo) {
    if (findStudentByReg(patch.regNo)) throw new Error(`A student with ${patch.regNo.toUpperCase()} already exists.`);
  }
  if (patch.email && !EMAIL_PATTERN.test(patch.email)) throw new Error("Enter a valid email address.");
  await mockLatency();
  if (patch.regNo) {
    db.studentsByReg.delete(student.regNo);
    student.regNo = patch.regNo.toUpperCase();
    db.studentsByReg.set(student.regNo, student.id);
  }
  Object.assign(student, { ...patch, regNo: student.regNo });
  db.log({ actorName: actor, actorRole: "admin", action: "Updated student", entity: `Student ${student.regNo}`, details: `Profile updated for ${student.name}.` });
  db.commit();
}

export async function removeStudent(actor: string, id: string): Promise<void> {
  const student = db.students.get(id);
  if (!student) throw new Error("Student not found.");
  if (student.groupId && db.groups.get(student.groupId)?.status === "active") {
    throw new Error(`${student.name} belongs to an active group. Remove them from the group first.`);
  }
  await mockLatency();
  db.students.delete(id);
  db.studentsByReg.delete(student.regNo);
  db.log({ actorName: actor, actorRole: "admin", action: "Removed student", entity: `Student ${student.regNo}`, details: `${student.name} removed from the directory.` });
  db.commit();
}

// ---------------------------------------------------------------- advisors

export async function addAdvisor(
  actor: string,
  input: { name: string; email: string; designation: string; department: string; specialization: string; maxGroups: number },
): Promise<Advisor> {
  if (!input.name.trim()) throw new Error("Name is required.");
  if (!EMAIL_PATTERN.test(input.email.trim())) throw new Error("Enter a valid email address.");
  if (input.maxGroups < 1 || input.maxGroups > 10) throw new Error("Max groups must be between 1 and 10.");
  await mockLatency();
  const advisor: Advisor = {
    id: db.nextId("adv"),
    name: input.name.trim(),
    email: input.email.trim(),
    designation: input.designation.trim() || "Lecturer",
    department: input.department.trim() || "Computer Science",
    specialization: input.specialization.trim(),
    maxGroups: input.maxGroups,
    status: "active",
  };
  db.advisors.set(advisor.id, advisor);
  db.log({ actorName: actor, actorRole: "admin", action: "Added advisor", entity: `Advisor ${advisor.name}`, details: `${advisor.designation}, ${advisor.specialization}. Capacity ${advisor.maxGroups} groups.` });
  db.commit();
  return advisor;
}

export async function updateAdvisor(
  actor: string,
  id: string,
  patch: Partial<Pick<Advisor, "name" | "email" | "designation" | "department" | "specialization" | "maxGroups" | "status">>,
): Promise<void> {
  const advisor = db.advisors.get(id);
  if (!advisor) throw new Error("Advisor not found.");
  if (patch.maxGroups !== undefined && patch.maxGroups < db.advisorLoad(id)) {
    throw new Error(`Capacity cannot drop below the current load of ${db.advisorLoad(id)} active groups.`);
  }
  await mockLatency();
  Object.assign(advisor, patch);
  db.log({ actorName: actor, actorRole: "admin", action: "Updated advisor", entity: `Advisor ${advisor.name}`, details: "Advisor profile updated." });
  db.commit();
}

export async function removeAdvisor(actor: string, id: string): Promise<void> {
  const advisor = db.advisors.get(id);
  if (!advisor) throw new Error("Advisor not found.");
  if (db.advisorLoad(id) > 0) throw new Error(`${advisor.name} still supervises active groups. Reassign them first.`);
  await mockLatency();
  db.advisors.delete(id);
  db.log({ actorName: actor, actorRole: "admin", action: "Removed advisor", entity: `Advisor ${advisor.name}`, details: "Advisor removed from the directory." });
  db.commit();
}

// ------------------------------------------------------------------ groups

function createGroupRecord(options: {
  name: string;
  sessionId: string;
  memberIds: string[];
  advisorId: string | null;
  origin: Group["origin"];
  actorId: string;
  actorName: string;
  reason?: string;
}): Group {
  const group: Group = {
    id: db.nextId("grp"),
    code: nextGroupCode(options.sessionId),
    name: options.name.trim(),
    sessionId: options.sessionId,
    memberIds: [...options.memberIds],
    advisorId: options.advisorId,
    origin: options.origin,
    status: "active",
    createdAt: new Date().toISOString(),
  };
  db.groups.set(group.id, group);
  for (const memberId of options.memberIds) {
    const student = db.students.get(memberId);
    if (student) student.groupId = group.id;
  }
  if (options.advisorId) {
    const record: AssignmentRecord = {
      id: db.nextId("asg"),
      groupId: group.id,
      advisorId: options.advisorId,
      assignedBy: options.actorId,
      assignedAt: new Date().toISOString(),
      reason: options.reason,
    };
    db.assignments.set(record.id, record);
  }
  return group;
}

function notifyGroup(group: Group, title: string, body: string, type: "info" | "success" | "warning" | "deadline"): void {
  for (const memberId of group.memberIds) {
    db.enqueueNotification({ userId: memberId, title, body, type });
  }
}

export async function createGroup(
  actorId: string,
  actorName: string,
  input: { name: string; memberIds: string[]; advisorId: string | null },
): Promise<Group> {
  const session = db.activeSession();
  if (!session) throw new Error("No active academic session.");
  if (!input.name.trim()) throw new Error("Group name is required.");
  if (input.memberIds.length < 2 || input.memberIds.length > 4) throw new Error("A group needs 2–4 members.");
  const members = input.memberIds.map((id) => {
    const student = db.students.get(id);
    if (!student) throw new Error("One of the selected students no longer exists.");
    const active = db.activeGroupOf(id);
    if (active) throw new Error(`${student.name} already belongs to active group ${active.code}.`);
    return student;
  });
  if (members.length !== new Set(members.map((m) => m.id)).size) throw new Error("Duplicate members selected.");
  if (input.advisorId) assertAdvisorCapacity(input.advisorId);
  await mockLatency();
  const group = createGroupRecord({ name: input.name, sessionId: session.id, memberIds: input.memberIds, advisorId: input.advisorId, origin: "admin", actorId, actorName });
  db.projects.set(db.nextId("proj"), {
    id: db.nextId("proj-tmp"),
    groupId: group.id,
    title: `${group.name} project`,
    domain: "To be decided",
    description: "Project details will be added after the proposal is submitted.",
    objectives: [],
    stage: "proposal",
    updatedAt: new Date().toISOString(),
  });
  db.log({ actorName, actorRole: "admin", action: "Created group", entity: `Group ${group.id}`, details: `Admin-created group ${group.code} (${group.name}) with ${members.length} members.` });
  notifyGroup(group, "You were added to a group", `You are now a member of ${group.code} (${group.name}).`, "success");
  if (input.advisorId) {
    db.enqueueNotification({ userId: input.advisorId, title: "New group assigned", body: `You now supervise ${group.code} (${group.name}).`, type: "info" });
  }
  db.commit();
  return group;
}

export async function deleteGroup(actor: string, groupId: string): Promise<void> {
  const group = db.groups.get(groupId);
  if (!group) throw new Error("Group not found.");
  if (group.status !== "active") throw new Error("Only active groups can be archived from this screen.");
  const hasEvaluation = db.listAsArray(db.evaluations).some((e) => e.groupId === groupId);
  if (hasEvaluation) throw new Error("This group has evaluation records and cannot be removed.");
  await mockLatency();
  group.status = "archived";
  for (const memberId of group.memberIds) {
    const student = db.students.get(memberId);
    if (student?.groupId === groupId) student.groupId = null;
  }
  db.log({ actorName: actor, actorRole: "admin", action: "Archived group", entity: `Group ${group.code}`, details: `${group.name} archived; members released.` });
  db.commit();
}

export async function reviewProposal(
  actorId: string,
  actorName: string,
  proposalId: string,
  decision: "approved" | "rejected",
  note: string,
  advisorId?: string,
): Promise<void> {
  const proposal = db.proposals.get(proposalId);
  if (!proposal) throw new Error("Proposal not found.");
  if (proposal.status !== "pending") throw new Error("This proposal has already been reviewed.");
  if (!note.trim()) throw new Error("A review note is required for the audit trail.");
  if (decision === "approved" && advisorId) assertAdvisorCapacity(advisorId);
  await mockLatency();

  if (decision === "rejected") {
    proposal.status = "rejected";
    proposal.reviewedAt = new Date().toISOString();
    proposal.reviewNote = note.trim();
    db.log({ actorName, actorRole: "admin", action: "Rejected proposal", entity: `GroupProposal ${proposal.id}`, details: `Rejected: ${note.trim()}` });
    db.enqueueNotification({ userId: proposal.proposedById, title: "Group proposal rejected", body: `“${proposal.title}” was not approved. Reason: ${note.trim()}`, type: "warning" });
    db.commit();
    return;
  }

  // Approval is a multi-step "transaction": group + memberships + project +
  // optional advisor assignment either all succeed or nothing changes.
  for (const memberId of proposal.memberIds) {
    const student = db.students.get(memberId);
    const active = student ? db.activeGroupOf(memberId) : undefined;
    if (active) throw new Error(`${student?.name ?? "A member"} has since joined ${active.code}. Proposal cannot be approved.`);
  }
  const group = createGroupRecord({
    name: proposal.title.split("—")[0].trim().split(" ").slice(0, 3).join(" ") || "New Group",
    sessionId: proposal.sessionId,
    memberIds: proposal.memberIds,
    advisorId: advisorId ?? null,
    origin: "proposal",
    actorId,
    actorName,
  });
  proposal.status = "approved";
  proposal.reviewedAt = new Date().toISOString();
  proposal.reviewNote = note.trim();
  const projectId = db.nextId("proj");
  db.projects.set(projectId, {
    id: projectId,
    groupId: group.id,
    title: proposal.title,
    domain: proposal.domain,
    description: proposal.summary,
    objectives: [...proposal.objectives],
    stage: "proposal",
    updatedAt: new Date().toISOString(),
  });
  db.log({ actorName, actorRole: "admin", action: "Approved proposal", entity: `GroupProposal ${proposal.id}`, details: `Approved; group ${group.code} activated as a student-proposed group.` });
  notifyGroup(group, "Group proposal approved", `“${proposal.title}” is now active group ${group.code}.`, "success");
  if (advisorId) {
    db.enqueueNotification({ userId: advisorId, title: "New group assigned", body: `You now supervise ${group.code} (${group.name}).`, type: "info" });
  }
  db.commit();
}

// -------------------------------------------------------------- assignment

export async function assignAdvisor(
  actorId: string,
  actorName: string,
  groupId: string,
  advisorId: string,
  reason: string,
): Promise<void> {
  const group = db.groups.get(groupId);
  if (!group) throw new Error("Group not found.");
  if (group.status !== "active") throw new Error("Only active groups can be reassigned.");
  if (!reason.trim()) throw new Error("A short reason is required — reassignment is recorded in the audit trail.");
  if (group.advisorId === advisorId) throw new Error("This advisor already supervises the group.");
  const advisor = assertAdvisorCapacity(advisorId);
  await mockLatency();

  const now = new Date().toISOString();
  const previous = db.listAsArray(db.assignments).find((a) => a.groupId === groupId && !a.endedAt);
  if (previous) {
    previous.endedAt = now;
    previous.reason = reason.trim();
  }
  const record: AssignmentRecord = { id: db.nextId("asg"), groupId, advisorId, assignedBy: actorId, assignedAt: now, reason: reason.trim() };
  db.assignments.set(record.id, record);
  group.advisorId = advisorId;
  db.log({
    actorName,
    actorRole: "admin",
    action: previous ? "Reassigned advisor" : "Assigned advisor",
    entity: `Group ${group.code}`,
    details: previous
      ? `${group.name} reassigned from ${db.displayName(previous.advisorId)} to ${advisor.name}. Previous assignment preserved in history.`
      : `${advisor.name} assigned to ${group.name}.`,
  });
  db.enqueueNotification({ userId: advisorId, title: "New group assigned", body: `You now supervise ${group.code} (${group.name}).`, type: "info" });
  notifyGroup(group, "Advisor updated", `${advisor.name} is now the advisor for ${group.code}.`, "info");
  db.commit();
}

// ------------------------------------------------------- sessions/deadlines

export async function addDeadline(actor: string, input: Omit<OfficialDeadline, "id">): Promise<void> {
  if (!input.title.trim()) throw new Error("Title is required.");
  if (Number.isNaN(new Date(input.dueDate).getTime())) throw new Error("Enter a valid due date.");
  await mockLatency();
  const deadline: OfficialDeadline = { ...input, id: db.nextId("dl") };
  db.deadlines.set(deadline.id, deadline);
  db.log({ actorName: actor, actorRole: "admin", action: "Added deadline", entity: `Deadline ${deadline.id}`, details: `“${deadline.title}” due ${deadline.dueDate.slice(0, 10)}.` });
  db.commit();
}

export async function removeDeadline(actor: string, id: string): Promise<void> {
  const deadline = db.deadlines.get(id);
  if (!deadline) throw new Error("Deadline not found.");
  await mockLatency();
  db.deadlines.delete(id);
  db.log({ actorName: actor, actorRole: "admin", action: "Removed deadline", entity: `Deadline ${id}`, details: `“${deadline.title}” removed.` });
  db.commit();
}

export async function addSession(actor: string, input: { name: string; startDate: string; endDate: string }): Promise<void> {
  if (!input.name.trim()) throw new Error("Session name is required.");
  if (new Date(input.startDate) >= new Date(input.endDate)) throw new Error("End date must be after the start date.");
  await mockLatency();
  const id = db.nextId("ses");
  db.sessions.set(id, { id, name: input.name.trim(), startDate: input.startDate, endDate: input.endDate, status: "upcoming" });
  db.log({ actorName: actor, actorRole: "admin", action: "Added session", entity: `Session ${id}`, details: `“${input.name.trim()}” created as upcoming.` });
  db.commit();
}

// ------------------------------------------------- guidelines/announcements

export async function publishGuideline(actor: string, input: { title: string; category: string; content: string }): Promise<void> {
  if (!input.title.trim() || !input.content.trim()) throw new Error("Title and content are required.");
  await mockLatency();
  const id = db.nextId("g");
  db.guidelines.set(id, { id, title: input.title.trim(), category: input.category.trim() || "General", content: input.content.trim(), updatedAt: new Date().toISOString() });
  db.log({ actorName: actor, actorRole: "admin", action: "Published guideline", entity: `Guideline ${id}`, details: `“${input.title.trim()}” published.` });
  db.commit();
}

export async function updateGuideline(actor: string, id: string, content: string): Promise<void> {
  const guideline = db.guidelines.get(id);
  if (!guideline) throw new Error("Guideline not found.");
  if (!content.trim()) throw new Error("Content cannot be empty.");
  await mockLatency();
  guideline.content = content.trim();
  guideline.updatedAt = new Date().toISOString();
  db.log({ actorName: actor, actorRole: "admin", action: "Updated guideline", entity: `Guideline ${id}`, details: `“${guideline.title}” revised.` });
  db.commit();
}

export async function postAnnouncement(
  actor: string,
  input: { audience: "all" | "students" | "advisors"; title: string; body: string },
): Promise<number> {
  if (!input.title.trim() || !input.body.trim()) throw new Error("Title and message are required.");
  await mockLatency();
  const recipients: string[] = [];
  if (input.audience !== "advisors") for (const s of db.students.values()) recipients.push(s.id);
  if (input.audience !== "students") for (const a of db.advisors.values()) recipients.push(a.id);
  for (const userId of recipients) {
    db.enqueueNotification({ userId, title: input.title.trim(), body: input.body.trim(), type: "info" });
  }
  db.log({ actorName: actor, actorRole: "admin", action: "Posted announcement", entity: "Announcement", details: `“${input.title.trim()}” sent to ${recipients.length} users (${input.audience}).` });
  db.commit();
  return recipients.length;
}

// ------------------------------------------------------------------ results

/**
 * Publish official marks. Finalized marks are never silently edited: the only
 * transition is submitted → published, and it is always audited (§4.10).
 */
export async function publishEvaluation(actor: string, evaluationId: string): Promise<void> {
  const evaluation = db.evaluations.get(evaluationId);
  if (!evaluation) throw new Error("Evaluation not found.");
  if (evaluation.status === "published") throw new Error("These marks are already published.");
  if (evaluation.status !== "submitted") throw new Error("Only submitted evaluations can be published.");
  await mockLatency();
  evaluation.status = "published";
  evaluation.publishedAt = new Date().toISOString();
  const project = db.projectForGroup(evaluation.groupId);
  if (project) {
    project.stage = "completed";
    project.updatedAt = new Date().toISOString();
  }
  const group = db.groups.get(evaluation.groupId);
  db.log({
    actorName: actor,
    actorRole: "admin",
    action: "Published results",
    entity: `Evaluation ${evaluation.id}`,
    details: `Official marks published for ${group?.name ?? evaluation.groupId}: ${evaluation.total}/${evaluation.maxTotal}. Marks are now visible to students.`,
  });
  if (group) notifyGroup(group, "Official results published", `Your project marks for ${group.code} have been published. View the criterion breakdown in your portal.`, "success");
  db.commit();
}

export function dashboardStats(): {
  activeStudents: number;
  advisors: number;
  activeGroups: number;
  pendingProposals: number;
  pendingReviews: number;
  awaitingPublication: number;
} {
  let activeGroups = 0;
  for (const g of db.groups.values()) if (g.status === "active") activeGroups += 1;
  let pendingProposals = 0;
  for (const p of db.proposals.values()) if (p.status === "pending") pendingProposals += 1;
  let pendingReviews = 0;
  for (const s of db.submissions.values()) if (s.status === "pending-review") pendingReviews += 1;
  let awaitingPublication = 0;
  for (const e of db.evaluations.values()) if (e.status === "submitted") awaitingPublication += 1;
  return {
    activeStudents: db.students.size,
    advisors: db.advisors.size,
    activeGroups,
    pendingProposals,
    pendingReviews,
    awaitingPublication,
  };
}

export function recentAudit(limit = 10): AuditLog[] {
  return db
    .listAsArray(db.audit)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}

export type { DeliverableType, OfficialDeadline, Role };
void MAX_FILE_NOTE;
