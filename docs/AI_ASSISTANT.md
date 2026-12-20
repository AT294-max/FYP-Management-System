# AI Assistants Architecture

This system maintains two strictly separated assistants:

1. **Public Landing Page FAQ Assistant (`FaqAssistant` on `/`):**
   - Renders exclusively on the public landing page.
   - Answers general visitor questions using static landing-page FAQ entries without exposing internal student/advisor/admin portal data.

2. **Authenticated Student Guideline Assistant (`/student/assistant` -> `POST /api/assistant/chat`):**
   - Accessible only to authenticated `student` users via ASP.NET Core `StudentAuthorization`.
   - Grounded strictly in active, coordinator-approved `GuidelineDocuments` stored in PostgreSQL (`ContentText`, `Title`, `Category`, `Version`).
   - Uses **Google Gemini** (`Gemini:ApiKey` / `GEMINI_API_KEY`, default model `gemini-2.5-flash`) strictly server-side inside `GeminiAssistantService` with a 10-second HTTP timeout.
   - Never exposes the Gemini API key to the Next.js frontend.

## Safety, Prompt-Injection Guard & Fallback Behavior

- **Empty / Oversized Input:** `AssistantController` rejects empty questions or questions exceeding 1000 characters (`400 Bad Request`).
- **Prompt Injection Guard:** `GeminiAssistantService.LooksLikePromptInjection` blocks instructions attempting to override system prompts or extract API keys, connection strings, or service-role secrets.
- **Unsupported Questions:** If no active guideline matches the question's non-stopword terms, returns a safe fallback message with `sources: []` instead of hallucinating.
- **Deterministic Keyword Fallback:** If `Gemini:ApiKey` is not configured, or if the Gemini API returns an error/timeout, `GeminiAssistantService` deterministically synthesizes an answer from the top-ranked approved guideline excerpts and returns the exact `sources` list (`fallbackUsed: true`).
