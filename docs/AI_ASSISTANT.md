# AI Assistants Architecture

This system maintains two strictly separated assistants, both operating deterministically **without any external AI API key or paid AI service**:

1. **Public Landing Page FAQ Assistant (`FaqAssistant` on `/`):**
   - Renders exclusively on the public landing page.
   - Answers general visitor questions using static landing-page FAQ entries without exposing internal student, advisor, or admin portal data.

2. **Authenticated Student Guideline Assistant (`/student/assistant` -> `POST /api/assistant/chat`):**
   - Accessible only to authenticated `student` users via ASP.NET Core `StudentAuthorization`.
   - Matches questions against curated **predefined FYP FAQ answers** (covering group sizes, submission formats, evaluations/results, deadlines, and advisor assignment) combined with active, coordinator-approved `GuidelineDocuments` stored in PostgreSQL (`ContentText`, `Title`, `Category`, `Version`).
   - Returns `usedAiProvider: false` and cites matching guideline sources without calling external AI providers.

## Safety, Input Validation & Fallback Behavior

- **Empty / Oversized Input:** `AssistantController` rejects empty/whitespace questions and questions exceeding `1000` characters (`400 Bad Request`).
- **Prompt Injection Guard:** `GeminiAssistantService.LooksLikePromptInjection` blocks instructions attempting to override system prompts or extract API keys, connection strings, or service-role secrets.
- **Unknown Questions:** If neither a predefined FAQ nor an active guideline matches the question, returns a safe fallback message (`fallbackUsed: true`, `sources: []`) advising the student to try a suggested question, check the Approved Guideline Library, or contact their advisor/coordinator — never fabricating policies or marks.
