namespace FYPManagementSystem.Api.Dtos;

public sealed record ProjectDto(
    Guid Id,
    Guid GroupId,
    string Title,
    string? Description,
    string? Objectives,
    string? Methodology,
    string Status,
    DateTimeOffset CreatedAt,
    DateTimeOffset? UpdatedAt);

public sealed record MilestoneDto(
    Guid Id,
    Guid ProjectId,
    string Title,
    string? Description,
    DateOnly DueDate,
    string Status,
    DateTimeOffset? CompletedAt);

public sealed record CreateSubmissionRequest(
    Guid MilestoneId,
    string Type,
    string? FileName,
    string? ContentType,
    long? FileSizeBytes);

public sealed record SubmissionDto(
    Guid Id,
    Guid ProjectId,
    Guid? MilestoneId,
    Guid SubmittedByUserId,
    string Type,
    int Version,
    string? FileName,
    string? ContentType,
    long? FileSizeBytes,
    string Status,
    DateTimeOffset SubmittedAt,
    IReadOnlyList<ReviewDto> Reviews);

public sealed record ReviewDto(
    Guid Id,
    Guid AdvisorId,
    string Decision,
    string? Comments,
    DateTimeOffset ReviewedAt);

public sealed record ReviewSubmissionRequest(string Decision, string? Comments);

public sealed record EvaluationDto(
    Guid Id,
    Guid ProjectId,
    Guid SubmissionId,
    Guid AdvisorId,
    string Status,
    string? Feedback,
    DateTimeOffset? SubmittedAt,
    DateTimeOffset? PublishedAt,
    IReadOnlyList<EvaluationScoreDto> Scores);

public sealed record EvaluationScoreDto(
    Guid Id,
    Guid RubricCriterionId,
    string CriterionName,
    decimal MaximumMarks,
    decimal AwardedMarks,
    string? Comments);

public sealed record RubricCriterionDto(
    Guid Id,
    string Name,
    string? Description,
    decimal MaximumMarks,
    decimal Weight,
    Guid? AcademicSessionId);

public sealed record EvaluationScoreInputDto(
    Guid RubricCriterionId,
    decimal AwardedMarks,
    string? Comments = null);

public sealed record SubmitEvaluationRequest(
    Guid SubmissionId,
    string? Feedback,
    IReadOnlyList<EvaluationScoreInputDto> Scores,
    bool IsDraft = false);

public sealed record CreateMilestoneRequest(
    Guid ProjectId,
    string Title,
    string? Description,
    DateOnly DueDate);

public sealed record UpdateMilestoneRequest(
    string Title,
    string? Description,
    DateOnly DueDate,
    string Status);

public sealed record CreateAdvisorMilestoneRequest(
    string Title,
    string? Description,
    DateOnly DueDate);

public sealed record UpdateProjectRequest(
    string Title,
    string? Description,
    string? Objectives,
    string? Methodology);

public sealed record CreateRubricCriterionRequest(
    string Name,
    string? Description,
    decimal MaximumMarks,
    decimal Weight = 1);
