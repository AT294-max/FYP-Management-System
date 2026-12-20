namespace FYPManagementSystem.Api.Dtos;

public sealed record GroupMemberDto(
    Guid StudentId,
    string RegistrationNumber,
    string FullName,
    string Email,
    string Status);

public sealed record GroupWorkflowDto(
    Guid Id,
    Guid AcademicSessionId,
    string AcademicSessionName,
    string FormationMethod,
    string Status,
    DateTimeOffset CreatedAt,
    DateTimeOffset? ApprovedAt,
    string? ProjectTitle,
    string? ProjectDescription,
    string? ProjectObjectives,
    IReadOnlyList<GroupMemberDto> Members,
    Guid? AdvisorId = null,
    string? AdvisorName = null);

public sealed record CreateAdminGroupRequest(
    Guid AcademicSessionId,
    IReadOnlyList<Guid> StudentIds,
    Guid? AdvisorId = null,
    string? ProjectTitle = null,
    string? ProjectDescription = null,
    string? ProjectObjectives = null);

public sealed record CreateStudentGroupProposalRequest(
    string ProjectTitle,
    string? Description,
    string? Objectives,
    IReadOnlyList<string> MemberRegistrationNumbers);

public sealed record AddProposalMemberRequest(string RegistrationNumber);

public sealed record ReviewGroupProposalRequest(string Decision);
