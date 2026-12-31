namespace FYPManagementSystem.Api.Dtos;

public sealed record PagedResponse<T>(
    IReadOnlyList<T> Items,
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages);

public sealed record StudentListItemDto(
    Guid Id,
    string RegistrationNumber,
    string Department,
    string FullName,
    string Email,
    bool IsActive);

public sealed record AdvisorListItemDto(
    Guid Id,
    string FullName,
    string Email,
    string Department,
    string Designation,
    bool IsActive);

public sealed record AuditActorDto(Guid Id, string FullName, string Role);

public sealed record RecentActivityDto(
    Guid Id,
    string Action,
    string EntityType,
    Guid? EntityId,
    string? Details,
    DateTimeOffset CreatedAt,
    AuditActorDto? Actor);

public sealed record MilestoneDeadlineDto(
    Guid Id,
    string Title,
    string? Description,
    DateOnly DueDate,
    string Status,
    Guid ProjectId,
    string ProjectTitle,
    Guid GroupId,
    Guid AcademicSessionId,
    string AcademicSessionName);

public sealed record CreateStudentRequest(
    string FullName,
    string Email,
    string Password,
    string RegistrationNumber,
    string Department);

public sealed record CreateAdvisorRequest(
    string FullName,
    string Email,
    string Password,
    string Department,
    string Designation);

public sealed record AdminDashboardSummaryDto(
    int ActiveStudents,
    int Advisors,
    int ActiveGroups,
    int PendingProposals,
    int PendingReviews,
    int AwaitingPublication,
    IReadOnlyDictionary<string, int> SubmissionCountsByStatus);

public sealed record AcademicSessionDto(
    Guid Id,
    string Name,
    DateOnly StartDate,
    DateOnly EndDate,
    string Status,
    DateTimeOffset CreatedAt,
    int MinGroupSize = 2,
    int MaxGroupSize = 4,
    DateOnly? EvaluationStartDate = null,
    DateOnly? EvaluationEndDate = null);

public sealed record CreateAcademicSessionRequest(
    string Name,
    DateOnly StartDate,
    DateOnly EndDate,
    string? Status = null,
    int MinGroupSize = 2,
    int MaxGroupSize = 4,
    DateOnly? EvaluationStartDate = null,
    DateOnly? EvaluationEndDate = null);

public sealed record UpdateAcademicSessionRulesRequest(
    string Status,
    int MinGroupSize,
    int MaxGroupSize,
    DateOnly? EvaluationStartDate,
    DateOnly? EvaluationEndDate);

public sealed record UpdateStudentRequest(
    string FullName,
    string RegistrationNumber,
    string Department,
    bool IsActive,
    string? NewPassword = null);

public sealed record UpdateAdvisorRequest(
    string FullName,
    string Department,
    string Designation,
    bool IsActive,
    string? NewPassword = null);
