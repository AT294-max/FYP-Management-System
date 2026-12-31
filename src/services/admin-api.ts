import { apiRequest } from "@/services/api";

export interface PagedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface StudentRecord {
  id: string;
  registrationNumber: string;
  department: string;
  fullName: string;
  email: string;
  isActive: boolean;
}

export interface AdvisorRecord {
  id: string;
  fullName: string;
  email: string;
  department: string;
  designation: string;
  isActive: boolean;
}

export interface CreateStudentInput {
  fullName: string;
  email: string;
  password: string;
  registrationNumber: string;
  department: string;
}

export interface CreateAdvisorInput {
  fullName: string;
  email: string;
  password: string;
  department: string;
  designation: string;
}

export interface AdminDashboardSummary {
  activeStudents: number;
  advisors: number;
  activeGroups: number;
  pendingProposals: number;
  pendingReviews: number;
  awaitingPublication: number;
  submissionCountsByStatus: Record<string, number>;
}

export interface AcademicSessionRecord {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
  createdAt: string;
  minGroupSize?: number;
  maxGroupSize?: number;
  evaluationStartDate?: string | null;
  evaluationEndDate?: string | null;
}

export interface OverdueMilestoneRecord {
  milestoneId: string;
  projectId: string;
  projectTitle: string;
  milestoneTitle: string;
  dueDate: string;
  status: string;
  daysOverdue: number;
}

export interface RecentActivityRecord {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string | null;
  createdAt: string;
  actor: {
    id: string;
    fullName: string;
    role: string;
  } | null;
}

export interface MilestoneDeadlineRecord {
  id: string;
  title: string;
  description: string | null;
  dueDate: string;
  status: string;
  projectId: string;
  projectTitle: string;
  groupId: string;
  academicSessionId: string;
  academicSessionName: string;
}

export interface DirectoryQuery {
  page: number;
  pageSize: number;
  search?: string;
  department?: string;
  isActive?: boolean;
  sortDir?: "asc" | "desc";
}

function queryString(values: Record<string, string | number | boolean | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const result = params.toString();
  return result ? `?${result}` : "";
}

export function getStudents(query: DirectoryQuery): Promise<PagedResponse<StudentRecord>> {
  return apiRequest(`/api/students${queryString({
    page: query.page,
    pageSize: query.pageSize,
    search: query.search,
    department: query.department,
    isActive: query.isActive,
    sortDir: query.sortDir,
  })}`);
}

export function createStudent(input: CreateStudentInput): Promise<StudentRecord> {
  return apiRequest<StudentRecord>("/api/students", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function updateStudent(
  studentId: string,
  input: { fullName: string; registrationNumber: string; department: string; isActive: boolean },
): Promise<StudentRecord> {
  return apiRequest<StudentRecord>(`/api/students/${studentId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function getAdvisors(query: DirectoryQuery): Promise<PagedResponse<AdvisorRecord>> {
  return apiRequest(`/api/advisors${queryString({
    page: query.page,
    pageSize: query.pageSize,
    search: query.search,
    department: query.department,
    isActive: query.isActive,
    sortDir: query.sortDir,
  })}`);
}

export function createAdvisor(input: CreateAdvisorInput): Promise<AdvisorRecord> {
  return apiRequest<AdvisorRecord>("/api/advisors", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function updateAdvisor(
  advisorId: string,
  input: { fullName: string; department: string; designation: string; isActive: boolean },
): Promise<AdvisorRecord> {
  return apiRequest<AdvisorRecord>(`/api/advisors/${advisorId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function getAdminDashboardSummary(): Promise<AdminDashboardSummary> {
  return apiRequest<AdminDashboardSummary>("/api/admin/dashboard-summary");
}

export function getAdminSessions(): Promise<AcademicSessionRecord[]> {
  return apiRequest<AcademicSessionRecord[]>("/api/admin/sessions");
}

export function createAdminSession(input: {
  name: string;
  startDate: string;
  endDate: string;
  status?: "Active" | "Upcoming" | "Archived";
  minGroupSize?: number;
  maxGroupSize?: number;
  evaluationStartDate?: string;
  evaluationEndDate?: string;
}): Promise<AcademicSessionRecord> {
  return apiRequest<AcademicSessionRecord>("/api/admin/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function updateAdminSessionRules(
  sessionId: string,
  input: {
    status: "Active" | "Upcoming" | "Archived";
    minGroupSize: number;
    maxGroupSize: number;
    evaluationStartDate?: string | null;
    evaluationEndDate?: string | null;
  },
): Promise<AcademicSessionRecord> {
  return apiRequest<AcademicSessionRecord>(`/api/admin/sessions/${sessionId}/rules`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function getAdminOverdueMilestones(limit = 20): Promise<OverdueMilestoneRecord[]> {
  return apiRequest<OverdueMilestoneRecord[]>(`/api/admin/overdue?limit=${limit}`);
}

export function getRecentActivity(
  page = 1,
  pageSize = 20,
  search?: string,
  role?: string,
): Promise<PagedResponse<RecentActivityRecord>> {
  return apiRequest(`/api/admin/recent-activity${queryString({ page, pageSize, search, role })}`);
}

export function getMilestoneDeadlines(page = 1, pageSize = 5): Promise<PagedResponse<MilestoneDeadlineRecord>> {
  return apiRequest(`/api/admin/deadlines${queryString({ page, pageSize })}`);
}

export interface AdminUserRecord {
  userId: string;
  studentId: string | null;
  advisorId: string | null;
  fullName: string;
  email: string;
  role: "student" | "advisor" | "admin";
  isActive: boolean;
  registrationNumber: string | null;
  department: string | null;
  designation: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export interface AdminUserAssociatedRecords {
  groupMembershipsCount: number;
  createdGroupsCount: number;
  activeAdvisorAssignmentsCount: number;
  totalAdvisorAssignmentsCount: number;
  submissionsCount: number;
  reviewsCount: number;
  evaluationsCount: number;
  invitationsCount: number;
  otherAcademicRecordsCount: number;
}

export interface AdminUserDetailRecord extends AdminUserRecord {
  associatedRecords: AdminUserAssociatedRecords;
  canPermanentlyDelete: boolean;
  deleteRestrictionReason: string | null;
}

export interface PasswordResetInitiatedResponse {
  userId: string;
  email: string;
  message: string;
  initiatedAt: string;
}

export interface AdminUsersQuery {
  page: number;
  pageSize: number;
  search?: string;
  role?: "student" | "advisor" | "admin";
  isActive?: boolean;
  sortDir?: "asc" | "desc";
}

export function getAdminUsers(query: AdminUsersQuery): Promise<PagedResponse<AdminUserRecord>> {
  return apiRequest(`/api/admin/users${queryString({
    page: query.page,
    pageSize: query.pageSize,
    search: query.search,
    role: query.role,
    isActive: query.isActive,
    sortDir: query.sortDir,
  })}`);
}

export function getAdminUserDetails(userId: string): Promise<AdminUserDetailRecord> {
  return apiRequest<AdminUserDetailRecord>(`/api/admin/users/${userId}`);
}

export function updateAdminUserStatus(userId: string, isActive: boolean): Promise<AdminUserRecord> {
  return apiRequest<AdminUserRecord>(`/api/admin/users/${userId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ isActive }),
  });
}

export function deleteAdminUser(userId: string): Promise<void> {
  return apiRequest<void>(`/api/admin/users/${userId}`, {
    method: "DELETE",
  });
}

export function initiateAdminUserPasswordReset(userId: string): Promise<PasswordResetInitiatedResponse> {
  return apiRequest<PasswordResetInitiatedResponse>(`/api/admin/users/${userId}/password-reset`, {
    method: "POST",
  });
}
