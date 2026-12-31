using System.Security.Claims;
using System.Text.RegularExpressions;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Dtos;
using FYPManagementSystem.Api.Models.Academic;
using FYPManagementSystem.Api.Models.Audit;
using FYPManagementSystem.Api.Services.Dsa;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api/admin")]
[Authorize(Policy = AdminAuthorization.PolicyName)]
public sealed class AdminReadController : ControllerBase
{
    private const int DefaultPageSize = 20;
    private const int MaximumPageSize = 100;

    // Audit rows written by older versions stored raw ids, e.g. "Assigned advisor <guid> to group <guid>."
    private static readonly Regex LegacyIdReference = new(
        @"\b(?<kind>advisor|group|project) (?<id>[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12})\b",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    private readonly ApplicationDbContext _dbContext;

    public AdminReadController(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    [HttpGet("dashboard-summary")]
    public async Task<ActionResult<AdminDashboardSummaryDto>> GetDashboardSummary(CancellationToken cancellationToken)
    {
        var activeStudents = await _dbContext.Students
            .AsNoTracking()
            .CountAsync(student => student.User.IsActive && student.User.Role == "student", cancellationToken);

        var advisors = await _dbContext.Advisors
            .AsNoTracking()
            .CountAsync(advisor => advisor.User.IsActive && advisor.User.Role == "advisor", cancellationToken);

        var activeGroups = await _dbContext.FypGroups
            .AsNoTracking()
            .CountAsync(group => group.Status == "Active", cancellationToken);

        var pendingProposals = await _dbContext.FypGroups
            .AsNoTracking()
            .CountAsync(group => group.Status == "Pending" && group.FormationMethod == "StudentProposal", cancellationToken);

        var submissionStatusRows = await _dbContext.Submissions
            .AsNoTracking()
            .GroupBy(submission => submission.Status)
            .Select(group => new { Status = group.Key, Count = group.Count() })
            .ToListAsync(cancellationToken);

        var submissionCountsByStatus = submissionStatusRows.ToDictionary(row => row.Status, row => row.Count);
        var pendingReviews = submissionStatusRows
            .Where(row => row.Status is "Submitted" or "PendingReview" or "pending-review")
            .Sum(row => row.Count);

        var awaitingPublication = await _dbContext.Evaluations
            .AsNoTracking()
            .CountAsync(evaluation => evaluation.Status == "Submitted" || evaluation.Status == "submitted", cancellationToken);

        return Ok(new AdminDashboardSummaryDto(
            activeStudents,
            advisors,
            activeGroups,
            pendingProposals,
            pendingReviews,
            awaitingPublication,
            submissionCountsByStatus));
    }

    [HttpGet("sessions")]
    public async Task<ActionResult<IReadOnlyList<AcademicSessionDto>>> GetAcademicSessions(CancellationToken cancellationToken)
    {
        var sessions = await _dbContext.AcademicSessions
            .AsNoTracking()
            .OrderByDescending(session => session.StartDate)
            .ThenBy(session => session.Name)
            .Select(session => new AcademicSessionDto(
                session.Id,
                session.Name,
                session.StartDate,
                session.EndDate,
                session.Status,
                session.CreatedAt,
                session.MinGroupSize,
                session.MaxGroupSize,
                session.EvaluationStartDate,
                session.EvaluationEndDate))
            .ToListAsync(cancellationToken);

        return Ok(sessions);
    }

    [HttpPost("sessions")]
    public async Task<ActionResult<AcademicSessionDto>> CreateAcademicSession(
        [FromBody] CreateAcademicSessionRequest request,
        CancellationToken cancellationToken)
    {
        var name = request.Name?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(name) || name.Length > 100)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid session name",
                Detail = "Academic session name is required and must not exceed 100 characters.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        if (request.EndDate < request.StartDate)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid date range",
                Detail = "End date must be on or after the start date.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        if (request.MinGroupSize < 1 || request.MaxGroupSize < request.MinGroupSize || request.MaxGroupSize > 10)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid group size limits",
                Detail = "The minimum group size must be at least 1, and the maximum must be between the minimum and 10.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        if (request.EvaluationStartDate.HasValue && request.EvaluationEndDate.HasValue &&
            request.EvaluationEndDate.Value < request.EvaluationStartDate.Value)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid evaluation period",
                Detail = "Evaluation end date must be on or after evaluation start date.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var status = string.IsNullOrWhiteSpace(request.Status) ? "Upcoming" : request.Status.Trim();
        if (status is not ("Active" or "Upcoming" or "Archived"))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid session status",
                Detail = "Choose Active, Upcoming, or Archived.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var duplicateName = await _dbContext.AcademicSessions
            .AsNoTracking()
            .AnyAsync(session => session.Name.ToLower() == name.ToLower(), cancellationToken);
        if (duplicateName)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Academic session already exists",
                Detail = "An academic session with this name already exists.",
                Status = StatusCodes.Status409Conflict
            });
        }

        var now = DateTimeOffset.UtcNow;
        var session = new AcademicSession
        {
            Id = Guid.NewGuid(),
            Name = name,
            StartDate = request.StartDate,
            EndDate = request.EndDate,
            Status = status,
            MinGroupSize = request.MinGroupSize,
            MaxGroupSize = request.MaxGroupSize,
            EvaluationStartDate = request.EvaluationStartDate,
            EvaluationEndDate = request.EvaluationEndDate,
            CreatedAt = now
        };

        _dbContext.AcademicSessions.Add(session);
        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = TryGetCurrentUserId(),
            Action = "Created academic session",
            EntityType = "AcademicSession",
            EntityId = session.Id,
            Details = $"Created academic session {session.Name} ({session.Status}, group size {session.MinGroupSize}-{session.MaxGroupSize}).",
            CreatedAt = now
        });

        await _dbContext.SaveChangesAsync(cancellationToken);

        return StatusCode(
            StatusCodes.Status201Created,
            new AcademicSessionDto(session.Id, session.Name, session.StartDate, session.EndDate, session.Status, session.CreatedAt,
                session.MinGroupSize, session.MaxGroupSize, session.EvaluationStartDate, session.EvaluationEndDate));
    }

    [HttpPut("sessions/{sessionId:guid}/rules")]
    public async Task<ActionResult<AcademicSessionDto>> UpdateSessionRules(
        Guid sessionId,
        [FromBody] UpdateAcademicSessionRulesRequest request,
        CancellationToken cancellationToken)
    {
        var session = await _dbContext.AcademicSessions.FirstOrDefaultAsync(s => s.Id == sessionId, cancellationToken);
        if (session is null) return NotFound();

        var status = request.Status?.Trim() ?? string.Empty;
        if (status is not ("Active" or "Upcoming" or "Archived"))
        {
            return BadRequest(new ProblemDetails { Title = "Invalid session status", Status = StatusCodes.Status400BadRequest });
        }

        if (request.MinGroupSize < 1 || request.MaxGroupSize < request.MinGroupSize || request.MaxGroupSize > 10)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid group size limits",
                Detail = "The minimum group size must be at least 1, and the maximum must be between the minimum and 10.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        if (request.EvaluationStartDate.HasValue && request.EvaluationEndDate.HasValue &&
            request.EvaluationEndDate.Value < request.EvaluationStartDate.Value)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid evaluation period",
                Detail = "Evaluation end date must be on or after evaluation start date.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        session.Status = status;
        session.MinGroupSize = request.MinGroupSize;
        session.MaxGroupSize = request.MaxGroupSize;
        session.EvaluationStartDate = request.EvaluationStartDate;
        session.EvaluationEndDate = request.EvaluationEndDate;

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = TryGetCurrentUserId(),
            Action = "Updated academic session rules",
            EntityType = "AcademicSession",
            EntityId = session.Id,
            Details = $"Updated {session.Name}: status {status}, group size {session.MinGroupSize}–{session.MaxGroupSize}.",
            CreatedAt = DateTimeOffset.UtcNow
        });

        await _dbContext.SaveChangesAsync(cancellationToken);

        return Ok(new AcademicSessionDto(session.Id, session.Name, session.StartDate, session.EndDate, session.Status, session.CreatedAt,
            session.MinGroupSize, session.MaxGroupSize, session.EvaluationStartDate, session.EvaluationEndDate));
    }

    [HttpGet("overdue")]
    public async Task<ActionResult<IReadOnlyList<DeadlineWorkItem>>> GetOverdueMilestones(
        [FromQuery] int limit = 20,
        CancellationToken cancellationToken = default)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var rows = await (
            from milestone in _dbContext.Milestones.AsNoTracking()
            join project in _dbContext.Projects.AsNoTracking() on milestone.ProjectId equals project.Id
            where milestone.Status != "Completed" && milestone.DueDate < today
            select new
            {
                milestone.Id,
                milestone.ProjectId,
                ProjectTitle = project.Title,
                milestone.Title,
                milestone.DueDate,
                milestone.Status
            }
        ).ToListAsync(cancellationToken);

        var items = rows.Select(r => new DeadlineWorkItem(
            r.Id,
            r.ProjectId,
            r.ProjectTitle,
            r.Title,
            r.DueDate,
            r.Status,
            today.DayNumber - r.DueDate.DayNumber));

        return Ok(DeadlinePriorityService.RankByUrgency(items, Math.Clamp(limit, 1, 100)));
    }

    [HttpGet("recent-activity")]
    public async Task<ActionResult<PagedResponse<RecentActivityDto>>> GetRecentActivity(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = DefaultPageSize,
        [FromQuery] string? search = null,
        [FromQuery] string? role = null,
        CancellationToken cancellationToken = default)
    {
        if (!ValidatePaging(page, pageSize, out var validationError))
        {
            return validationError!;
        }

        if (search?.Length > 100 || role?.Length > 20)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid filter",
                Detail = "Search must be 100 characters or fewer, and role must be 20 characters or fewer.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var query =
            from log in _dbContext.AuditLogs.AsNoTracking()
            join actor in _dbContext.Users.AsNoTracking()
                on log.ActorUserId equals (Guid?)actor.Id into actors
            from actor in actors.DefaultIfEmpty()
            select new
            {
                log.Id,
                log.Action,
                log.EntityType,
                log.EntityId,
                log.Details,
                log.CreatedAt,
                ActorId = actor == null ? (Guid?)null : actor.Id,
                ActorFullName = actor == null ? null : actor.FullName,
                ActorRole = actor == null ? null : actor.Role
            };

        if (!string.IsNullOrWhiteSpace(role))
        {
            var roleFilter = role.Trim().ToLowerInvariant();
            query = query.Where(row => row.ActorRole != null && row.ActorRole.ToLower() == roleFilter);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var pattern = $"%{EscapeLikePattern(search.Trim())}%";
            query = query.Where(row =>
                EF.Functions.ILike(row.Action, pattern, "\\") ||
                EF.Functions.ILike(row.EntityType, pattern, "\\") ||
                (row.Details != null && EF.Functions.ILike(row.Details, pattern, "\\")) ||
                (row.ActorFullName != null && EF.Functions.ILike(row.ActorFullName, pattern, "\\")));
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var rows = await query
            .OrderByDescending(row => row.CreatedAt)
            .ThenByDescending(row => row.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        var labels = await LoadLegacyLabelsAsync(rows.Select(row => row.Details), cancellationToken);

        var items = rows.Select(row => new RecentActivityDto(
            row.Id,
            row.Action,
            row.EntityType,
            row.EntityId,
            ReplaceLegacyIds(row.Details, labels),
            row.CreatedAt,
            row.ActorId.HasValue
                ? new AuditActorDto(row.ActorId.Value, row.ActorFullName!, row.ActorRole!)
                : null)).ToList();

        return Ok(CreatePage(items, page, pageSize, totalCount));
    }

    /// <summary>Loads readable labels for ids embedded in legacy audit details; stored rows stay unchanged.</summary>
    private async Task<Dictionary<(string Kind, Guid Id), string>> LoadLegacyLabelsAsync(
        IEnumerable<string?> details,
        CancellationToken cancellationToken)
    {
        var labels = new Dictionary<(string Kind, Guid Id), string>();
        var references = details
            .SelectMany(text => LegacyIdReference.Matches(text ?? string.Empty))
            .Select(match => (Kind: match.Groups["kind"].Value, Id: Guid.Parse(match.Groups["id"].Value)))
            .ToLookup(reference => reference.Kind, reference => reference.Id);

        var advisorIds = references["advisor"].Distinct().ToList();
        if (advisorIds.Count > 0)
        {
            var advisors = await _dbContext.Advisors.AsNoTracking()
                .Where(advisor => advisorIds.Contains(advisor.Id))
                .Select(advisor => new { advisor.Id, advisor.User.FullName })
                .ToListAsync(cancellationToken);
            foreach (var advisor in advisors) labels[("advisor", advisor.Id)] = $"advisor {advisor.FullName}";
        }

        var groupIds = references["group"].Distinct().ToList();
        if (groupIds.Count > 0)
        {
            var groups = await (
                from fypGroup in _dbContext.FypGroups.AsNoTracking()
                join session in _dbContext.AcademicSessions.AsNoTracking() on fypGroup.AcademicSessionId equals session.Id
                join project in _dbContext.Projects.AsNoTracking() on fypGroup.Id equals project.GroupId into projects
                from project in projects.DefaultIfEmpty()
                where groupIds.Contains(fypGroup.Id)
                select new { fypGroup.Id, SessionName = session.Name, ProjectTitle = project == null ? null : project.Title }
            ).ToListAsync(cancellationToken);
            foreach (var group in groups) labels[("group", group.Id)] = $"{group.ProjectTitle ?? "an FYP group"} in {group.SessionName}";
        }

        var projectIds = references["project"].Distinct().ToList();
        if (projectIds.Count > 0)
        {
            var projects = await _dbContext.Projects.AsNoTracking()
                .Where(project => projectIds.Contains(project.Id))
                .Select(project => new { project.Id, project.Title })
                .ToListAsync(cancellationToken);
            foreach (var project in projects) labels[("project", project.Id)] = $"project {project.Title}";
        }

        return labels;
    }

    private static string? ReplaceLegacyIds(string? details, Dictionary<(string Kind, Guid Id), string> labels) =>
        details is null
            ? null
            : LegacyIdReference.Replace(details, match =>
            {
                var kind = match.Groups["kind"].Value;
                return labels.GetValueOrDefault((kind, Guid.Parse(match.Groups["id"].Value)), $"{kind} (removed)");
            });

    [HttpGet("deadlines")]
    public async Task<ActionResult<PagedResponse<MilestoneDeadlineDto>>> GetMilestoneDeadlines(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = DefaultPageSize,
        [FromQuery] DateOnly? from = null,
        [FromQuery] DateOnly? to = null,
        [FromQuery] string? status = null,
        CancellationToken cancellationToken = default)
    {
        if (!ValidatePaging(page, pageSize, out var validationError))
        {
            return validationError!;
        }

        if (from.HasValue && to.HasValue && from.Value > to.Value)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid date range",
                Detail = "The from date must be on or before the to date.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var milestones = _dbContext.Milestones.AsNoTracking();

        if (from.HasValue)
        {
            milestones = milestones.Where(milestone => milestone.DueDate >= from.Value);
        }

        if (to.HasValue)
        {
            milestones = milestones.Where(milestone => milestone.DueDate <= to.Value);
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            if (status.Length > 30)
            {
                return BadRequest(new ProblemDetails
                {
                    Title = "Invalid status filter",
                    Detail = "Status must be 30 characters or fewer.",
                    Status = StatusCodes.Status400BadRequest
                });
            }

            var statusFilter = status.Trim();
            milestones = milestones.Where(milestone => milestone.Status == statusFilter);
        }

        var totalCount = await milestones.CountAsync(cancellationToken);
        var rows = await (
            from milestone in milestones
            join project in _dbContext.Projects.AsNoTracking()
                on milestone.ProjectId equals project.Id
            join fypGroup in _dbContext.FypGroups.AsNoTracking()
                on project.GroupId equals fypGroup.Id
            join session in _dbContext.AcademicSessions.AsNoTracking()
                on fypGroup.AcademicSessionId equals session.Id
            orderby milestone.DueDate, milestone.Id
            select new
            {
                milestone.Id,
                milestone.Title,
                milestone.Description,
                milestone.DueDate,
                milestone.Status,
                ProjectId = project.Id,
                ProjectTitle = project.Title,
                GroupId = fypGroup.Id,
                AcademicSessionId = session.Id,
                AcademicSessionName = session.Name
            })
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        var items = rows.Select(row => new MilestoneDeadlineDto(
            row.Id,
            row.Title,
            row.Description,
            row.DueDate,
            row.Status,
            row.ProjectId,
            row.ProjectTitle,
            row.GroupId,
            row.AcademicSessionId,
            row.AcademicSessionName)).ToList();

        return Ok(CreatePage(items, page, pageSize, totalCount));
    }

    private Guid? TryGetCurrentUserId()
    {
        var subject = User.FindFirst("sub")?.Value ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return Guid.TryParse(subject, out var userId) ? userId : null;
    }

    private static string EscapeLikePattern(string value) =>
        value
            .Replace("\\", "\\\\")
            .Replace("%", "\\%")
            .Replace("_", "\\_");

    private static bool ValidatePaging(
        int page,
        int pageSize,
        out BadRequestObjectResult? validationError)
    {
        if (page < 1)
        {
            validationError = new BadRequestObjectResult(new ProblemDetails
            {
                Title = "Invalid page",
                Detail = "Page must be greater than or equal to 1.",
                Status = StatusCodes.Status400BadRequest
            });
            return false;
        }

        if (pageSize < 1 || pageSize > MaximumPageSize)
        {
            validationError = new BadRequestObjectResult(new ProblemDetails
            {
                Title = "Invalid page size",
                Detail = $"Page size must be between 1 and {MaximumPageSize}.",
                Status = StatusCodes.Status400BadRequest
            });
            return false;
        }

        if ((long)(page - 1) * pageSize > int.MaxValue)
        {
            validationError = new BadRequestObjectResult(new ProblemDetails
            {
                Title = "Invalid page",
                Detail = "The requested page is too large.",
                Status = StatusCodes.Status400BadRequest
            });
            return false;
        }

        validationError = null;
        return true;
    }

    private static PagedResponse<T> CreatePage<T>(IReadOnlyList<T> items, int page, int pageSize, int totalCount)
    {
        var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);
        return new PagedResponse<T>(items, page, pageSize, totalCount, totalPages);
    }
}
