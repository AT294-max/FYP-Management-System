using FYPManagementSystem.Api.Services.Dsa;

namespace FYPManagementSystem.Api.Tests;

public static class FypDsaServicesTests
{
    public static void StatusTransitionValidator_AllowsValidTransitions_AndRejectsInvalidOnes()
    {
        TestAssert.True(StatusTransitionValidator.CanTransitionGroup("Pending", "Active"));
        TestAssert.True(StatusTransitionValidator.CanTransitionGroup("Pending", "Rejected"));
        TestAssert.False(StatusTransitionValidator.CanTransitionGroup("Rejected", "Active"));
        TestAssert.False(StatusTransitionValidator.CanTransitionGroup("Completed", "Active"));

        TestAssert.True(StatusTransitionValidator.CanTransitionEvaluation("Draft", "Submitted"));
        TestAssert.True(StatusTransitionValidator.CanTransitionEvaluation("Submitted", "Published"));
        TestAssert.False(StatusTransitionValidator.CanTransitionEvaluation("Published", "Draft"));
        TestAssert.False(StatusTransitionValidator.CanTransitionEvaluation("Published", "Submitted"));

        TestAssert.True(StatusTransitionValidator.CanTransitionInvitation("Pending", "Accepted"));
        TestAssert.True(StatusTransitionValidator.CanTransitionInvitation("Pending", "Declined"));
        TestAssert.False(StatusTransitionValidator.CanTransitionInvitation("Accepted", "Declined"));

        TestAssert.True(StatusTransitionValidator.CanTransitionRequest("Pending", "Approved"));
        TestAssert.False(StatusTransitionValidator.CanTransitionRequest("Rejected", "Approved"));
        TestAssert.False(StatusTransitionValidator.CanTransitionRequest("", "Approved"));
    }

    public static void StudentLookupIndex_HandlesEmptySingleDuplicateAndMissing()
    {
        var empty = new StudentLookupIndex([]);
        TestAssert.Equal(0, empty.Count);
        TestAssert.Null(empty.FindByRegistrationNumber("FA22-BCS-001"));

        var id1 = Guid.NewGuid();
        var id2 = Guid.NewGuid();
        var index = new StudentLookupIndex(
        [
            new StudentSummary(id1, " fa22-bcs-001 ", "Alice", "CS", true),
            new StudentSummary(id2, "FA22-BCS-001", "Alice Updated", "CS", true),
            new StudentSummary(Guid.NewGuid(), "FA22-BCS-002", "Bob", "CS", true)
        ]);

        TestAssert.Equal(2, index.Count);
        var found = index.FindByRegistrationNumber("FA22-BCS-001");
        TestAssert.NotNull(found);
        TestAssert.Equal(id2, found!.Id);
        TestAssert.Null(index.FindByRegistrationNumber("NON-EXISTENT"));
        TestAssert.Null(index.FindByRegistrationNumber("   "));
    }

    public static void DeadlinePriorityService_OrdersByEarliestDueDate_WithDeterministicTieBreaker()
    {
        TestAssert.Empty(DeadlinePriorityService.RankByUrgency([]));

        var idA = Guid.Parse("00000000-0000-0000-0000-000000000001");
        var idB = Guid.Parse("00000000-0000-0000-0000-000000000002");
        var idC = Guid.Parse("00000000-0000-0000-0000-000000000003");

        var items = new[]
        {
            new DeadlineWorkItem(idC, Guid.NewGuid(), "Proj C", "Final", new DateOnly(2026, 6, 1), "Pending", 0),
            new DeadlineWorkItem(idB, Guid.NewGuid(), "Proj B", "Proposal", new DateOnly(2026, 5, 1), "Pending", 5),
            new DeadlineWorkItem(idA, Guid.NewGuid(), "Proj A", "SRS", new DateOnly(2026, 5, 1), "Pending", 5)
        };

        var ranked = DeadlinePriorityService.RankByUrgency(items, maxCount: 2);
        TestAssert.Equal(2, ranked.Count);
        TestAssert.Equal(idA, ranked[0].MilestoneId);
        TestAssert.Equal(idB, ranked[1].MilestoneId);
    }

    public static void ProjectSortService_SortsEmptySortedAndReverseByTitleAndCreatedAt()
    {
        TestAssert.Empty(ProjectSortService.Sort([]));

        var p1 = new SortableProjectSummary(Guid.NewGuid(), "Alpha", "Active", DateTimeOffset.UtcNow.AddDays(-2));
        var p2 = new SortableProjectSummary(Guid.NewGuid(), "Beta", "Pending", DateTimeOffset.UtcNow.AddDays(-1));
        var p3 = new SortableProjectSummary(Guid.NewGuid(), "Gamma", "Completed", DateTimeOffset.UtcNow);

        var asc = ProjectSortService.Sort([p3, p1, p2], sortBy: "title", descending: false);
        TestAssert.SequenceEqual(["Alpha", "Beta", "Gamma"], asc.Select(p => p.Title));

        var desc = ProjectSortService.Sort([p1, p2, p3], sortBy: "createdAt", descending: true);
        TestAssert.SequenceEqual(["Gamma", "Beta", "Alpha"], desc.Select(p => p.Title));
    }
}
