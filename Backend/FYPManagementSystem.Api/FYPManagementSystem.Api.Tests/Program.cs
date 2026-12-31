using FYPManagementSystem.Api.Tests;

var tests = new (string Name, Func<Task> Run)[]
{
    ("FypDsaServicesTests.StatusTransitionValidator", () => { FypDsaServicesTests.StatusTransitionValidator_AllowsValidTransitions_AndRejectsInvalidOnes(); return Task.CompletedTask; }),
    ("FypDsaServicesTests.StudentLookupIndex", () => { FypDsaServicesTests.StudentLookupIndex_HandlesEmptySingleDuplicateAndMissing(); return Task.CompletedTask; }),
    ("FypDsaServicesTests.DeadlinePriorityService", () => { FypDsaServicesTests.DeadlinePriorityService_OrdersByEarliestDueDate_WithDeterministicTieBreaker(); return Task.CompletedTask; }),
    ("FypDsaServicesTests.ProjectSortService", () => { FypDsaServicesTests.ProjectSortService_SortsEmptySortedAndReverseByTitleAndCreatedAt(); return Task.CompletedTask; }),
    ("GeminiAssistantServiceTests.PredefinedExactCaseAndWhitespace", GeminiAssistantServiceTests.AnswerAsync_HandlesExactCaseAndWhitespacePredefinedQuestions),
    ("GeminiAssistantServiceTests.BlocksPromptInjection", GeminiAssistantServiceTests.AnswerAsync_BlocksPromptInjection),
    ("GeminiAssistantServiceTests.UnsupportedQuestionFallback", GeminiAssistantServiceTests.AnswerAsync_ReturnsSafeFallback_WhenQuestionIsUnsupported),
    ("GeminiAssistantServiceTests.EmptyAndOversizedValidation", GeminiAssistantServiceTests.AssistantController_RejectsEmptyAndOversizedQuestions),
    ("AdminUsersControllerTests.SecurityAttributesAndDtos", () => { AdminUsersControllerTests.SecurityAttributesAndDtos_EnforceAdminPolicyRateLimitingAndNoPasswordExposure(); return Task.CompletedTask; }),
    ("AdminUsersControllerTests.InvalidInputs", AdminUsersControllerTests.InvalidInputs_ReturnBadRequest_WithoutTouchingDatabase),
    ("AdminUsersControllerTests.PostgreSqlRolledBackSuite", AdminUsersControllerTests.RunPostgreSqlRolledBackTestsAsync),
    ("AdminUsersControllerTests.DisposableSupabaseLifecycle", AdminUsersControllerTests.DisposableSupabaseLifecycle_CreateDeactivateReactivateAndDelete),
    ("WorkflowAuthorizationTests.PostgreSqlRolledBackSuite", WorkflowAuthorizationTests.RunAllPostgreSqlRolledBackTestsAsync)
};

var passed = 0;
var failed = 0;

foreach (var (name, run) in tests)
{
    try
    {
        await run();
        Console.WriteLine($"[PASS] {name}");
        passed++;
    }
    catch (Exception ex)
    {
        Console.Error.WriteLine($"[FAIL] {name}: {ex.Message} {(ex.InnerException is not null ? " | Inner: " + ex.InnerException.Message : "")}");
        failed++;
    }
}

Console.WriteLine($"\nSummary: {passed} passed, {failed} failed.");
return failed == 0 ? 0 : 1;
