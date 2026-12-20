# Database Architecture (Supabase PostgreSQL)

## Provider & Migration Policy

- **Database Provider:** Supabase PostgreSQL (`Npgsql.EntityFrameworkCore.PostgreSQL`) for both development and production.
- **Connection Configuration:** Server-side only via `ConnectionStrings:DefaultConnection` (ASP.NET Core User Secrets locally, environment variables in production). Never connect directly from the browser.
- **Additive Migrations Only:** Schema changes use EF Core additive migrations (`dotnet ef migrations add ...`). Existing migration history and data are preserved; never run destructive resets against Supabase.
- **Latest Migration:** `20261210152917_AddExtendedWorkflows`

## Core & Extended Tables

- **Users / Students / Advisors:** Linked 1:1 to Supabase Auth UUIDs (`Users.Id`), enforcing `IsActive`, unique `RegistrationNumber`, and role checks.
- **AcademicSessions:** Stores `Name`, `StartDate`, `EndDate`, `Status`, `MinGroupSize` (default `2`), `MaxGroupSize` (default `4`), `EvaluationStartDate?`, and `EvaluationEndDate?`.
- **FypGroups / GroupMembers / AdvisorAssignmentHistory:** Tracks group formation, approval status, and full advisor assignment history.
- **GroupInvitations:** Tracks teammate invitations (`GroupId`, `AcademicSessionId`, `InvitedByUserId`, `InvitedStudentId`, `Status`, `RespondedAt`) with a partial unique index preventing duplicate `Pending` invitations for the same `(GroupId, InvitedStudentId)`.
- **Projects / Milestones / Submissions:** Tracks project lifecycle, due dates, deliverable versions, and private storage keys (`Submissions.FileUrl`).
- **DeadlineChangeRequests:** Records advisor requests to adjust official milestone deadlines (`MilestoneId`, `ProjectId`, `RequestedByAdvisorId`, `CurrentDueDate`, `RequestedDueDate`, `Reason`, `Status`, `ReviewedByUserId`, `ReviewNotes`).
- **RubricCriteria / Evaluations / EvaluationScores:** Supports `Draft`, `Submitted`, and `Published` evaluation states. Students only see `Published` evaluations.
- **EvaluationCorrections:** Full audit history for published-mark corrections (`EvaluationId`, `RequestedByUserId`, `ApprovedByUserId`, `Reason`, `OldScoresJson`, `NewScoresJson`, `OldTotal`, `NewTotal`, `Status`, `ReviewNotes`).
- **GuidelineDocuments:** Admin-managed guidelines (`Title`, `Category`, `Version`, `IsActive`, `ContentText`, `FileUrl`) used by the authenticated Student Guideline Assistant.
- **Notifications:** Durable PostgreSQL notifications (`UserId`, `Title`, `Message`, `Link`, `IsRead`, `CreatedAt`) queued via `NotificationService` with 5-minute unread deduplication.
- **AuditLogs:** Immutable audit trail for administrative, academic, invitation, deadline, and mark-correction actions.

## Backup & Controlled Migration Process

1. Create a Supabase PostgreSQL backup / snapshot before applying production migrations.
2. Inspect generated EF Core migrations (`dotnet ef migrations script --idempotent`) before running against production.
3. Apply migrations via controlled release (`dotnet ef database update`) rather than automatic startup migration in production.
4. Verify `/api/health/database` returns `Connected` after deployment.
