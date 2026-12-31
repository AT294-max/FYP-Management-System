using System.Data;
using System.Security.Claims;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Dtos;
using FYPManagementSystem.Api.Models.Groups;
using FYPManagementSystem.Api.Models.Projects;
using FYPManagementSystem.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api/student/groups")]
[Authorize(Policy = StudentAuthorization.PolicyName)]
public sealed class StudentGroupsController : ControllerBase
{
    private readonly ApplicationDbContext _dbContext;
    private readonly NotificationService _notifications;

    public StudentGroupsController(ApplicationDbContext dbContext, NotificationService notifications)
    {
        _dbContext = dbContext;
        _notifications = notifications;
    }

    [HttpGet("me")]
    public async Task<ActionResult<IReadOnlyList<GroupWorkflowDto>>> GetMyGroups(CancellationToken cancellationToken)
    {
        var studentId = await ResolveStudentId(cancellationToken);
        if (!studentId.HasValue) return Forbid();

        var membershipGroupIds = await _dbContext.GroupMembers
            .AsNoTracking()
            .Where(member => member.StudentId == studentId.Value && member.Status != "Removed")
            .Select(member => member.GroupId)
            .Distinct()
            .ToArrayAsync(cancellationToken);
        var currentUserId = await GetUserIdForStudent(studentId.Value, cancellationToken);
        var createdGroupIds = await _dbContext.FypGroups
            .AsNoTracking()
            .Where(fypGroup => fypGroup.CreatedByUserId == currentUserId)
            .Select(fypGroup => fypGroup.Id)
            .ToArrayAsync(cancellationToken);
        var groupIds = membershipGroupIds.Concat(createdGroupIds).Distinct().ToArray();

        var rows = await (
            from fypGroup in _dbContext.FypGroups.AsNoTracking()
            join session in _dbContext.AcademicSessions.AsNoTracking() on fypGroup.AcademicSessionId equals session.Id
            join projectRow in _dbContext.Projects.AsNoTracking() on fypGroup.Id equals projectRow.GroupId into projectRows
            from project in projectRows.DefaultIfEmpty()
            where groupIds.Contains(fypGroup.Id)
            orderby fypGroup.CreatedAt descending, fypGroup.Id
            select new
            {
                Group = fypGroup,
                SessionName = session.Name,
                ProjectTitle = project == null ? null : project.Title,
                ProjectDescription = project == null ? null : project.Description,
                ProjectObjectives = project == null ? null : project.Objectives
            }).ToListAsync(cancellationToken);

        var membersByGroup = await LoadMembers(groupIds, cancellationToken);
        var advisorsByGroup = await LoadActiveAdvisors(groupIds, cancellationToken);
        var response = rows.Select(row =>
        {
            var hasAdvisor = advisorsByGroup.TryGetValue(row.Group.Id, out var assigned);
            return new GroupWorkflowDto(
                row.Group.Id,
                row.Group.AcademicSessionId,
                row.SessionName,
                row.Group.FormationMethod,
                row.Group.Status,
                row.Group.CreatedAt,
                row.Group.ApprovedAt,
                row.ProjectTitle,
                row.ProjectDescription,
                row.ProjectObjectives,
                membersByGroup.GetValueOrDefault(row.Group.Id) ?? [],
                hasAdvisor ? assigned.AdvisorId : null,
                hasAdvisor ? assigned.AdvisorName : null);
        }).ToList();

        return Ok(response);
    }

    [HttpPost("proposals")]
    public async Task<ActionResult<GroupWorkflowDto>> SubmitProposal(
        [FromBody] CreateStudentGroupProposalRequest request,
        CancellationToken cancellationToken)
    {
        var studentId = await ResolveStudentId(cancellationToken);
        if (!studentId.HasValue) return Forbid();
        if (!IsValidProjectFields(request.ProjectTitle, request.Description, request.Objectives))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid project fields",
                Detail = "Project title must be 1–200 characters; description and objectives must not exceed 2000 characters.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var registrationNumbers = request.MemberRegistrationNumbers ?? [];

        var normalizedRegistrationNumbers = registrationNumbers
            .Select(value => value?.Trim() ?? string.Empty)
            .ToArray();
        if (normalizedRegistrationNumbers.Any(string.IsNullOrWhiteSpace) ||
            normalizedRegistrationNumbers.Distinct(StringComparer.OrdinalIgnoreCase).Count() != normalizedRegistrationNumbers.Length)
        {
            return BadRequest(new ProblemDetails { Title = "Duplicate or invalid registration numbers", Status = StatusCodes.Status400BadRequest });
        }

        var now = DateTimeOffset.UtcNow;
        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken)
            : null;
        var student = await _dbContext.Students
            .AsNoTracking()
            .Where(item => item.Id == studentId.Value)
            .Select(item => new { item.Id, item.UserId })
            .FirstOrDefaultAsync(cancellationToken);
        if (student is null) return Forbid();

        var session = await _dbContext.AcademicSessions
            .AsNoTracking()
            .Where(item => item.Status == "Active")
            .OrderByDescending(item => item.StartDate)
            .ThenBy(item => item.Id)
            .FirstOrDefaultAsync(cancellationToken);
        if (session is null) return Conflict(new ProblemDetails { Title = "No active academic session is configured", Status = StatusCodes.Status409Conflict });

        var totalGroupSize = 1 + normalizedRegistrationNumbers.Length;
        if (totalGroupSize < session.MinGroupSize || totalGroupSize > session.MaxGroupSize)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid group size",
                Detail = $"A proposal in {session.Name} requires {session.MinGroupSize}–{session.MaxGroupSize} total members (including you).",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var studentHasGroup = await _dbContext.GroupMembers
            .AsNoTracking()
            .AnyAsync(member => member.StudentId == studentId.Value && member.AcademicSessionId == session.Id && member.Status == "Active", cancellationToken);
        if (studentHasGroup) return Conflict(new ProblemDetails { Title = "You already belong to an active group in this session", Status = StatusCodes.Status409Conflict });

        var hasPendingMembership = await _dbContext.GroupMembers.AsNoTracking()
            .AnyAsync(member => member.StudentId == studentId.Value && member.AcademicSessionId == session.Id && member.Status == "Pending", cancellationToken);
        if (hasPendingMembership) return Conflict(new ProblemDetails { Title = "You already have a pending group membership", Status = StatusCodes.Status409Conflict });

        var normalizedUpper = normalizedRegistrationNumbers.Select(n => n.ToUpperInvariant()).ToArray();
        var teammates = await _dbContext.Students
            .AsNoTracking()
            .Where(item => normalizedUpper.Contains(item.RegistrationNumber.ToUpper()))
            .Select(item => new { item.Id, item.RegistrationNumber, item.User.IsActive, item.User.Role })
            .ToListAsync(cancellationToken);
        if (teammates.Count != normalizedRegistrationNumbers.Length || teammates.Any(item => !item.IsActive || item.Role != "student"))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid teammate",
                Detail = "Each registration number must belong to an active student.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var teammateIds = teammates.Select(item => item.Id).ToArray();
        if (teammateIds.Contains(studentId.Value)) return BadRequest(new ProblemDetails { Title = "You cannot add yourself as a teammate", Status = StatusCodes.Status400BadRequest });

        var anyTeammateAssigned = await _dbContext.GroupMembers
            .AsNoTracking()
            .AnyAsync(member => teammateIds.Contains(member.StudentId) && member.AcademicSessionId == session.Id &&
                (member.Status == "Active" || member.Status == "Pending"), cancellationToken);
        if (anyTeammateAssigned) return Conflict(new ProblemDetails { Title = "A teammate already belongs to a group in this session", Status = StatusCodes.Status409Conflict });

        var group = new FypGroup
        {
            Id = Guid.NewGuid(),
            AcademicSessionId = session.Id,
            FormationMethod = "StudentProposal",
            Status = "Pending",
            CreatedByUserId = student.UserId,
            CreatedAt = now
        };
        _dbContext.FypGroups.Add(group);
        _dbContext.Projects.Add(new Project
        {
            Id = Guid.NewGuid(),
            GroupId = group.Id,
            Title = request.ProjectTitle.Trim(),
            Description = request.Description?.Trim(),
            Objectives = request.Objectives?.Trim(),
            Status = "Proposed",
            CreatedAt = now
        });
        _dbContext.GroupMembers.AddRange(new[] { studentId.Value }.Concat(teammateIds).Select(memberStudentId => new GroupMember
        {
            Id = Guid.NewGuid(),
            GroupId = group.Id,
            StudentId = memberStudentId,
            AcademicSessionId = session.Id,
            Status = "Pending",
            JoinedAt = now
        }));

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction is not null) await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new ProblemDetails { Title = "Proposal conflicts with existing group membership", Status = StatusCodes.Status409Conflict });
        }

        return CreatedAtAction(nameof(GetMyGroups), new { }, await GetGroupDto(group.Id, cancellationToken));
    }

    [HttpPost("{groupId:guid}/members")]
    public async Task<ActionResult<GroupWorkflowDto>> AddMember(
        Guid groupId,
        [FromBody] AddProposalMemberRequest request,
        CancellationToken cancellationToken)
    {
        var studentId = await ResolveStudentId(cancellationToken);
        if (!studentId.HasValue) return Forbid();
        var registrationNumber = request.RegistrationNumber?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(registrationNumber) || registrationNumber.Length > 50)
        {
            return BadRequest(new ProblemDetails { Title = "Invalid registration number", Status = StatusCodes.Status400BadRequest });
        }

        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken)
            : null;

        var group = await _dbContext.FypGroups.FirstOrDefaultAsync(item => item.Id == groupId, cancellationToken);
        if (group is null) return NotFound();
        var isOwner = await _dbContext.GroupMembers.AnyAsync(member =>
            member.GroupId == groupId && member.StudentId == studentId.Value && member.Status == "Pending", cancellationToken);
        if (!isOwner || group.CreatedByUserId != await GetUserIdForStudent(studentId.Value, cancellationToken)) return Forbid();
        if (group.FormationMethod != "StudentProposal" || group.Status != "Pending")
        {
            return Conflict(new ProblemDetails { Title = "Members can only be added to your pending proposal", Status = StatusCodes.Status409Conflict });
        }

        var session = await _dbContext.AcademicSessions.AsNoTracking().FirstOrDefaultAsync(s => s.Id == group.AcademicSessionId, cancellationToken);
        var maxMembers = session?.MaxGroupSize ?? 4;
        var currentMembers = await _dbContext.GroupMembers.CountAsync(member => member.GroupId == groupId && member.Status == "Pending", cancellationToken);
        if (currentMembers >= maxMembers) return Conflict(new ProblemDetails { Title = $"The proposal already has the maximum of {maxMembers} members", Status = StatusCodes.Status409Conflict });

        var regUpper = registrationNumber.ToUpperInvariant();
        var teammate = await _dbContext.Students
            .Where(item => item.RegistrationNumber.ToUpper() == regUpper)
            .Select(item => new { item.Id, item.User.IsActive, item.User.Role })
            .FirstOrDefaultAsync(cancellationToken);
        if (teammate is null || !teammate.IsActive || teammate.Role != "student") return NotFound(new ProblemDetails { Title = "Active student not found", Status = StatusCodes.Status404NotFound });
        if (teammate.Id == studentId.Value) return BadRequest(new ProblemDetails { Title = "You cannot add yourself as a teammate", Status = StatusCodes.Status400BadRequest });

        var alreadyMember = await _dbContext.GroupMembers.AnyAsync(member => member.GroupId == groupId && member.StudentId == teammate.Id && member.Status != "Removed", cancellationToken);
        if (alreadyMember) return Conflict(new ProblemDetails { Title = "Student is already a proposal member", Status = StatusCodes.Status409Conflict });

        var belongsToGroup = await _dbContext.GroupMembers.AnyAsync(member => member.StudentId == teammate.Id && member.AcademicSessionId == group.AcademicSessionId &&
            (member.Status == "Active" || member.Status == "Pending"), cancellationToken);
        if (belongsToGroup) return Conflict(new ProblemDetails { Title = "Student already has a group membership in this session", Status = StatusCodes.Status409Conflict });

        _dbContext.GroupMembers.Add(new GroupMember
        {
            Id = Guid.NewGuid(),
            GroupId = groupId,
            StudentId = teammate.Id,
            AcademicSessionId = group.AcademicSessionId,
            Status = "Pending",
            JoinedAt = DateTimeOffset.UtcNow
        });
        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction is not null) await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new ProblemDetails { Title = "Student membership conflicts with an existing group", Status = StatusCodes.Status409Conflict });
        }

        return Ok(await GetGroupDto(groupId, cancellationToken));
    }

    [HttpDelete("{groupId:guid}/members/{memberStudentId:guid}")]
    public async Task<IActionResult> RemoveMember(Guid groupId, Guid memberStudentId, CancellationToken cancellationToken)
    {
        var studentId = await ResolveStudentId(cancellationToken);
        if (!studentId.HasValue) return Forbid();
        var group = await _dbContext.FypGroups.FirstOrDefaultAsync(item => item.Id == groupId, cancellationToken);
        if (group is null) return NotFound();
        var isOwner = await _dbContext.GroupMembers.AnyAsync(member => member.GroupId == groupId && member.StudentId == studentId.Value && member.Status == "Pending", cancellationToken);
        if (!isOwner || group.CreatedByUserId != await GetUserIdForStudent(studentId.Value, cancellationToken)) return Forbid();
        if (group.FormationMethod != "StudentProposal" || group.Status != "Pending")
        {
            return Conflict(new ProblemDetails { Title = "Members can only be removed from your pending proposal", Status = StatusCodes.Status409Conflict });
        }
        if (memberStudentId == studentId.Value) return BadRequest(new ProblemDetails { Title = "Proposal owner cannot remove themselves", Status = StatusCodes.Status400BadRequest });

        var member = await _dbContext.GroupMembers.FirstOrDefaultAsync(item => item.GroupId == groupId && item.StudentId == memberStudentId && item.Status == "Pending", cancellationToken);
        if (member is null) return NotFound();
        member.Status = "Removed";
        member.RemovedAt = DateTimeOffset.UtcNow;
        await _dbContext.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    private async Task<Guid?> ResolveStudentId(CancellationToken cancellationToken)
    {
        var subject = User.FindFirst("sub")?.Value ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!Guid.TryParse(subject, out var userId)) return null;
        return await _dbContext.Students
            .AsNoTracking()
            .Where(student => student.UserId == userId && student.User.IsActive && student.User.Role == "student")
            .Select(student => (Guid?)student.Id)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private async Task<Guid> GetUserIdForStudent(Guid studentId, CancellationToken cancellationToken)
    {
        return await _dbContext.Students.AsNoTracking()
            .Where(student => student.Id == studentId)
            .Select(student => student.UserId)
            .FirstAsync(cancellationToken);
    }

    private async Task<GroupWorkflowDto?> GetGroupDto(Guid groupId, CancellationToken cancellationToken)
    {
        var row = await (
            from fypGroup in _dbContext.FypGroups.AsNoTracking()
            join session in _dbContext.AcademicSessions.AsNoTracking() on fypGroup.AcademicSessionId equals session.Id
            join projectRow in _dbContext.Projects.AsNoTracking() on fypGroup.Id equals projectRow.GroupId into projectRows
            from project in projectRows.DefaultIfEmpty()
            where fypGroup.Id == groupId
            select new
            {
                Group = fypGroup,
                SessionName = session.Name,
                ProjectTitle = project == null ? null : project.Title,
                ProjectDescription = project == null ? null : project.Description,
                ProjectObjectives = project == null ? null : project.Objectives
            }).FirstOrDefaultAsync(cancellationToken);
        if (row is null) return null;
        var membersByGroup = await LoadMembers([groupId], cancellationToken);
        var advisorsByGroup = await LoadActiveAdvisors([groupId], cancellationToken);
        var hasAdvisor = advisorsByGroup.TryGetValue(groupId, out var assigned);
        return new GroupWorkflowDto(row.Group.Id, row.Group.AcademicSessionId, row.SessionName,
            row.Group.FormationMethod, row.Group.Status, row.Group.CreatedAt, row.Group.ApprovedAt,
            row.ProjectTitle, row.ProjectDescription, row.ProjectObjectives,
            membersByGroup.GetValueOrDefault(groupId) ?? [],
            hasAdvisor ? assigned.AdvisorId : null,
            hasAdvisor ? assigned.AdvisorName : null);
    }

    private async Task<Dictionary<Guid, List<GroupMemberDto>>> LoadMembers(Guid[] groupIds, CancellationToken cancellationToken)
    {
        if (groupIds.Length == 0) return [];
        var rows = await (
            from member in _dbContext.GroupMembers.AsNoTracking()
            join student in _dbContext.Students.AsNoTracking() on member.StudentId equals student.Id
            join user in _dbContext.Users.AsNoTracking() on student.UserId equals user.Id
            where groupIds.Contains(member.GroupId)
            orderby member.JoinedAt, student.RegistrationNumber
            select new
            {
                member.GroupId,
                Dto = new GroupMemberDto(student.Id, student.RegistrationNumber, user.FullName, user.Email, member.Status)
            }).ToListAsync(cancellationToken);
        return rows
            .GroupBy(row => row.GroupId)
            .ToDictionary(group => group.Key, group => group.Select(row => row.Dto).ToList());
    }

    private async Task<Dictionary<Guid, (Guid AdvisorId, string AdvisorName)>> LoadActiveAdvisors(Guid[] groupIds, CancellationToken cancellationToken)
    {
        if (groupIds.Length == 0) return [];
        var rows = await (
            from assignment in _dbContext.AdvisorAssignments.AsNoTracking()
            join advisor in _dbContext.Advisors.AsNoTracking() on assignment.AdvisorId equals advisor.Id
            join user in _dbContext.Users.AsNoTracking() on advisor.UserId equals user.Id
            where groupIds.Contains(assignment.GroupId) && assignment.EndedAt == null
            select new { assignment.GroupId, AdvisorId = advisor.Id, AdvisorName = user.FullName }
        ).ToListAsync(cancellationToken);

        return rows.ToDictionary(row => row.GroupId, row => (row.AdvisorId, row.AdvisorName));
    }

    private static bool IsValidProjectFields(string? title, string? description, string? objectives)
    {
        return !string.IsNullOrWhiteSpace(title) && title.Trim().Length <= 200 &&
               (description?.Length ?? 0) <= 2000 && (objectives?.Length ?? 0) <= 2000;
    }
}
