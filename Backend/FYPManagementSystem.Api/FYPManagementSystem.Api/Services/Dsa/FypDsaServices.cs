namespace FYPManagementSystem.Api.Services.Dsa;

/// <summary>
/// Explicit O(1) state machine for validating domain status transitions.
/// Keeps Group, Project, Submission, Evaluation, Invitation, and Request statuses separate.
/// </summary>
public static class StatusTransitionValidator
{
    private static readonly IReadOnlyDictionary<string, HashSet<string>> GroupTransitions =
        new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase)
        {
            ["Pending"] = new(StringComparer.OrdinalIgnoreCase) { "Active", "Rejected" },
            ["Active"] = new(StringComparer.OrdinalIgnoreCase) { "Archived", "Completed" },
            ["Rejected"] = new(StringComparer.OrdinalIgnoreCase),
            ["Archived"] = new(StringComparer.OrdinalIgnoreCase),
            ["Completed"] = new(StringComparer.OrdinalIgnoreCase)
        };

    private static readonly IReadOnlyDictionary<string, HashSet<string>> SubmissionTransitions =
        new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase)
        {
            ["Submitted"] = new(StringComparer.OrdinalIgnoreCase) { "approved", "revision-requested", "rejected" },
            ["PendingReview"] = new(StringComparer.OrdinalIgnoreCase) { "approved", "revision-requested", "rejected" },
            ["pending-review"] = new(StringComparer.OrdinalIgnoreCase) { "approved", "revision-requested", "rejected" },
            ["approved"] = new(StringComparer.OrdinalIgnoreCase),
            ["revision-requested"] = new(StringComparer.OrdinalIgnoreCase),
            ["rejected"] = new(StringComparer.OrdinalIgnoreCase)
        };

    private static readonly IReadOnlyDictionary<string, HashSet<string>> EvaluationTransitions =
        new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase)
        {
            ["Draft"] = new(StringComparer.OrdinalIgnoreCase) { "Draft", "Submitted" },
            ["Submitted"] = new(StringComparer.OrdinalIgnoreCase) { "Submitted", "Published" },
            ["Published"] = new(StringComparer.OrdinalIgnoreCase)
        };

    private static readonly IReadOnlyDictionary<string, HashSet<string>> InvitationTransitions =
        new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase)
        {
            ["Pending"] = new(StringComparer.OrdinalIgnoreCase) { "Accepted", "Declined", "Cancelled" },
            ["Accepted"] = new(StringComparer.OrdinalIgnoreCase),
            ["Declined"] = new(StringComparer.OrdinalIgnoreCase),
            ["Cancelled"] = new(StringComparer.OrdinalIgnoreCase)
        };

    private static readonly IReadOnlyDictionary<string, HashSet<string>> RequestTransitions =
        new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase)
        {
            ["Pending"] = new(StringComparer.OrdinalIgnoreCase) { "Approved", "Rejected" },
            ["Approved"] = new(StringComparer.OrdinalIgnoreCase),
            ["Rejected"] = new(StringComparer.OrdinalIgnoreCase)
        };

    public static bool CanTransitionGroup(string from, string to) =>
        CanTransition(GroupTransitions, from, to);

    public static bool CanTransitionSubmission(string from, string to) =>
        CanTransition(SubmissionTransitions, from, to);

    public static bool CanTransitionEvaluation(string from, string to) =>
        CanTransition(EvaluationTransitions, from, to);

    public static bool CanTransitionInvitation(string from, string to) =>
        CanTransition(InvitationTransitions, from, to);

    public static bool CanTransitionRequest(string from, string to) =>
        CanTransition(RequestTransitions, from, to);

    private static bool CanTransition(
        IReadOnlyDictionary<string, HashSet<string>> map,
        string from,
        string to)
    {
        if (string.IsNullOrWhiteSpace(from) || string.IsNullOrWhiteSpace(to)) return false;
        return map.TryGetValue(from.Trim(), out var allowed) && allowed.Contains(to.Trim());
    }
}

public sealed record StudentSummary(
    Guid Id,
    string RegistrationNumber,
    string FullName,
    string Department,
    bool IsActive);

/// <summary>
/// Dictionary / hash-table lookup by normalized registration number.
/// Build: O(n) time & space; Lookup: O(1) average, O(n) worst-case.
/// </summary>
public sealed class StudentLookupIndex
{
    private readonly Dictionary<string, StudentSummary> _byRegistration;

    public StudentLookupIndex(IEnumerable<StudentSummary> students)
    {
        _byRegistration = new Dictionary<string, StudentSummary>(StringComparer.OrdinalIgnoreCase);
        foreach (var student in students)
        {
            var key = Normalize(student.RegistrationNumber);
            if (!string.IsNullOrEmpty(key))
            {
                _byRegistration[key] = student;
            }
        }
    }

    public int Count => _byRegistration.Count;

    public StudentSummary? FindByRegistrationNumber(string? registrationNumber)
    {
        var key = Normalize(registrationNumber);
        if (string.IsNullOrEmpty(key)) return null;
        return _byRegistration.TryGetValue(key, out var summary) ? summary : null;
    }

    private static string Normalize(string? value) =>
        string.IsNullOrWhiteSpace(value) ? string.Empty : value.Trim().ToUpperInvariant();
}

public sealed record DeadlineWorkItem(
    Guid MilestoneId,
    Guid ProjectId,
    string ProjectTitle,
    string MilestoneTitle,
    DateOnly DueDate,
    string Status,
    int DaysOverdue);

/// <summary>
/// Min-heap priority queue for ordering incomplete milestones by earliest due date.
/// Enqueue/Dequeue: O(log n); Peek: O(1); Drain all k items: O(n log n).
/// </summary>
public static class DeadlinePriorityService
{
    public static IReadOnlyList<DeadlineWorkItem> RankByUrgency(
        IEnumerable<DeadlineWorkItem> items,
        int? maxCount = null)
    {
        var heap = new PriorityQueue<DeadlineWorkItem, (DateOnly DueDate, Guid Id)>();
        foreach (var item in items)
        {
            heap.Enqueue(item, (item.DueDate, item.MilestoneId));
        }

        var limit = maxCount ?? int.MaxValue;
        var result = new List<DeadlineWorkItem>();
        while (heap.Count > 0 && result.Count < limit)
        {
            result.Add(heap.Dequeue());
        }
        return result;
    }
}

public sealed record SortableProjectSummary(
    Guid Id,
    string Title,
    string Status,
    DateTimeOffset CreatedAt);

/// <summary>
/// Comparator-based sorting for authorized project lists — O(n log n) time.
/// </summary>
public static class ProjectSortService
{
    public static IReadOnlyList<SortableProjectSummary> Sort(
        IEnumerable<SortableProjectSummary> projects,
        string sortBy = "createdAt",
        bool descending = false)
    {
        var list = projects.ToList();
        Comparison<SortableProjectSummary> comparison = sortBy.Trim().ToLowerInvariant() switch
        {
            "title" => (a, b) => string.Compare(a.Title, b.Title, StringComparison.OrdinalIgnoreCase),
            "status" => (a, b) => string.Compare(a.Status, b.Status, StringComparison.OrdinalIgnoreCase),
            _ => (a, b) => a.CreatedAt.CompareTo(b.CreatedAt)
        };

        list.Sort((a, b) =>
        {
            var cmp = comparison(a, b);
            return descending ? -cmp : cmp;
        });

        return list;
    }
}
