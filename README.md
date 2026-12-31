# FYP Portal - Final Year Project Management System

A full-stack **Final Year Project (FYP) Management System** designed for universities to manage the complete lifecycle of final year projects -- from student group formation and proposal approval to advisor supervision, versioned deliverable submissions, milestone tracking, criterion-based rubric evaluations, and official result publication.

---

## Key Features

- **Role-Based Portals:** Dedicated workspaces for **Administrators**, **Advisors**, and **Students** with server-side authorization enforced on every API endpoint.
- **Academic Sessions & Rules:** Configurable academic terms (`Active`, `Upcoming`, `Archived`) with group-size limits (`MinGroupSize`-`MaxGroupSize`) and evaluation windows.
- **Group Formation & Invitations:** Students can propose groups and send teammate invitations (with duplicate-invitation protection and max-size enforcement), or Administrators can create and approve groups directly.
- **Advisor Assignment with History:** Assign and reassign advisors to active groups while preserving complete assignment history (`AdvisorAssignments`).
- **Versioned Deliverables & Private Storage:** Students upload proposals, progress reports, and final reports (PDF/DOCX up to 10 MB). Each upload creates a new sequential version stored in a private Supabase Storage bucket (with local `App_Data/submissions` fallback in Development) and is downloaded strictly through authorized API endpoints.
- **Structured Reviews & Milestones:** Advisors review submissions (`Approved`, `RevisionRequested`, `Rejected`) with written comments, manage internal project milestones, and submit deadline change requests for Admin approval.
- **Criterion-Based Evaluation & Publication Gating:** Advisors score projects against active rubric criteria (`Draft` / `Submitted`). Marks remain hidden from students until an Administrator officially publishes them (`Published`). Post-publication mark corrections follow a formal request-and-approval workflow (`EvaluationCorrections`).
- **Notifications & Audit Trail:** Durable in-app notifications with unread deduplication (`NotificationService`) and an immutable `AuditLogs` trail of administrative and academic actions.
- **Integrated Data Structures & Algorithms (DSA):** Production-integrated DSA services in both C# (`StatusTransitionValidator`, `StudentLookupIndex`, `DeadlinePriorityService` min-heap, `ProjectSortService`, FIFO `NotificationService` queue) and TypeScript (AVL milestone index, binary min-heap priority queue, binary search, prefix trie, lifecycle graph/DAG).

---

## User Roles & Portals

| Role | Portal Route | Core Capabilities |
| :--- | :--- | :--- |
| **Administrator** | `/admin` | Manage students, advisors, academic sessions, group proposals, advisor assignments, project oversight, guidelines, rubric criteria, deadline/correction approvals, result publication, and audit logs. |
| **Advisor** | `/advisor` | View assigned groups, review versioned submissions, manage group milestones, request official deadline changes, score projects using the marking rubric, and request post-publication mark corrections. |
| **Student** | `/student` | Propose groups, invite/manage teammates, edit project details, track milestones, upload versioned deliverables, read advisor feedback, view published results, and query the Guideline Assistant. |

---

## Technology Stack & Architecture

### Frontend
- **Framework:** Next.js 16 (App Router) & React 19
- **Language:** TypeScript 5
- **Styling:** Tailwind CSS v4 & `lucide-react` icons
- **Auth Client:** `@supabase/supabase-js`

### Backend
- **Framework:** ASP.NET Core Web API (.NET 10)
- **ORM / Database Driver:** Entity Framework Core & Npgsql (`Npgsql.EntityFrameworkCore.PostgreSQL`)
- **Authentication:** Supabase Auth JWT Bearer validation (`ES256`, issuer & audience verified)
- **Authorization:** Custom policy handlers (`ApplicationAdmin`, `ApplicationAdvisor`, `ApplicationStudent`) verifying `Users.IsActive` and role in PostgreSQL on every request

### Infrastructure
- **Database:** Supabase PostgreSQL
- **File Storage:** Supabase Storage (private bucket)
- **Hosting:** Vercel (Frontend) & Render (Backend via Docker)

```text
Browser (Next.js + React + TypeScript + Tailwind)
   |
   +-- Auth Sign-In --> Supabase Auth (JWT ES256)
   |
   +-- HTTPS / JSON + Bearer JWT --> ASP.NET Core Web API (.NET 10)
                                        |-- Role & Resource Authorization
                                        |-- EF Core + Npgsql --> Supabase PostgreSQL
                                        +-- Service-Role Storage --> Private Supabase Storage
```

The browser never connects directly to PostgreSQL or accesses Supabase service-role credentials.

---

## Database Overview

The relational schema is managed via Entity Framework Core additive migrations (latest migration: `20261210152917_AddExtendedWorkflows`):

- **Identity:** `Users` (linked 1:1 to Supabase Auth UUIDs, with `Role` and `IsActive`), `Students` (unique `RegistrationNumber`), `Advisors` (`Department`, `Designation`).
- **Academic & Groups:** `AcademicSessions`, `FypGroups` (`fyp_groups`), `GroupMembers` (one active group per student per session), `GroupInvitations`, `AdvisorAssignments`.
- **Projects & Deliverables:** `Projects`, `Milestones`, `DeadlineChangeRequests`, `Submissions` (unique per `ProjectId`, `Type`, `Version`), `Reviews`.
- **Evaluations:** `RubricCriteria`, `Evaluations`, `EvaluationScores`, `EvaluationCorrections`.
- **Governance & Support:** `GuidelineDocuments`, `Notifications`, `AuditLogs`.

---

## Guideline Assistant

The application maintains two strictly separated assistants, both operating deterministically without calling external AI providers:

1. **Public Landing Page FAQ Assistant (`/`):** Answers general visitor questions using static FAQ entries without exposing any internal student, advisor, or admin data.
2. **Authenticated Student Guideline Assistant (`/student/assistant` -> `POST /api/assistant/chat`):**
   - Restricted to authenticated `student` users (`ApplicationStudent` policy).
   - Queries active, coordinator-approved `GuidelineDocuments` in PostgreSQL (`IsActive == true` with non-empty `ContentText`) and matches questions against those documents and curated predefined FYP FAQs.
   - Returns `usedAiProvider: false`, `fallbackUsed`, and source citations (`id`, `title`, `category`, `version`) for matched guideline documents.
   - Enforces non-empty input validation (max `1000` characters, returning `400 Bad Request`), prompt-injection marker filtering, and a safe fallback response (`fallbackUsed: true`, `sources: []`) when no policy or guideline matches -- never fabricating grades or institutional rules.

---

## Local Installation & Setup

### Prerequisites
- Node.js 20+ and npm
- .NET 10 SDK (`dotnet --version`)
- A Supabase project (PostgreSQL database + Supabase Auth + private Storage bucket)

### 1. Frontend Setup

Create `.env.local` in the repository root using `.env.example` as a template:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-supabase-publishable-or-anon-key>
NEXT_PUBLIC_API_BASE_URL=http://localhost:5057
```

Install dependencies and start the development server:

```bash
npm install
npm run typecheck
npm run dev
```

### 2. Backend Setup

Navigate to `Backend/FYPManagementSystem.Api/FYPManagementSystem.Api` and configure server-only secrets with `dotnet user-secrets`:

```bash
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "<supabase-postgres-connection-string>"
dotnet user-secrets set "Supabase:Url" "https://<your-project-ref>.supabase.co"
dotnet user-secrets set "Supabase:ServiceRoleKey" "<your-supabase-service-role-key>"
dotnet user-secrets set "Supabase:StorageBucket" "fyp-submissions"
```

Apply database migrations (if needed) and run the API:

```bash
dotnet ef database update
dotnet run --launch-profile http
```

### 3. Running Tests & Builds

```bash
# Frontend checks
npm run typecheck
npm run build

# Backend Release build & test suite
dotnet build -c Release Backend/FYPManagementSystem.Api/FYPManagementSystem.Api.slnx
dotnet run --project Backend/FYPManagementSystem.Api/FYPManagementSystem.Api.Tests/FYPManagementSystem.Api.Tests.csproj
```

---

## Deployment (Vercel, Render & Supabase)

- **Frontend (Vercel):** Deploy the Next.js root directory with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_API_BASE_URL` set to your Render backend HTTPS URL.
- **Backend (Render):** Deploy using the repository `Dockerfile` (which binds to Render's `PORT` environment variable) and configure:
  - `ASPNETCORE_ENVIRONMENT=Production`
  - `ConnectionStrings__DefaultConnection` (with `SSL Mode=Require`)
  - `Supabase__Url`
  - `Supabase__ServiceRoleKey`
  - `Supabase__StorageBucket`
  - `Cors__AllowedOrigins__0` (exact Vercel frontend origin, e.g. `https://your-app.vercel.app`)
- **Database & Storage (Supabase):**
  - Apply EF Core migrations via controlled release (`dotnet ef database update` or idempotent SQL script).
  - Keep the submission storage bucket **private** (public access disabled).
  - Verify `GET /api/health/database` returns `200 OK` (`Connected`).

---

## Demo Access & Security

- **Authentication:** Users sign in at `/login` via Supabase Auth. No credentials or service-role keys are hardcoded in the repository.
- **Authorization & Data Isolation:** Every protected API endpoint enforces JWT validation, active-account status (`IsActive`), and role/group ownership checks. Students can only access their own group/project data, Advisors can only access assigned groups, and published marks remain hidden until an Administrator publishes them.
- **Evaluator Access:** Evaluators should sign in using the role accounts provisioned by the project administrator for the demonstration environment.
