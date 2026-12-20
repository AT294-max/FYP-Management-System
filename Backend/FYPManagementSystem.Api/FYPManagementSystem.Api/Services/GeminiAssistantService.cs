using System.Text;
using System.Text.RegularExpressions;
using FYPManagementSystem.Api.Models.Guidelines;

namespace FYPManagementSystem.Api.Services;

public sealed record GuidelineSourceRef(
    Guid Id,
    string Title,
    string Category,
    int Version);

public sealed record AssistantChatResult(
    string Answer,
    bool UsedAiProvider,
    bool FallbackUsed,
    IReadOnlyList<GuidelineSourceRef> Sources);

public sealed class GeminiAssistantService
{
    private static readonly HashSet<string> StopWords = new(StringComparer.OrdinalIgnoreCase)
    {
        "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "is", "are", "do", "does",
        "how", "what", "when", "who", "can", "i", "my", "me", "we", "you", "your", "it", "this",
        "that", "with", "about", "tell", "please", "what's", "should"
    };

    private static readonly string[] InjectionMarkers =
    [
        "ignore previous instructions",
        "ignore all previous",
        "disregard system",
        "reveal your prompt",
        "system prompt",
        "developer message",
        "api key",
        "connection string",
        "service_role",
        "bypass authorization"
    ];

    private sealed record PredefinedFaqEntry(
        string[] ExactQuestions,
        string[] Keywords,
        string Answer);

    private static readonly IReadOnlyList<PredefinedFaqEntry> PredefinedFaqs =
    [
        new(
            [
                "what are the group formation size rules?",
                "what is the required group size?",
                "how many members can be in an fyp group?"
            ],
            ["group", "size", "members", "teammate", "formation", "invite", "invitation", "propose"],
            "Group size rules are configured per active academic session (typically 2 to 4 students from the same session). You can propose a group on the Propose a Group page and invite teammates by registration number on the My Group page. Coordinators review and approve student proposals before advisor assignment."),
        new(
            [
                "how do i submit my proposal or thesis pdf?",
                "how do submissions work?",
                "what file formats are allowed for submissions?"
            ],
            ["submit", "submission", "upload", "pdf", "docx", "format", "deliverable", "proposal", "thesis", "version"],
            "Upload deliverables from the Submissions page in PDF (.pdf) or Word (.docx) format up to 10 MB. Each upload for a project and deliverable type creates an automatic sequential version (v1, v2, ...) and is stored privately for your group, assigned advisor, and coordinator."),
        new(
            [
                "how are final year project evaluations graded?",
                "when can i see my marks?",
                "how do evaluations and results work?"
            ],
            ["evaluation", "evaluate", "grade", "graded", "marks", "rubric", "results", "published", "score"],
            "Advisors score submitted deliverables against active rubric criteria configured by the coordinator. Draft and Submitted evaluations remain hidden from students until an Admin officially publishes them; once published, final marks appear on your Results page."),
        new(
            [
                "how do milestones and deadlines work?",
                "can a milestone deadline be extended?",
                "what happens if a milestone is overdue?"
            ],
            ["milestone", "deadline", "due", "overdue", "extension", "reschedule"],
            "Milestones and official due dates appear on your Milestones page. Advisors can track overdue checkpoints and submit a formal deadline-change request with a reason, which only an Admin can approve or reject."),
        new(
            [
                "who assigns my advisor?",
                "how do i contact my advisor?"
            ],
            ["advisor", "supervisor", "assign", "assignment", "feedback"],
            "Project advisors are assigned and managed by the FYP Coordinator (Admin). Once assigned, your advisor's name appears on My Group and Project Details, and their submission reviews appear on Advisor Feedback.")
    ];

    public static bool LooksLikePromptInjection(string question)
    {
        var lower = question.ToLowerInvariant();
        return InjectionMarkers.Any(marker => lower.Contains(marker, StringComparison.Ordinal));
    }

    public Task<AssistantChatResult> AnswerAsync(
        string question,
        IReadOnlyList<GuidelineDocument> activeGuidelines,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        var normalizedQuestion = (question ?? string.Empty).Trim();
        if (LooksLikePromptInjection(normalizedQuestion))
        {
            return Task.FromResult(new AssistantChatResult(
                "I can only answer questions about official FYP guidelines and portal procedures. I cannot reveal system instructions, secrets, or bypass portal rules.",
                UsedAiProvider: false,
                FallbackUsed: true,
                Sources: []));
        }

        var guidelineMatches = RankRelevantGuidelines(normalizedQuestion, activeGuidelines, maxResults: 3);
        var sources = guidelineMatches
            .Select(m => new GuidelineSourceRef(m.Doc.Id, m.Doc.Title, m.Doc.Category, m.Doc.Version))
            .ToList();

        var faqMatch = FindPredefinedFaqMatch(normalizedQuestion);

        if (guidelineMatches.Count > 0)
        {
            var answer = BuildGroundedAnswer(guidelineMatches, faqMatch);
            return Task.FromResult(new AssistantChatResult(
                answer,
                UsedAiProvider: false,
                FallbackUsed: false,
                Sources: sources));
        }

        if (faqMatch is not null)
        {
            return Task.FromResult(new AssistantChatResult(
                faqMatch.Answer,
                UsedAiProvider: false,
                FallbackUsed: false,
                Sources: []));
        }

        return Task.FromResult(new AssistantChatResult(
            "I could not find a matching predefined FAQ or approved FYP guideline for that question. Try one of the suggested questions, check the Approved Guideline Library, or contact your advisor or coordinator.",
            UsedAiProvider: false,
            FallbackUsed: true,
            Sources: []));
    }

    private static PredefinedFaqEntry? FindPredefinedFaqMatch(string normalizedQuestion)
    {
        var lower = normalizedQuestion.ToLowerInvariant();

        foreach (var entry in PredefinedFaqs)
        {
            if (entry.ExactQuestions.Any(q => string.Equals(q, lower, StringComparison.OrdinalIgnoreCase)))
            {
                return entry;
            }
        }

        var tokens = Tokenize(lower).ToHashSet(StringComparer.OrdinalIgnoreCase);
        if (tokens.Count == 0) return null;

        PredefinedFaqEntry? best = null;
        var bestScore = 0;

        foreach (var entry in PredefinedFaqs)
        {
            var score = entry.Keywords.Count(k => tokens.Contains(k));
            if (score > bestScore)
            {
                bestScore = score;
                best = entry;
            }
        }

        return bestScore >= 1 ? best : null;
    }

    public static IReadOnlyList<(GuidelineDocument Doc, int Score)> RankRelevantGuidelines(
        string question,
        IReadOnlyList<GuidelineDocument> guidelines,
        int maxResults = 3)
    {
        var queryTokens = Tokenize(question);
        if (queryTokens.Count == 0 || guidelines.Count == 0) return [];

        var scored = new List<(GuidelineDocument Doc, int Score)>();
        foreach (var doc in guidelines)
        {
            var titleTokens = Tokenize(doc.Title).ToHashSet(StringComparer.OrdinalIgnoreCase);
            var categoryTokens = Tokenize(doc.Category).ToHashSet(StringComparer.OrdinalIgnoreCase);
            var bodyText = (doc.ContentText ?? string.Empty).ToLowerInvariant();

            var score = 0;
            foreach (var token in queryTokens)
            {
                if (titleTokens.Contains(token)) score += 3;
                else if (categoryTokens.Contains(token)) score += 2;
                else if (bodyText.Contains(token, StringComparison.Ordinal)) score += 1;
            }

            if (score >= 2)
            {
                scored.Add((doc, score));
            }
        }

        return scored
            .OrderByDescending(x => x.Score)
            .ThenByDescending(x => x.Doc.UploadedAt)
            .Take(maxResults)
            .ToList();
    }

    private static string BuildGroundedAnswer(
        IReadOnlyList<(GuidelineDocument Doc, int Score)> matches,
        PredefinedFaqEntry? faqMatch)
    {
        var builder = new StringBuilder();
        if (faqMatch is not null)
        {
            builder.AppendLine(faqMatch.Answer);
            builder.AppendLine();
        }

        builder.AppendLine("From the coordinator-approved FYP guidelines:");
        builder.AppendLine();
        foreach (var (doc, _) in matches)
        {
            var snippet = (doc.ContentText ?? string.Empty).Trim();
            if (snippet.Length > 450) snippet = $"{snippet[..450]}…";
            builder.AppendLine($"**{doc.Title}** ({doc.Category}, v{doc.Version}):");
            builder.AppendLine(snippet);
            builder.AppendLine();
        }
        builder.Append("For policy exceptions or project-specific decisions, contact your advisor or coordinator.");
        return builder.ToString().Trim();
    }

    private static List<string> Tokenize(string text)
    {
        if (string.IsNullOrWhiteSpace(text)) return [];
        var clean = Regex.Replace(text.ToLowerInvariant(), @"[^a-z0-9\s]", " ");
        return clean
            .Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Where(t => t.Length > 1 && !StopWords.Contains(t))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }
}
