# Local Setup Guide

## Prerequisites

- Node.js 20+ and npm
- .NET 10 SDK (`dotnet --version`)
- Supabase project (PostgreSQL database + Supabase Auth + optional private Storage bucket)
- Optional: Google Gemini API key for AI synthesis in the Student Guideline Assistant

## 1. Frontend Configuration (`.env.local`) 

Copy `.env.example` values for the frontend into `.env.local` (never commit `.env.local`):

- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Supabase anon/publishable key
- `NEXT_PUBLIC_API_BASE_URL` — Backend URL (e.g. `http://localhost:5057`)

Install dependencies and run checks:

```bash
npm install
npm run typecheck
npm run dev
```

## 2. Backend Configuration (User Secrets)

Inside `Backend/FYPManagementSystem.Api/FYPManagementSystem.Api`, configure server-only secrets using `dotnet user-secrets` (never put secrets in `appsettings.json`):

```bash
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "<supabase-postgres-connection-string>"
dotnet user-secrets set "Supabase:Url" "https://<project-ref>.supabase.co"
dotnet user-secrets set "Supabase:ServiceRoleKey" "<supabase-service-role-key>"
dotnet user-secrets set "Supabase:StorageBucket" "fyp-submissions"
dotnet user-secrets set "Gemini:ApiKey" "<optional-google-gemini-api-key>"
```

Run migrations (if not already applied) and start the API:

```bash
dotnet ef database update
dotnet run
```

When `Supabase:StorageBucket` or `Supabase:ServiceRoleKey` is omitted in Development, submission files fall back to local `App_Data/submissions`. When `Gemini:ApiKey` is omitted, `/api/assistant/chat` falls back cleanly to deterministic keyword grounding over active `GuidelineDocuments`.
