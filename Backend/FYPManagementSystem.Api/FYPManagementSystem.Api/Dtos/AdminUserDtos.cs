namespace FYPManagementSystem.Api.Dtos;

public sealed record AdminUserListItemDto(
    Guid UserId,
    Guid? StudentId,
    Guid? AdvisorId,
    string FullName,
    string Email,
    string Role,
    bool IsActive,
    string? RegistrationNumber,
    string? Department,
    string? Designation,
    DateTimeOffset CreatedAt,
    DateTimeOffset? UpdatedAt);

public sealed record AdminUserAssociatedRecordsDto(
    int GroupMembershipsCount,
    int CreatedGroupsCount,
    int ActiveAdvisorAssignmentsCount,
    int TotalAdvisorAssignmentsCount,
    int SubmissionsCount,
    int ReviewsCount,
    int EvaluationsCount,
    int InvitationsCount,
    int OtherAcademicRecordsCount);

public sealed record AdminUserDetailDto(
    Guid UserId,
    Guid? StudentId,
    Guid? AdvisorId,
    string FullName,
    string Email,
    string Role,
    bool IsActive,
    string? RegistrationNumber,
    string? Department,
    string? Designation,
    DateTimeOffset CreatedAt,
    DateTimeOffset? UpdatedAt,
    AdminUserAssociatedRecordsDto AssociatedRecords,
    bool CanPermanentlyDelete,
    string? DeleteRestrictionReason);

public sealed record UpdateUserStatusRequest(bool IsActive);

public sealed record PasswordResetInitiatedDto(
    Guid UserId,
    string Email,
    string Message,
    DateTimeOffset InitiatedAt);
