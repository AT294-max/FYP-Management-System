using System.Data;
using System.Security.Claims;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Dtos;
using FYPManagementSystem.Api.Models.Audit;
using FYPManagementSystem.Api.Models.Groups;
using FYPManagementSystem.Api.Models.Projects;
using FYPManagementSystem.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api/admin/groups")]
[Authorize(Policy = AdminAuthorization.PolicyName)]
public sealed class AdminGroupsController : ControllerBase
{
    private const int DefaultPageSize = 20;
    private const int MaximumPageSize = 100;
    private readonly ApplicationDbContext _dbContext;
    private readonly NotificationService _notifications;

    public AdminGroupsController(ApplicationDbContext dbContext, NotificationService notifications)
    {
        _dbContext = dbContext;
        _notifications = notifications;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResponse<GroupWorkflowDto>>> GetGroups(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = DefaultPageSize,
        [FromQuery] Guid? academicSessionId = null,
        [FromQuery] string? status = null,
        [FromQuery] string? formationMethod = null,
        [FromQuery] string? search = null,
        CancellationToken cancellationToken = default)
    {
        if (!ValidatePaging(page, pageSize, out var validationError)) return validationError!;
        if (status?.Length > 30 || formationMethod?.Length > 50 || search?.Length > 200)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid filter",
                Detail = "Status must be 30 characters or fewer, group type 50 characters or fewer, and search text 200 characters or fewer.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var query = from fypGroup in _dbContext.FypGroups.AsNoTracking()
                    join session in _dbContext.AcademicSessions.AsNoTracking()
                        on fypGroup.AcademicSessionId equals session.Id
                    join projectRow in _dbContext.Projects.AsNoTracking()
                        on fypGroup.Id equals projectRow.GroupId into projectRows
                    from project in projectRows.DefaultIfEmpty()
                    select new
                    {
                        Group = fypGroup,
                        SessionName = session.Name,
                        ProjectTitle = project == null ? null : project.Title,
                        ProjectDescription = project == null ? null : project.Description,
                        ProjectObjectives = project == null ? null : project.Objectives
                    };

        if (academicSessionId.HasValue)
        {
            query = query.Where(row => row.Group.AcademicSessionId == academicSessionId.Value);
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            var statusFilter = status.Trim();
            query = query.Where(row => row.Group.Status == statusFilter);
        }

        if (!string.IsNullOrWhiteSpace(formationMethod))
        {
            var formationFilter = formationMethod.Trim();
            query = query.Where(row => row.Group.FormationMethod == formationFilter);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var pattern = $"%{EscapeLikePattern(search.Trim())}%";
            query = query.Where(row =>
                EF.Functions.ILike(row.Group.FormationMethod, pattern, "\\") ||
                EF.Functions.ILike(row.SessionName, pattern, "\\") ||
                (row.ProjectTitle != null && EF.Functions.ILike(row.ProjectTitle, pattern, "\\")));
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var rows = await query
            .OrderByDescending(row => row.Group.CreatedAt)
            .ThenBy(row => row.Group.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        var groupIds = rows.Select(row => row.Group.Id).ToArray();
        var membersByGroup = await LoadMembers(groupIds, cancellationToken);
        var advisorsByGroup = await LoadActiveAdvisors(groupIds, cancellationToken);

        var items = rows.Select(row =>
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

        return Ok(CreatePage(items, page, pageSize, totalCount));
    }

    [HttpGet("proposals")]
    public Task<ActionResult<PagedResponse<GroupWorkflowDto>>> GetPendingProposals(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = DefaultPageSize,
        CancellationToken cancellationToken = default)
    {
        return GetGroups(page, pageSize, status: "Pending", formationMethod: "StudentProposal", cancellationToken: cancellationToken);
    }

    [HttpPost]
    public async Task<ActionResult<GroupWorkflowDto>> CreateGroup(
        [FromBody] CreateAdminGroupRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var adminUserId)) return Unauthorized();
        if (request.StudentIds is null || request.StudentIds.Distinct().Count() != request.StudentIds.Count)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid group members",
                Detail = "Choose each student only once.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        if (!HasValidProjectFields(request.ProjectTitle, request.ProjectDescription, request.ProjectObjectives))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid project fields",
                Detail = "Project title must be 1–200 characters; description and objectives must not exceed 2000 characters.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken)
            : null;
        var session = await _dbContext.AcademicSessions
            .AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == request.AcademicSessionId, cancellationToken);
        if (session is null) return NotFound(new ProblemDetails { Title = "Academic session not found", Status = StatusCodes.Status404NotFound });

        if (request.StudentIds.Count < session.MinGroupSize || request.StudentIds.Count > session.MaxGroupSize)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid group size",
                Detail = $"Groups in {session.Name} must contain {session.MinGroupSize}–{session.MaxGroupSize} distinct students.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var students = await _dbContext.Students
            .AsNoTracking()
            .Where(student => request.StudentIds.Contains(student.Id))
            .Select(student => new { student.Id, student.UserId, student.User.IsActive, student.User.Role })
            .ToListAsync(cancellationToken);
        if (students.Count != request.StudentIds.Count || students.Any(student => !student.IsActive || student.Role != "student"))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid group members",
                Detail = "Every selected student must have an active student profile.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var alreadyAssigned = await _dbContext.GroupMembers
            .AsNoTracking()
            .AnyAsync(member => request.StudentIds.Contains(member.StudentId) &&
                                member.AcademicSessionId == request.AcademicSessionId &&
                                (member.Status == "Active" || member.Status == "Pending"), cancellationToken);
        if (alreadyAssigned) return Conflict(new ProblemDetails { Title = "Student already has a group membership in this session", Status = StatusCodes.Status409Conflict });

        if (request.AdvisorId.HasValue && !await IsActiveAdvisor(request.AdvisorId.Value, cancellationToken))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid advisor",
                Detail = "The selected advisor must have an active advisor profile.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var group = new FypGroup
        {
            Id = Guid.NewGuid(),
            AcademicSessionId = session.Id,
            FormationMethod = "AdminCreated",
            Status = "Active",
            CreatedByUserId = adminUserId,
            CreatedAt = DateTimeOffset.UtcNow
        };
        _dbContext.FypGroups.Add(group);

        var now = DateTimeOffset.UtcNow;
        _dbContext.GroupMembers.AddRange(students.Select(student => new GroupMember
        {
            Id = Guid.NewGuid(),
            GroupId = group.Id,
            StudentId = student.Id,
            AcademicSessionId = session.Id,
            Status = "Active",
            JoinedAt = now
        }));

        if (!string.IsNullOrWhiteSpace(request.ProjectTitle))
        {
            _dbContext.Projects.Add(new Project
            {
                Id = Guid.NewGuid(),
                GroupId = group.Id,
                Title = request.ProjectTitle.Trim(),
                Description = request.ProjectDescription?.Trim(),
                Objectives = request.ProjectObjectives?.Trim(),
                Status = "Proposed",
                CreatedAt = now
            });
        }

        if (request.AdvisorId.HasValue)
        {
            _dbContext.AdvisorAssignments.Add(new AdvisorAssignment
            {
                Id = Guid.NewGuid(),
                GroupId = group.Id,
                AdvisorId = request.AdvisorId.Value,
                AssignedByUserId = adminUserId,
                AssignedAt = now
            });
        }

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = adminUserId,
            Action = "Created group",
            EntityType = "FypGroup",
            EntityId = group.Id,
            Details = $"Group created by an administrator in {session.Name} with {students.Count} members.",
            CreatedAt = now
        });

        await _notifications.EnqueueUniqueAsync(
            students.Select(s => s.UserId),
            "Added to FYP group",
            $"You were added to an active FYP group for {session.Name}.",
            "success",
            cancellationToken);

        if (request.AdvisorId.HasValue)
        {
            var advisorUserId = await _dbContext.Advisors.AsNoTracking()
                .Where(a => a.Id == request.AdvisorId.Value)
                .Select(a => a.UserId)
                .FirstOrDefaultAsync(cancellationToken);
            if (advisorUserId != Guid.Empty)
            {
                await _notifications.EnqueueUniqueAsync(
                    [advisorUserId],
                    "New group assigned",
                    $"You have been assigned to supervise a group in {session.Name}.",
                    "info",
                    cancellationToken);
            }
        }

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction is not null) await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Group conflicts with another group",
                Detail = "A selected student or advisor assignment conflicts with another group.",
                Status = StatusCodes.Status409Conflict
            });
        }

        var created = await GetGroupDto(group.Id, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [HttpPatch("{groupId:guid}/archive")]
    public async Task<IActionResult> ArchiveGroup(Guid groupId, CancellationToken cancellationToken)
    {
        var group = await _dbContext.FypGroups.FirstOrDefaultAsync(item => item.Id == groupId, cancellationToken);
        if (group is null) return NotFound();
        if (group.Status == "Archived") return Conflict(new ProblemDetails { Title = "Group is already archived", Status = StatusCodes.Status409Conflict });

        var now = DateTimeOffset.UtcNow;
        group.Status = "Archived";
        var members = await _dbContext.GroupMembers
            .Where(member => member.GroupId == groupId && member.Status != "Removed")
            .ToListAsync(cancellationToken);
        foreach (var member in members)
        {
            member.Status = "Removed";
            member.RemovedAt = now;
        }

        var assignments = await _dbContext.AdvisorAssignments
            .Where(assignment => assignment.GroupId == groupId && assignment.EndedAt == null)
            .ToListAsync(cancellationToken);
        foreach (var assignment in assignments) assignment.EndedAt = now;

        if (TryGetCurrentUserId(out var adminUserId))
        {
            _dbContext.AuditLogs.Add(new AuditLog
            {
                Id = Guid.NewGuid(),
                ActorUserId = adminUserId,
                Action = "Archived group",
                EntityType = "FypGroup",
                EntityId = group.Id,
                Details = "Group archived; memberships and advisor assignments closed.",
                CreatedAt = now
            });
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    [HttpPut("{groupId:guid}/advisor")]
    public async Task<IActionResult> AssignAdvisor(
        Guid groupId,
        [FromBody] Guid advisorId,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var adminUserId)) return Unauthorized();
        var group = await (
            from fypGroup in _dbContext.FypGroups.AsNoTracking()
            join session in _dbContext.AcademicSessions.AsNoTracking() on fypGroup.AcademicSessionId equals session.Id
            join project in _dbContext.Projects.AsNoTracking() on fypGroup.Id equals project.GroupId into projects
            from project in projects.DefaultIfEmpty()
            where fypGroup.Id == groupId
            select new
            {
                fypGroup.Id,
                fypGroup.Status,
                SessionName = session.Name,
                ProjectTitle = project == null ? null : project.Title
            }
        ).FirstOrDefaultAsync(cancellationToken);
        if (group is null) return NotFound();
        if (group.Status != "Active") return Conflict(new ProblemDetails { Title = "Only active groups can be assigned", Status = StatusCodes.Status409Conflict });
        var advisor = await (
            from advisorRow in _dbContext.Advisors.AsNoTracking()
            join user in _dbContext.Users.AsNoTracking() on advisorRow.UserId equals user.Id
            where advisorRow.Id == advisorId && user.IsActive && user.Role == "advisor"
            select new { advisorRow.Id, advisorRow.UserId, user.FullName }
        ).FirstOrDefaultAsync(cancellationToken);
        if (advisor is null)
        {
            return BadRequest(new ProblemDetails { Title = "Invalid advisor", Detail = "The selected advisor must have an active advisor profile.", Status = StatusCodes.Status400BadRequest });
        }

        var existing = await _dbContext.AdvisorAssignments
            .FirstOrDefaultAsync(assignment => assignment.GroupId == groupId && assignment.EndedAt == null, cancellationToken);
        if (existing?.AdvisorId == advisorId)
        {
            return Conflict(new ProblemDetails { Title = "Advisor is already assigned to this group", Status = StatusCodes.Status409Conflict });
        }

        var now = DateTimeOffset.UtcNow;
        var projectLabel = group.ProjectTitle ?? "this FYP group";
        if (existing is not null) existing.EndedAt = now;
        _dbContext.AdvisorAssignments.Add(new AdvisorAssignment
        {
            Id = Guid.NewGuid(),
            GroupId = groupId,
            AdvisorId = advisorId,
            AssignedByUserId = adminUserId,
            AssignedAt = now
        });

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = adminUserId,
            Action = existing is not null ? "Reassigned advisor" : "Assigned advisor",
            EntityType = "FypGroup",
            EntityId = groupId,
            Details = $"Assigned advisor {advisor.FullName} to {projectLabel} in {group.SessionName}.",
            CreatedAt = now
        });

        var advisorUserId = advisor.UserId;
        var memberUserIds = await _dbContext.GroupMembers.AsNoTracking()
            .Where(m => m.GroupId == groupId && m.Status == "Active")
            .Select(m => m.Student.UserId)
            .ToListAsync(cancellationToken);
        if (advisorUserId != Guid.Empty)
        {
            await _notifications.EnqueueUniqueAsync([advisorUserId], "New group assigned", "An FYP group has been assigned to you.", "info", cancellationToken);
        }
        await _notifications.EnqueueUniqueAsync(memberUserIds, "Advisor assigned", "An advisor has been assigned to your FYP group.", "info", cancellationToken);

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new ProblemDetails { Title = "Advisor assignment conflicts with an existing assignment", Status = StatusCodes.Status409Conflict });
        }

        return NoContent();
    }

    [HttpPost("proposals/{groupId:guid}/review")]
    public async Task<ActionResult<GroupWorkflowDto>> ReviewProposal(
        Guid groupId,
        [FromBody] ReviewGroupProposalRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var adminUserId)) return Unauthorized();
        var decision = request.Decision?.Trim().ToLowerInvariant() ?? string.Empty;
        if (decision is not ("approved" or "rejected"))
        {
            return BadRequest(new ProblemDetails { Title = "Invalid decision", Detail = "Decision must be approved or rejected.", Status = StatusCodes.Status400BadRequest });
        }

        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken)
            : null;

        var group = await _dbContext.FypGroups
            .FirstOrDefaultAsync(item => item.Id == groupId && item.FormationMethod == "StudentProposal", cancellationToken);
        if (group is null) return NotFound();
        if (group.Status != "Pending") return Conflict(new ProblemDetails { Title = "Proposal is no longer pending review", Status = StatusCodes.Status409Conflict });

        var members = await _dbContext.GroupMembers
            .Where(member => member.GroupId == groupId && member.Status == "Pending")
            .ToListAsync(cancellationToken);
        var session = await _dbContext.AcademicSessions.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == group.AcademicSessionId, cancellationToken);
        var minSize = session?.MinGroupSize ?? 2;
        var maxSize = session?.MaxGroupSize ?? 4;
        if (members.Count < minSize || members.Count > maxSize)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Proposal has an invalid member count",
                Detail = $"Proposals in this session require {minSize}–{maxSize} members.",
                Status = StatusCodes.Status409Conflict
            });
        }

        var now = DateTimeOffset.UtcNow;
        if (decision == "approved")
        {
            var studentIds = members.Select(member => member.StudentId).ToArray();
            var alreadyActive = await _dbContext.GroupMembers
                .AsNoTracking()
                .AnyAsync(member => member.GroupId != groupId && studentIds.Contains(member.StudentId) &&
                                    member.AcademicSessionId == group.AcademicSessionId &&
                                    (member.Status == "Active" || member.Status == "Pending"), cancellationToken);
            if (alreadyActive) return Conflict(new ProblemDetails { Title = "A proposal member already has an active group in this session", Status = StatusCodes.Status409Conflict });

            group.Status = "Active";
            group.ApprovedAt = now;
            group.ApprovedByUserId = adminUserId;
            foreach (var member in members) member.Status = "Active";
        }
        else
        {
            group.Status = "Rejected";
            foreach (var member in members)
            {
                member.Status = "Removed";
                member.RemovedAt = now;
            }
        }

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = adminUserId,
            Action = decision == "approved" ? "Approved group proposal" : "Rejected group proposal",
            EntityType = "FypGroup",
            EntityId = group.Id,
            Details = "Project proposal review completed.",
            CreatedAt = now
        });

        var proposalMemberIds = members.Select(m => m.StudentId).ToArray();
        var proposalUserIds = await _dbContext.Students.AsNoTracking()
            .Where(s => proposalMemberIds.Contains(s.Id))
            .Select(s => s.UserId)
            .ToListAsync(cancellationToken);
        await _notifications.EnqueueUniqueAsync(
            proposalUserIds,
            decision == "approved" ? "Group proposal approved" : "Group proposal rejected",
            decision == "approved"
                ? "Your student group proposal was approved and is now active."
                : "Your student group proposal was not approved.",
            decision == "approved" ? "success" : "warning",
            cancellationToken);

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction is not null) await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new ProblemDetails { Title = "Proposal review conflicts with existing group membership", Status = StatusCodes.Status409Conflict });
        }

        return Ok(await GetGroupDto(groupId, cancellationToken));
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
                StudentId = student.Id,
                student.RegistrationNumber,
                user.FullName,
                user.Email,
                member.Status
            }).ToListAsync(cancellationToken);

        return rows.GroupBy(row => row.GroupId).ToDictionary(
            group => group.Key,
            group => group.Select(row => new GroupMemberDto(row.StudentId, row.RegistrationNumber, row.FullName, row.Email, row.Status)).ToList());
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

    private async Task<bool> IsActiveAdvisor(Guid advisorId, CancellationToken cancellationToken)
    {
        return await _dbContext.Advisors
            .AsNoTracking()
            .AnyAsync(advisor => advisor.Id == advisorId && advisor.User.IsActive && advisor.User.Role == "advisor", cancellationToken);
    }

    private static bool HasValidProjectFields(string? title, string? description, string? objectives)
    {
        return (string.IsNullOrWhiteSpace(title) || title.Trim().Length <= 200) &&
               (description?.Length ?? 0) <= 2000 &&
               (objectives?.Length ?? 0) <= 2000;
    }

    private static string EscapeLikePattern(string value) =>
        value
            .Replace("\\", "\\\\")
            .Replace("%", "\\%")
            .Replace("_", "\\_");

    private bool TryGetCurrentUserId(out Guid userId)
    {
        var subject = User.FindFirst("sub")?.Value ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return Guid.TryParse(subject, out userId);
    }

    private static bool ValidatePaging(int page, int pageSize, out BadRequestObjectResult? error)
    {
        if (page < 1 || pageSize < 1 || pageSize > MaximumPageSize || (long)(page - 1) * pageSize > int.MaxValue)
        {
            error = new BadRequestObjectResult(new ProblemDetails
            {
                Title = "Invalid pagination",
                Detail = $"Page must be at least 1, and page size must be between 1 and {MaximumPageSize}.",
                Status = StatusCodes.Status400BadRequest
            });
            return false;
        }

        error = null;
        return true;
    }

    private static PagedResponse<T> CreatePage<T>(IReadOnlyList<T> items, int page, int pageSize, int totalCount)
    {
        return new PagedResponse<T>(items, page, pageSize, totalCount, (int)Math.Ceiling(totalCount / (double)pageSize));
    }
}
