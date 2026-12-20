# API Contract

Base path: `/api`
Transport: HTTPS with JSON for standard requests and `multipart/form-data` for submission file uploads.
Authentication: Supabase JWT (`Authorization: Bearer <token>`), mapped to `Users`, `Students`, and `Advisors` in PostgreSQL with server-side role/resource authorization.

## Health

| Method | Route | Purpose | Access |
| :--- | :--- | :--- | :--- |
| GET | `/api/health/database` | Verify PostgreSQL connectivity | Public |

## Authentication & Profile

| Method | Route | Purpose | Access |
| :--- | :--- | :--- | :--- |
| POST | `/api/auth/bootstrap-admin` | One-time production admin bootstrap (requires setup key) | Public (key-gated) |
| POST | `/api/auth/me` | Get current authenticated user profile & role | Authenticated |
| POST | `/api/auth/logout` | Log sign-out audit event | Authenticated |

## Notifications

| Method | Route | Purpose | Access |
| :--- | :--- | :--- | :--- |
| GET | `/api/notifications` | List current user's notifications & unread count | Authenticated |
| PATCH | `/api/notifications/{id}/read` | Mark single notification as read | Authenticated (owner) |
| PATCH | `/api/notifications/read-all` | Mark all unread notifications as read | Authenticated |

## Admin

| Method | Route | Purpose | Access |
| :--- | :--- | :--- | :--- |
| GET | `/api/admin/dashboard-summary` | Counts & submission pipeline breakdown | Admin |
| GET | `/api/admin/overdue?limit=20` | Incomplete overdue milestones ordered by urgency | Admin |
| GET | `/api/admin/recent-activity` | Paginated audit log entries | Admin |
| GET/POST | `/api/admin/sessions` | List or create academic sessions (with group size & eval window rules) | Admin |
| PUT | `/api/admin/sessions/{id}/rules` | Update session status, min/max group size, and evaluation dates | Admin |
| GET/POST/PATCH | `/api/admin/students` | List, create (Supabase Auth + DB), or update/toggle students | Admin |
| GET/POST/PATCH | `/api/admin/advisors` | List, create (Supabase Auth + DB), or update/toggle advisors | Admin |
| GET/POST | `/api/admin/groups` | List or create groups | Admin |
| POST | `/api/admin/groups/{id}/approve` | Approve student-proposed group | Admin |
| POST | `/api/admin/groups/{id}/reject` | Reject student-proposed group | Admin |
| POST | `/api/admin/groups/{id}/assign-advisor` | Assign or reassign advisor with history | Admin |
| GET/POST/PATCH/DELETE | `/api/admin/milestones` | Manage project milestones | Admin |
| GET | `/api/admin/deadline-requests` | List advisor deadline-change requests | Admin |
| POST | `/api/admin/deadline-requests/{id}/review` | Approve or reject a deadline-change request | Admin |
| GET/POST | `/api/admin/rubric` | List or add active rubric criteria | Admin |
| POST | `/api/admin/evaluations/{id}/publish` | Publish submitted evaluation marks to students | Admin |
| GET | `/api/admin/correction-requests` | List published-mark correction requests | Admin |
| POST | `/api/admin/correction-requests/{id}/review` | Approve or reject a published-mark correction | Admin |
| GET/POST/PUT | `/api/admin/guidelines` | Manage coordinator-approved guideline documents | Admin |

## Student

| Method | Route | Purpose | Access |
| :--- | :--- | :--- | :--- |
| GET | `/api/student/groups` | List student's groups and proposals | Student |
| POST | `/api/student/groups/propose` | Propose a group + project within session rules | Student |
| GET | `/api/student/invitations` | List received and sent group invitations | Student |
| POST | `/api/student/groups/{groupId}/invitations` | Invite teammate by registration number | Student (member) |
| POST | `/api/student/invitations/{id}/accept` | Accept invitation & join group | Student (invitee) |
| POST | `/api/student/invitations/{id}/decline` | Decline invitation | Student (invitee) |
| GET/POST | `/api/student/projects/{id}/submissions` | List or upload deliverables (private Supabase Storage / local fallback) | Student (member) |
| GET | `/api/student/submissions/{id}/download` | Authorized file download | Student (member) |
| GET | `/api/student/projects/{id}/results` | View published evaluation results only | Student (member) |
| GET | `/api/guidelines` | List active coordinator-approved guidelines | Authenticated |
| POST | `/api/assistant/chat` | Student Guideline Assistant (Gemini + keyword fallback) | Student |

## Advisor

| Method | Route | Purpose | Access |
| :--- | :--- | :--- | :--- |
| GET | `/api/advisor/groups` | List assigned groups | Advisor |
| GET | `/api/advisor/overdue?limit=20` | Overdue milestones for assigned groups | Advisor |
| GET | `/api/advisor/groups/{groupId}/submissions` | List group submissions | Advisor (assigned) |
| GET | `/api/advisor/submissions/{id}/download` | Authorized file download | Advisor (assigned) |
| POST | `/api/advisor/submissions/{id}/review` | Approve, request revision, or reject submission | Advisor (assigned) |
| GET/POST/PUT | `/api/advisor/milestones` | Manage milestones for assigned groups | Advisor (assigned) |
| GET | `/api/advisor/deadline-requests` | List own deadline-change requests | Advisor |
| POST | `/api/advisor/milestones/{id}/deadline-requests` | Request official milestone deadline change | Advisor (assigned) |
| GET/POST | `/api/advisor/evaluations` | List or save draft / submit rubric evaluation | Advisor (assigned) |
| GET | `/api/advisor/correction-requests` | List own published-mark correction requests | Advisor |
| POST | `/api/evaluations/{id}/correction-requests` | Request correction on a published evaluation | Advisor / Admin |
