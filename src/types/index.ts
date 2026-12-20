/**
 * Domain model for the FYP Management System (frontend prototype).
 *
 * These types mirror the entities documented in docs/DATABASE.md and will map
 * 1:1 onto EF Core entities in the future ASP.NET Core backend. Group,
 * project, submission, and evaluation statuses are intentionally separate
 * concepts (agent.md §6).
 */

export type Role = "admin" | "advisor" | "student";

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  title?: string;
}

export interface Student {
  id: string;
  regNo: string; // unique registration number, e.g. FA22-BCS-014
  name: string;
  email: string;
  program: string;
  semester: number;
  sessionId: string;
  groupId: string | null; // a student may belong to at most one ACTIVE group per session
  status: "active" | "inactive";
}

export interface Advisor {
  id: string;
  name: string;
  email: string;
  designation: string;
  department: string;
  specialization: string;
  maxGroups: number;
  status: "active" | "on-leave";
}

export type SessionStatus = "active" | "upcoming" | "archived";

export interface AcademicSession {
  id: string;
  name: string; // e.g. "Spring 2026"
  startDate: string; // ISO date
  endDate: string;
  status: SessionStatus;
}

export type DeliverableType = "proposal" | "progress" | "final";

export interface OfficialDeadline {
  id: string;
  sessionId: string;
  type: DeliverableType | "viva" | "publication";
  title: string;
  dueDate: string; // ISO
  description: string;
}

export type GroupStatus = "active" | "archived";
export type GroupOrigin = "admin" | "proposal";

export interface Group {
  id: string;
  code: string; // e.g. FYP-26-03
  name: string;
  sessionId: string;
  memberIds: string[];
  advisorId: string | null;
  origin: GroupOrigin;
  status: GroupStatus;
  createdAt: string;
}

export type ProposalStatus = "pending" | "approved" | "rejected";

export interface GroupProposal {
  id: string;
  title: string;
  domain: string;
  summary: string;
  objectives: string[];
  sessionId: string;
  proposedById: string;
  memberIds: string[];
  status: ProposalStatus;
  submittedAt: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface AssignmentRecord {
  id: string;
  groupId: string;
  advisorId: string;
  assignedBy: string; // admin user id
  assignedAt: string;
  endedAt?: string; // preserved history when reassigned — never deleted
  reason?: string;
}

export type ProjectStage = "proposal" | "mid" | "final" | "completed";

export interface Project {
  id: string;
  groupId: string;
  title: string;
  domain: string;
  description: string;
  objectives: string[];
  stage: ProjectStage;
  updatedAt: string;
}

export type SubmissionStatus = "pending-review" | "approved" | "revision-requested" | "rejected";
export type ReviewAction = "approved" | "revision-requested" | "rejected";

export interface SubmissionFeedback {
  id: string;
  advisorId: string;
  action: ReviewAction;
  comment: string;
  createdAt: string;
}

export interface Submission {
  id: string;
  groupId: string;
  type: DeliverableType;
  version: number;
  fileName: string;
  fileType: "pdf" | "docx";
  fileSizeKB: number;
  note: string;
  submittedById: string;
  submittedAt: string;
  status: SubmissionStatus;
  feedback: SubmissionFeedback[];
}

export type MilestoneStatus = "upcoming" | "completed" | "overdue";

export interface Milestone {
  id: string;
  groupId: string;
  title: string;
  description: string;
  dueDate: string; // ISO
  createdByRole: "advisor" | "admin";
  status: MilestoneStatus;
  completedAt?: string;
}

/** Criterion-based rubric. Totals are always computed from criterion scores. */
export interface EvaluationCriterion {
  id: string;
  name: string;
  maxMarks: number;
}

export type EvaluationStatus = "draft" | "submitted" | "published";

export interface Evaluation {
  id: string;
  groupId: string;
  advisorId: string;
  scores: Record<string, number>; // criterionId -> awarded marks
  total: number; // server-computed sum of criterion scores — never client supplied
  maxTotal: number;
  remarks: string;
  status: EvaluationStatus;
  submittedAt: string;
  publishedAt?: string;
}

export type NotificationType = "info" | "success" | "warning" | "deadline";

export interface NotificationItem {
  id: string;
  userId: string; // recipient
  title: string;
  body: string;
  type: NotificationType;
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorName: string;
  actorRole: Role;
  action: string;
  entity: string;
  details: string;
  at: string;
}

export interface Guideline {
  id: string;
  title: string;
  category: string;
  content: string;
  updatedAt: string;
}

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
}
