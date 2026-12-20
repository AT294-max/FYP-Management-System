# Deployment Guide (Provider-Agnostic)

## Architecture

- **Frontend (Next.js 16):** Vercel, Netlify, or any Node.js hosting provider.
- **Backend (ASP.NET Core .NET 10):** Render, Railway, Fly.io, Azure App Service, or a Docker container host.
- **Database:** Supabase PostgreSQL (pooler or direct connection string with TLS/SSL enabled; never bypass certificate validation).
- **Submission Storage:** Private Supabase Storage bucket (`Supabase:StorageBucket`) accessed strictly via the backend using `Supabase:ServiceRoleKey`. All downloads remain gated behind ASP.NET Core role/membership authorization.

## Required Environment Variables

### Backend (Server-Only Secrets)

- `ConnectionStrings__DefaultConnection`: Supabase PostgreSQL connection string (`SSL Mode=Require`).
- `Supabase__Url`: Supabase project HTTPS URL.
- `Supabase__ServiceRoleKey`: Supabase service-role key (never exposed to browser).
- `Supabase__StorageBucket`: Private Supabase Storage bucket name (e.g., `fyp-submissions`).
- `Gemini__ApiKey`: Google Gemini API key (optional; keyword fallback engages if unset).
- `Cors__AllowedOrigins__0`: Exact production frontend origin (e.g., `https://your-app.vercel.app`).
- `ASPNETCORE_ENVIRONMENT`: `Production` (disables Development demo seeding).

### Frontend (Public Variables Only)

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_API_BASE_URL` (exact HTTPS URL of the deployed .NET API)

## Controlled Database & Storage Release

1. Back up the Supabase PostgreSQL database before deploying schema updates.
2. Generate and review idempotent SQL or run `dotnet ef database update` from a controlled release step (do not auto-migrate on production startup).
3. Create the private Supabase Storage bucket (with public access **disabled**) and verify the backend service-role key can upload/download objects.
4. For initial production Admin setup, configure a one-time `AdminBootstrap:SetupKey`, call `POST /api/auth/bootstrap-admin`, and immediately remove/rotate `AdminBootstrap:SetupKey`.

## Pre-Release Smoke-Test Checklist

- `GET /api/health/database` returns `200 OK` with `Connected`.
- Unauthenticated requests to `/api/admin/*`, `/api/advisor/*`, `/api/student/*`, and `/api/assistant/chat` return `401 Unauthorized`.
- Admin, Advisor, and Student logins redirect to their respective portals and enforce role boundaries (`403 Forbidden` on cross-role access).
- Group proposals, teammate invitations (accept/decline), submission upload/download, advisor reviews, deadline change requests, rubric evaluations, publication, and published-mark corrections persist in PostgreSQL.
- Student Guideline Assistant (`/student/assistant`) returns grounded answers with source citations; Public FAQ Assistant remains exclusively on `/`.
