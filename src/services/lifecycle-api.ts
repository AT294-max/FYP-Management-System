import { apiDownload, apiRequest } from "@/services/api";
import type { PagedResponse } from "@/services/admin-api";

export interface LifecycleMember {
  studentId: string;
  registrationNumber: string;
  fullName: string;
  email: string;
  status: string;
}

export interface GroupWorkflow {
  id: string;
  academicSessionId: string;
  academicSessionName: string;
  formationMethod: string;
  status: string;
  createdAt: string;
  approvedAt: string | null;
  projectTitle: string | null;
  projectDescription: string | null;
  projectObjectives: string | null;
  members: LifecycleMember[];
  advisorId?: string | null;
  advisorName?: string | null;
}

export interface ProjectRecord {
  id: string;
  groupId: string;
  title: string;
  description: string | null;
  objectives: string | null;
  methodology: string | null;
  status: string;
  createdAt: string;
  updatedAt: string | null;
}

export interface MilestoneRecord {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  dueDate: string;
  status: string;
  completedAt: string | null;
}

export interface ReviewRecord {
  id: string;
  advisorId: string;
  decision: string;
  comments: string | null;
  reviewedAt: string;
}

export interface SubmissionRecord {
  id: string;
  projectId: string;
  milestoneId: string | null;
  submittedByUserId: string;
  type: string;
  version: number;
  fileName: string | null;
  contentType: string | null;
  fileSizeBytes: number | null;
  status: string;
  submittedAt: string;
  reviews: ReviewRecord[];
}

export interface EvaluationRecord {
  id: string;
  projectId: string;
  submissionId: string;
  advisorId: string;
  status: string;
  feedback: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  scores: Array<{
    id: string;
    rubricCriterionId: string;
    criterionName: string;
    maximumMarks: number;
    awardedMarks: number;
    comments: string | null;
  }>;
}

export interface RubricCriterionRecord {
  id: string;
  name: string;
  description: string | null;
  maximumMarks: number;
  weight: number;
  academicSessionId: string | null;
}

function params(values: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  const value = query.toString();
  return value ? `?${value}` : "";
}

export const getAdminGroups = (page = 1, pageSize = 20, status?: string, formationMethod?: string, search?: string) =>
  apiRequest<PagedResponse<GroupWorkflow>>(`/api/admin/groups${params({ page, pageSize, status, formationMethod, search })}`);
export const getAdminProposals = (page = 1, pageSize = 20) =>
  apiRequest<PagedResponse<GroupWorkflow>>(`/api/admin/groups/proposals${params({ page, pageSize })}`);
export const createAdminGroup = (body: { academicSessionId: string; studentIds: string[]; advisorId?: string; projectTitle?: string; projectDescription?: string; projectObjectives?: string }) =>
  apiRequest<GroupWorkflow>("/api/admin/groups", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export const archiveAdminGroup = (groupId: string) =>
  apiRequest<void>(`/api/admin/groups/${groupId}/archive`, { method: "PATCH" });
export const assignAdvisor = (groupId: string, advisorId: string) =>
  apiRequest<void>(`/api/admin/groups/${groupId}/advisor`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(advisorId) });
export const reviewGroupProposal = (groupId: string, decision: "approved" | "rejected") =>
  apiRequest<GroupWorkflow>(`/api/admin/groups/proposals/${groupId}/review`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision }) });

export const getMyGroups = () => apiRequest<GroupWorkflow[]>("/api/student/groups/me");
export const submitGroupProposal = (body: { projectTitle: string; description?: string; objectives?: string; memberRegistrationNumbers: string[] }) =>
  apiRequest<GroupWorkflow>("/api/student/groups/proposals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export const addProposalMember = (groupId: string, registrationNumber: string) =>
  apiRequest<GroupWorkflow>(`/api/student/groups/${groupId}/members`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ registrationNumber }) });
export const removeProposalMember = (groupId: string, studentId: string) =>
  apiRequest<void>(`/api/student/groups/${groupId}/members/${studentId}`, { method: "DELETE" });
export const getMyProjects = () => apiRequest<ProjectRecord[]>("/api/student/projects");
export const getProjectMilestones = (projectId: string) => apiRequest<MilestoneRecord[]>(`/api/student/projects/${projectId}/milestones`);
export const getProjectSubmissionHistory = (projectId: string) => apiRequest<SubmissionRecord[]>(`/api/student/projects/${projectId}/submissions`);
export const getStudentProjectEvaluations = (projectId: string) => apiRequest<EvaluationRecord[]>(`/api/student/projects/${projectId}/evaluations`);
export const updateStudentProject = (
  projectId: string,
  body: { title: string; description?: string; objectives?: string; methodology?: string },
) =>
  apiRequest<ProjectRecord>(`/api/student/projects/${projectId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
export const uploadStudentSubmission = (
  projectId: string,
  input: { type: string; milestoneId?: string; file: File },
) => {
  const formData = new FormData();
  formData.append("type", input.type);
  if (input.milestoneId) formData.append("milestoneId", input.milestoneId);
  formData.append("file", input.file);
  return apiRequest<SubmissionRecord>(`/api/student/projects/${projectId}/submissions`, {
    method: "POST",
    body: formData,
  });
};
export const downloadStudentSubmission = (submissionId: string, fileName: string) =>
  apiDownload(`/api/student/submissions/${submissionId}/download`, fileName);

export interface AdvisorGroup extends Omit<GroupWorkflow, "id" | "projectTitle" | "projectDescription" | "projectObjectives" | "approvedAt"> {
  groupId: string;
  projectId: string | null;
  projectTitle: string | null;
  projectStatus: string | null;
}
export const getAdvisorGroups = () => apiRequest<AdvisorGroup[]>("/api/advisor/groups");
export const getAdvisorGroupSubmissions = (groupId: string) => apiRequest<SubmissionRecord[]>(`/api/advisor/groups/${groupId}/submissions`);
export const getAdvisorGroupMilestones = (groupId: string) => apiRequest<MilestoneRecord[]>(`/api/advisor/groups/${groupId}/milestones`);
export const createAdvisorMilestone = (groupId: string, body: { title: string; description?: string; dueDate: string }) =>
  apiRequest<MilestoneRecord>(`/api/advisor/groups/${groupId}/milestones`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export const updateAdvisorMilestone = (milestoneId: string, body: { title: string; description?: string; dueDate: string; status: string }) =>
  apiRequest<MilestoneRecord>(`/api/advisor/milestones/${milestoneId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export const reviewSubmission = (submissionId: string, decision: string, comments: string) =>
  apiRequest<ReviewRecord>(`/api/advisor/submissions/${submissionId}/reviews`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision, comments }) });
export const getAdvisorRubric = () => apiRequest<RubricCriterionRecord[]>("/api/advisor/rubric");
export const getAdvisorEvaluations = () => apiRequest<EvaluationRecord[]>("/api/advisor/evaluations");
export const submitAdvisorEvaluation = (
  projectId: string,
  body: {
    submissionId: string;
    feedback?: string;
    scores: Array<{ rubricCriterionId: string; awardedMarks: number; comments?: string }>;
    isDraft?: boolean;
  },
) =>
  apiRequest<EvaluationRecord>(`/api/advisor/projects/${projectId}/evaluations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export interface BackendNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
}
export interface NotificationsResponse {
  unreadCount: number;
  items: BackendNotification[];
}
export const getMyNotifications = (limit = 25) =>
  apiRequest<NotificationsResponse>(`/api/notifications?limit=${limit}`);
export const markNotificationRead = (notificationId: string) =>
  apiRequest<void>(`/api/notifications/${notificationId}/read`, { method: "PATCH" });
export const markAllNotificationsRead = () =>
  apiRequest<void>("/api/notifications/read-all", { method: "PATCH" });

export interface GroupInvitationRecord {
  id: string;
  groupId: string;
  projectTitle: string | null;
  academicSessionName: string;
  invitedByName: string;
  invitedStudentName: string;
  invitedStudentRegistrationNumber: string;
  status: string;
  createdAt: string;
  respondedAt: string | null;
}
export interface InvitationsOverview {
  received: GroupInvitationRecord[];
  sent: GroupInvitationRecord[];
}
export const getStudentInvitations = () => apiRequest<InvitationsOverview>("/api/student/invitations");
export const sendGroupInvitation = (groupId: string, registrationNumber: string) =>
  apiRequest<GroupInvitationRecord>(`/api/student/groups/${groupId}/invitations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ registrationNumber }),
  });
export const acceptGroupInvitation = (invitationId: string) =>
  apiRequest<void>(`/api/student/invitations/${invitationId}/accept`, { method: "POST" });
export const declineGroupInvitation = (invitationId: string) =>
  apiRequest<void>(`/api/student/invitations/${invitationId}/decline`, { method: "POST" });

export interface DeadlineChangeRequestRecord {
  id: string;
  milestoneId: string;
  milestoneTitle: string;
  projectId: string;
  projectTitle: string;
  requestedByAdvisorName: string;
  currentDueDate: string;
  requestedDueDate: string;
  reason: string;
  status: string;
  reviewNotes: string | null;
  createdAt: string;
  reviewedAt: string | null;
}
export const getAdvisorDeadlineRequests = () =>
  apiRequest<DeadlineChangeRequestRecord[]>("/api/advisor/deadline-requests");
export const createDeadlineChangeRequest = (milestoneId: string, body: { requestedDueDate: string; reason: string }) =>
  apiRequest<DeadlineChangeRequestRecord>(`/api/advisor/milestones/${milestoneId}/deadline-requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
export const getAdminDeadlineRequests = (status?: string) =>
  apiRequest<DeadlineChangeRequestRecord[]>(`/api/admin/deadline-requests${params({ status })}`);
export const reviewDeadlineChangeRequest = (requestId: string, body: { decision: "Approved" | "Rejected"; reviewNotes?: string }) =>
  apiRequest<DeadlineChangeRequestRecord>(`/api/admin/deadline-requests/${requestId}/review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export interface CorrectionScoreSnapshot {
  rubricCriterionId: string;
  criterionName: string;
  maximumMarks: number;
  awardedMarks: number;
  comments: string | null;
}
export interface EvaluationCorrectionRecord {
  id: string;
  evaluationId: string;
  projectTitle: string;
  requestedByName: string;
  approvedByName: string | null;
  reason: string;
  status: string;
  oldTotal: number;
  newTotal: number;
  oldScores: CorrectionScoreSnapshot[];
  newScores: CorrectionScoreSnapshot[];
  reviewNotes: string | null;
  createdAt: string;
  reviewedAt: string | null;
}
export const requestEvaluationCorrection = (
  evaluationId: string,
  body: { reason: string; scores: Array<{ rubricCriterionId: string; awardedMarks: number; comments?: string }> },
) =>
  apiRequest<EvaluationCorrectionRecord>(`/api/evaluations/${evaluationId}/correction-requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
export const getAdminCorrectionRequests = (status?: string) =>
  apiRequest<EvaluationCorrectionRecord[]>(`/api/admin/correction-requests${params({ status })}`);
export const getAdvisorCorrectionRequests = () =>
  apiRequest<EvaluationCorrectionRecord[]>("/api/advisor/correction-requests");
export const reviewEvaluationCorrection = (correctionId: string, body: { decision: "Approved" | "Rejected"; reviewNotes?: string }) =>
  apiRequest<EvaluationCorrectionRecord>(`/api/admin/correction-requests/${correctionId}/review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export interface GuidelineRecord {
  id: string;
  title: string;
  category: string;
  contentText: string;
  version: number;
  isActive: boolean;
  uploadedAt: string;
}
export const getActiveGuidelines = () => apiRequest<GuidelineRecord[]>("/api/guidelines");
export const getAdminGuidelines = () => apiRequest<GuidelineRecord[]>("/api/admin/guidelines");
export const createAdminGuideline = (body: { title: string; category?: string; contentText: string }) =>
  apiRequest<GuidelineRecord>("/api/admin/guidelines", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
export const updateAdminGuideline = (id: string, body: { title: string; category?: string; contentText: string; isActive: boolean }) =>
  apiRequest<GuidelineRecord>(`/api/admin/guidelines/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export interface AssistantChatResponse {
  answer: string;
  usedAiProvider: boolean;
  fallbackUsed: boolean;
  sources: Array<{ id: string; title: string; category: string; version: number }>;
}
export const askGuidelineAssistant = (question: string) =>
  apiRequest<AssistantChatResponse>("/api/assistant/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });

export const getAdvisorOverdueMilestones = (limit = 20) =>
  apiRequest<Array<{ milestoneId: string; projectId: string; projectTitle: string; milestoneTitle: string; dueDate: string; status: string; daysOverdue: number }>>(`/api/advisor/overdue?limit=${limit}`);

export const getAdminProjects = (page = 1, pageSize = 20, search?: string, status?: string) =>
  apiRequest<PagedResponse<ProjectRecord>>(`/api/admin/projects${params({ page, pageSize, search, status })}`);
export const getAdminProjectMilestones = (projectId: string) => apiRequest<MilestoneRecord[]>(`/api/admin/projects/${projectId}/milestones`);
export const getAdminMilestones = (page = 1, pageSize = 50, projectId?: string) => apiRequest<PagedResponse<MilestoneRecord>>(`/api/admin/milestones${params({ page, pageSize, projectId })}`);
export const createMilestone = (body: { projectId: string; title: string; description?: string; dueDate: string }) =>
  apiRequest<MilestoneRecord>("/api/admin/milestones", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export const updateMilestone = (milestoneId: string, body: { title: string; description?: string; dueDate: string; status: string }) =>
  apiRequest<MilestoneRecord>(`/api/admin/milestones/${milestoneId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export const deleteMilestone = (milestoneId: string) => apiRequest<void>(`/api/admin/milestones/${milestoneId}`, { method: "DELETE" });
export const getAdminProjectSubmissions = (projectId: string, page = 1, pageSize = 20) => apiRequest<PagedResponse<SubmissionRecord>>(`/api/admin/projects/${projectId}/submissions${params({ page, pageSize })}`);
export const getProjectEvaluations = (projectId: string) => apiRequest<EvaluationRecord[]>(`/api/admin/projects/${projectId}/evaluations`);
export const publishEvaluation = (evaluationId: string) =>
  apiRequest<EvaluationRecord>(`/api/admin/evaluations/${evaluationId}/publish`, { method: "POST" });
export const getAdminRubric = () => apiRequest<RubricCriterionRecord[]>("/api/admin/rubric");
export const createAdminRubricCriterion = (body: { name: string; description?: string; maximumMarks: number; weight?: number }) =>
  apiRequest<RubricCriterionRecord>("/api/admin/rubric", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
export const downloadAdminSubmission = (submissionId: string, fileName: string) =>
  apiDownload(`/api/admin/submissions/${submissionId}/download`, fileName);
export const downloadAdvisorSubmission = (submissionId: string, fileName: string) =>
  apiDownload(`/api/advisor/submissions/${submissionId}/download`, fileName);
