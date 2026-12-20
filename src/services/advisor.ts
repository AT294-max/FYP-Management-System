import type { Evaluation, Group, Milestone, ReviewAction, Submission } from "@/types";
import { evaluationRubric } from "@/data/academics";
import { mockLatency, mockStore as db } from "./store";

/**
 * Advisor service — scoped strictly to the advisor's currently assigned
 * groups (least privilege, agent.md §4.4). Maps to /api/advisor/* endpoints.
 */

function assignedGroups(advisorId: string): Group[] {
  return db
    .listAsArray(db.groups)
    .filter((g) => g.advisorId === advisorId && g.status === "active")
    .sort((a, b) => a.code.localeCompare(b.code));
}

function assertAssigned(advisorId: string, groupId: string): Group {
  const group = db.groups.get(groupId);
  if (!group) throw new Error("Group not found.");
  if (group.advisorId !== advisorId) {
    // Server-side authorization boundary — hiding UI is never the control.
    throw new Error("This group is not assigned to you.");
  }
  return group;
}

export const listAssignedGroups = assignedGroups;

export function assignedGroupIds(advisorId: string): Set<string> {
  return new Set(assignedGroups(advisorId).map((g) => g.id));
}

export function listSubmissionsForAdvisor(advisorId: string): Submission[] {
  const ids = assignedGroupIds(advisorId);
  return db
    .listAsArray(db.submissions)
    .filter((s) => ids.has(s.groupId))
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function listMilestonesForAdvisor(advisorId: string): Milestone[] {
  const ids = assignedGroupIds(advisorId);
  return db
    .listAsArray(db.milestones)
    .filter((m) => ids.has(m.groupId))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function evaluationsByAdvisor(advisorId: string): Evaluation[] {
  return db
    .listAsArray(db.evaluations)
    .filter((e) => e.advisorId === advisorId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function evaluationForGroup(groupId: string): Evaluation | undefined {
  return db.listAsArray(db.evaluations).find((e) => e.groupId === groupId);
}

// ------------------------------------------------------------------ reviews

export async function reviewSubmission(
  advisorId: string,
  advisorName: string,
  submissionId: string,
  action: ReviewAction,
  comment: string,
): Promise<void> {
  const submission = db.submissions.get(submissionId);
  if (!submission) throw new Error("Submission not found.");
  const group = assertAssigned(advisorId, submission.groupId);
  if (!comment.trim()) throw new Error("Written comments are required for every review decision.");
  await mockLatency();
  submission.status = action;
  submission.feedback.push({
    id: db.nextId("fb"),
    advisorId,
    action,
    comment: comment.trim(),
    createdAt: new Date().toISOString(),
  });
  const actionLabel = action === "approved" ? "Approved" : action === "revision-requested" ? "Revision requested" : "Rejected";
  db.log({
    actorName: advisorName,
    actorRole: "advisor",
    action: actionLabel === "Approved" ? "Approved submission" : actionLabel === "Revision requested" ? "Requested revision" : "Rejected submission",
    entity: `Submission ${submission.id}`,
    details: `${group.code} ${submission.type} v${submission.version}: ${comment.trim().slice(0, 140)}`,
  });
  for (const memberId of group.memberIds) {
    db.enqueueNotification({
      userId: memberId,
      title: `${submission.type === "proposal" ? "Proposal" : submission.type === "progress" ? "Progress report" : "Final report"} v${submission.version} ${actionLabel.toLowerCase()}`,
      body: `${advisorName}: “${comment.trim().slice(0, 160)}”`,
      type: action === "approved" ? "success" : action === "revision-requested" ? "warning" : "info",
    });
  }
  db.commit();
}

// --------------------------------------------------------------- milestones

export async function addMilestone(
  advisorId: string,
  advisorName: string,
  input: { groupId: string; title: string; description: string; dueDate: string },
): Promise<void> {
  const group = assertAssigned(advisorId, input.groupId);
  if (!input.title.trim()) throw new Error("Title is required.");
  const due = new Date(input.dueDate);
  if (Number.isNaN(due.getTime())) throw new Error("Enter a valid due date.");
  // Internal milestones must stay inside the official session schedule.
  const official = db
    .listAsArray(db.deadlines)
    .filter((d) => d.sessionId === group.sessionId)
    .map((d) => new Date(d.dueDate).getTime());
  const latestOfficial = official.length ? Math.max(...official) : Number.POSITIVE_INFINITY;
  if (due.getTime() > latestOfficial) {
    throw new Error("Internal milestones cannot extend beyond the last official session deadline. Ask the coordinator for an official change.");
  }
  await mockLatency();
  const id = db.nextId("ms");
  db.milestones.set(id, {
    id,
    groupId: input.groupId,
    title: input.title.trim(),
    description: input.description.trim(),
    dueDate: due.toISOString(),
    createdByRole: "advisor",
    status: due.getTime() < Date.now() ? "overdue" : "upcoming",
  });
  db.log({ actorName: advisorName, actorRole: "advisor", action: "Set milestone", entity: `Milestone ${id}`, details: `“${input.title.trim()}” for ${group.code}, due ${input.dueDate.slice(0, 10)}.` });
  for (const memberId of group.memberIds) {
    db.enqueueNotification({ userId: memberId, title: "New internal milestone", body: `“${input.title.trim()}” due ${input.dueDate.slice(0, 10)}.`, type: "deadline" });
  }
  db.commit();
}

export async function setMilestoneCompleted(advisorId: string, advisorName: string, milestoneId: string, completed: boolean): Promise<void> {
  const milestone = db.milestones.get(milestoneId);
  if (!milestone) throw new Error("Milestone not found.");
  const group = assertAssigned(advisorId, milestone.groupId);
  await mockLatency(200);
  milestone.status = completed ? "completed" : new Date(milestone.dueDate).getTime() < Date.now() ? "overdue" : "upcoming";
  milestone.completedAt = completed ? new Date().toISOString() : undefined;
  db.log({ actorName: advisorName, actorRole: "advisor", action: completed ? "Completed milestone" : "Reopened milestone", entity: `Milestone ${milestoneId}`, details: `“${milestone.title}” (${group.code}).` });
  if (completed) {
    for (const memberId of group.memberIds) {
      db.enqueueNotification({ userId: memberId, title: "Milestone completed", body: `“${milestone.title}” was marked complete by your advisor.`, type: "info" });
    }
  }
  db.commit();
}

// --------------------------------------------------------------- evaluation

/**
 * Save a criterion-based evaluation. The total is ALWAYS computed from
 * criterion scores here — a client-supplied total is never trusted (§6).
 * Published marks are locked; corrections before publication are audited.
 */
export async function saveEvaluation(
  advisorId: string,
  advisorName: string,
  input: { groupId: string; scores: Record<string, number>; remarks: string },
): Promise<Evaluation> {
  const group = assertAssigned(advisorId, input.groupId);
  let total = 0;
  let maxTotal = 0;
  for (const criterion of evaluationRubric) {
    const raw = input.scores[criterion.id];
    if (raw === undefined || Number.isNaN(raw)) throw new Error(`Score missing for “${criterion.name}”.`);
    if (!Number.isInteger(raw) || raw < 0 || raw > criterion.maxMarks) {
      throw new Error(`Score for “${criterion.name}” must be a whole number between 0 and ${criterion.maxMarks}.`);
    }
    total += raw;
    maxTotal += criterion.maxMarks;
  }
  if (!input.remarks.trim()) throw new Error("Overall remarks are required.");
  await mockLatency();

  const existing = evaluationForGroup(group.id);
  if (existing) {
    if (existing.status === "published") {
      throw new Error("Published marks are locked. Contact the coordinator for an audited correction.");
    }
    const previousTotal = existing.total;
    existing.scores = { ...input.scores };
    existing.total = total;
    existing.remarks = input.remarks.trim();
    existing.submittedAt = new Date().toISOString();
    db.log({
      actorName: advisorName,
      actorRole: "advisor",
      action: "Updated evaluation",
      entity: `Evaluation ${existing.id}`,
      details: `${group.code} marks revised ${previousTotal} → ${total} before publication. Correction audited.`,
    });
    db.commit();
    return existing;
  }

  const id = db.nextId("eval");
  const evaluation: Evaluation = {
    id,
    groupId: group.id,
    advisorId,
    scores: { ...input.scores },
    total,
    maxTotal,
    remarks: input.remarks.trim(),
    status: "submitted",
    submittedAt: new Date().toISOString(),
  };
  db.evaluations.set(id, evaluation);
  db.log({ actorName: advisorName, actorRole: "advisor", action: "Submitted evaluation", entity: `Evaluation ${id}`, details: `Criterion-based evaluation submitted for ${group.name} (${total}/${maxTotal}). Hidden from students until publication.` });
  db.enqueueNotification({ userId: "usr-admin", title: "Evaluation submitted", body: `${advisorName} submitted evaluation marks for ${group.name}.`, type: "info" });
  db.commit();
  return evaluation;
}
