using System.Data;
using System.Security.Claims;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Models.Audit;
using FYPManagementSystem.Api.Models.Projects;
using FYPManagementSystem.Api.Services;
using FYPManagementSystem.Api.Services.Dsa;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api")]
public sealed class DeadlineRequestsController : ControllerBase
{
    private readonly ApplicationDbContext _dbContext;
    private readonly NotificationService _notifications;

    public DeadlineRequestsController(ApplicationDbContext dbContext, NotificationService notifications)
    {
        _dbContext = dbContext;
        _notifications = notifications;
    }

    [HttpGet("advisor/deadline-requests")]
    [Authorize(Policy = AdvisorAuthorization.PolicyName)]
    public async Task<ActionResult<IReadOnlyList<DeadlineChangeRequestDto>>> GetAdvisorRequests(CancellationToken cancellationToken)
    {
        var advisor = await ResolveCurrentAdvisor(cancellationToken);
        if (advisor is null) return Forbid();

        var rows = await (
            from req in _dbContext.DeadlineChangeRequests.AsNoTracking()
            join milestone in _dbContext.Milestones.AsNoTracking() on req.MilestoneId equals milestone.Id
            join project in _dbContext.Projects.AsNoTracking() on req.ProjectId equals project.Id
            where req.RequestedByAdvisorId == advisor.Id
            orderby req.CreatedAt descending
            select new DeadlineChangeRequestDto(
                req.Id,
                req.MilestoneId,
                milestone.Title,
                req.ProjectId,
                project.Title,
                advisor.FullName,
                req.CurrentDueDate,
                req.RequestedDueDate,
                req.Reason,
                req.Status,
                req.ReviewNotes,
                req.CreatedAt,
                req.ReviewedAt)
        ).ToListAsync(cancellationToken);

        return Ok(rows);
    }

    [HttpPost("advisor/milestones/{milestoneId:guid}/deadline-requests")]
    [Authorize(Policy = AdvisorAuthorization.PolicyName)]
    public async Task<ActionResult<DeadlineChangeRequestDto>> CreateRequest(
        Guid milestoneId,
        [FromBody] CreateDeadlineChangeRequest request,
        CancellationToken cancellationToken)
    {
        var advisor = await ResolveCurrentAdvisor(cancellationToken);
        if (advisor is null) return Forbid();

        var reason = request.Reason?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(reason) || reason.Length > 1000)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid reason",
                Detail = "A reason (1–1000 characters) is required for deadline change requests.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken)
            : null;


        var target = await (
            from milestone in _dbContext.Milestones.AsNoTracking()
            join project in _dbContext.Projects.AsNoTracking() on milestone.ProjectId equals project.Id
            join assignment in _dbContext.AdvisorAssignments.AsNoTracking() on project.GroupId equals assignment.GroupId
            where milestone.Id == milestoneId && assignment.AdvisorId == advisor.Id && assignment.EndedAt == null
            select new { Milestone = milestone, ProjectTitle = project.Title }
        ).FirstOrDefaultAsync(cancellationToken);

        if (target is null) return NotFound();
        if (string.Equals(target.Milestone.Status, "Completed", StringComparison.OrdinalIgnoreCase))
        {
            return Conflict(new ProblemDetails { Title = "Completed milestones cannot be rescheduled", Status = StatusCodes.Status409Conflict });
        }
        if (request.RequestedDueDate == target.Milestone.DueDate)
        {
            return BadRequest(new ProblemDetails { Title = "Requested due date matches the current due date", Status = StatusCodes.Status400BadRequest });
        }

        var hasPendingRequest = await _dbContext.DeadlineChangeRequests.AsNoTracking()
            .AnyAsync(item => item.MilestoneId == milestoneId && item.Status == "Pending", cancellationToken);
        if (hasPendingRequest)
        {
            return Conflict(new ProblemDetails { Title = "A deadline change request is already pending", Detail = "Wait for the existing request to be reviewed before submitting another one.", Status = StatusCodes.Status409Conflict });
        }

        var now = DateTimeOffset.UtcNow;
        var entity = new DeadlineChangeRequest
        {
            Id = Guid.NewGuid(),
            MilestoneId = milestoneId,
            ProjectId = target.Milestone.ProjectId,
            RequestedByAdvisorId = advisor.Id,
            CurrentDueDate = target.Milestone.DueDate,
            RequestedDueDate = request.RequestedDueDate,
            Reason = reason,
            Status = "Pending",
            CreatedAt = now
        };

        _dbContext.DeadlineChangeRequests.Add(entity);
        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = advisor.UserId,
            Action = "Requested deadline change",
            EntityType = "DeadlineChangeRequest",
            EntityId = entity.Id,
            Details = $"Requested due date change for \"{target.Milestone.Title}\" from {entity.CurrentDueDate:yyyy-MM-dd} to {entity.RequestedDueDate:yyyy-MM-dd}.",
            CreatedAt = now
        });

        var adminUserIds = await _dbContext.Users.AsNoTracking()
            .Where(u => u.IsActive && u.Role == "admin")
            .Select(u => u.Id)
            .ToListAsync(cancellationToken);

        await _notifications.EnqueueUniqueAsync(
            adminUserIds,
            "Deadline change request",
            $"{advisor.FullName} requested changing “{target.Milestone.Title}” to {entity.RequestedDueDate:yyyy-MM-dd}.",
            "deadline",
            cancellationToken);

        await _dbContext.SaveChangesAsync(cancellationToken);
        if (transaction is not null) await transaction.CommitAsync(cancellationToken);

        return StatusCode(
            StatusCodes.Status201Created,
            new DeadlineChangeRequestDto(
                entity.Id,
                entity.MilestoneId,
                target.Milestone.Title,
                entity.ProjectId,
                target.ProjectTitle,
                advisor.FullName,
                entity.CurrentDueDate,
                entity.RequestedDueDate,
                entity.Reason,
                entity.Status,
                entity.ReviewNotes,
                entity.CreatedAt,
                entity.ReviewedAt));
    }

    [HttpGet("admin/deadline-requests")]
    [Authorize(Policy = AdminAuthorization.PolicyName)]
    public async Task<ActionResult<IReadOnlyList<DeadlineChangeRequestDto>>> GetAdminRequests(
        [FromQuery] string? status = null,
        CancellationToken cancellationToken = default)
    {
        var query =
            from req in _dbContext.DeadlineChangeRequests.AsNoTracking()
            join milestone in _dbContext.Milestones.AsNoTracking() on req.MilestoneId equals milestone.Id
            join project in _dbContext.Projects.AsNoTracking() on req.ProjectId equals project.Id
            join advisor in _dbContext.Advisors.AsNoTracking() on req.RequestedByAdvisorId equals advisor.Id
            join advisorUser in _dbContext.Users.AsNoTracking() on advisor.UserId equals advisorUser.Id
            select new
            {
                req,
                MilestoneTitle = milestone.Title,
                ProjectTitle = project.Title,
                AdvisorName = advisorUser.FullName
            };

        if (!string.IsNullOrWhiteSpace(status))
        {
            var filter = status.Trim();
            query = query.Where(x => x.req.Status == filter);
        }

        var rows = await query
            .OrderByDescending(x => x.req.CreatedAt)
            .Select(x => new DeadlineChangeRequestDto(
                x.req.Id,
                x.req.MilestoneId,
                x.MilestoneTitle,
                x.req.ProjectId,
                x.ProjectTitle,
                x.AdvisorName,
                x.req.CurrentDueDate,
                x.req.RequestedDueDate,
                x.req.Reason,
                x.req.Status,
                x.req.ReviewNotes,
                x.req.CreatedAt,
                x.req.ReviewedAt))
            .ToListAsync(cancellationToken);

        return Ok(rows);
    }

    [HttpPost("admin/deadline-requests/{requestId:guid}/review")]
    [Authorize(Policy = AdminAuthorization.PolicyName)]
    public async Task<ActionResult<DeadlineChangeRequestDto>> ReviewRequest(
        Guid requestId,
        [FromBody] ReviewDeadlineChangeRequest request,
        CancellationToken cancellationToken)
    {
        var adminUserId = TryGetCurrentUserId();
        if (!adminUserId.HasValue) return Unauthorized();

        var decision = request.Decision?.Trim() ?? string.Empty;
        if (!StatusTransitionValidator.CanTransitionRequest("Pending", decision))
        {
            return BadRequest(new ProblemDetails { Title = "Invalid decision", Detail = "Decision must be Approved or Rejected.", Status = StatusCodes.Status400BadRequest });
        }

        var normalizedDecision = string.Equals(decision, "approved", StringComparison.OrdinalIgnoreCase) ? "Approved" : "Rejected";
        if ((request.ReviewNotes?.Length ?? 0) > 1000)
        {
            return BadRequest(new ProblemDetails { Title = "Review notes are too long", Status = StatusCodes.Status400BadRequest });
        }

        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken)
            : null;

        var entity = await _dbContext.DeadlineChangeRequests.FirstOrDefaultAsync(r => r.Id == requestId, cancellationToken);
        if (entity is null) return NotFound();
        if (!StatusTransitionValidator.CanTransitionRequest(entity.Status, normalizedDecision))
        {
            return Conflict(new ProblemDetails { Title = "Deadline request has already been reviewed", Status = StatusCodes.Status409Conflict });
        }

        var milestone = await _dbContext.Milestones.FirstOrDefaultAsync(m => m.Id == entity.MilestoneId, cancellationToken);
        if (milestone is null) return NotFound();

        var now = DateTimeOffset.UtcNow;
        entity.Status = normalizedDecision;
        entity.ReviewedByUserId = adminUserId.Value;
        entity.ReviewNotes = request.ReviewNotes?.Trim();
        entity.ReviewedAt = now;

        if (normalizedDecision == "Approved")
        {
            if (milestone.DueDate != entity.CurrentDueDate)
            {
                return Conflict(new ProblemDetails { Title = "Deadline request is stale", Detail = "The milestone due date changed after this request was created. Ask the advisor to submit a new request.", Status = StatusCodes.Status409Conflict });
            }
            milestone.DueDate = entity.RequestedDueDate;
        }

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = adminUserId.Value,
            Action = $"{normalizedDecision} deadline change request",
            EntityType = "DeadlineChangeRequest",
            EntityId = entity.Id,
            Details = $"Milestone \"{milestone.Title}\" {normalizedDecision.ToLowerInvariant()} (requested {entity.RequestedDueDate:yyyy-MM-dd}).",
            CreatedAt = now
        });

        var advisorInfo = await _dbContext.Advisors.AsNoTracking()
            .Where(a => a.Id == entity.RequestedByAdvisorId)
            .Select(a => new { a.UserId, a.User.FullName })
            .FirstAsync(cancellationToken);

        var project = await _dbContext.Projects.AsNoTracking()
            .Where(p => p.Id == entity.ProjectId)
            .Select(p => new { p.Title, p.GroupId })
            .FirstAsync(cancellationToken);

        var studentUserIds = await _dbContext.GroupMembers.AsNoTracking()
            .Where(m => m.GroupId == project.GroupId && m.Status == "Active")
            .Select(m => m.Student.UserId)
            .ToListAsync(cancellationToken);

        var recipients = normalizedDecision == "Approved"
            ? studentUserIds.Append(advisorInfo.UserId)
            : [advisorInfo.UserId];

        await _notifications.EnqueueUniqueAsync(
            recipients,
            $"Deadline change {normalizedDecision.ToLowerInvariant()}",
            $"Milestone “{milestone.Title}” due date change to {entity.RequestedDueDate:yyyy-MM-dd} was {normalizedDecision.ToLowerInvariant()}.",
            normalizedDecision == "Approved" ? "success" : "warning",
            cancellationToken);

        await _dbContext.SaveChangesAsync(cancellationToken);
        if (transaction is not null) await transaction.CommitAsync(cancellationToken);

        return Ok(new DeadlineChangeRequestDto(
            entity.Id,
            entity.MilestoneId,
            milestone.Title,
            entity.ProjectId,
            project.Title,
            advisorInfo.FullName,
            entity.CurrentDueDate,
            entity.RequestedDueDate,
            entity.Reason,
            entity.Status,
            entity.ReviewNotes,
            entity.CreatedAt,
            entity.ReviewedAt));
    }

    private Guid? TryGetCurrentUserId()
    {
        var subject = User.FindFirst("sub")?.Value ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return Guid.TryParse(subject, out var userId) ? userId : null;
    }

    private async Task<CurrentAdvisorInfo?> ResolveCurrentAdvisor(CancellationToken cancellationToken)
    {
        var userId = TryGetCurrentUserId();
        if (!userId.HasValue) return null;
        return await _dbContext.Advisors.AsNoTracking()
            .Where(a => a.UserId == userId.Value && a.User.IsActive && a.User.Role == "advisor")
            .Select(a => new CurrentAdvisorInfo(a.Id, a.UserId, a.User.FullName))
            .FirstOrDefaultAsync(cancellationToken);
    }

    private sealed record CurrentAdvisorInfo(Guid Id, Guid UserId, string FullName);
}

public sealed record CreateDeadlineChangeRequest(DateOnly RequestedDueDate, string Reason);
public sealed record ReviewDeadlineChangeRequest(string Decision, string? ReviewNotes);

public sealed record DeadlineChangeRequestDto(
    Guid Id,
    Guid MilestoneId,
    string MilestoneTitle,
    Guid ProjectId,
    string ProjectTitle,
    string RequestedByAdvisorName,
    DateOnly CurrentDueDate,
    DateOnly RequestedDueDate,
    string Reason,
    string Status,
    string? ReviewNotes,
    DateTimeOffset CreatedAt,
    DateTimeOffset? ReviewedAt);
