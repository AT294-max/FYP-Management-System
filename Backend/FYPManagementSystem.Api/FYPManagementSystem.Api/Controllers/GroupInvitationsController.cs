using System.Data;
using System.Security.Claims;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Models.Audit;
using FYPManagementSystem.Api.Models.Groups;
using FYPManagementSystem.Api.Services;
using FYPManagementSystem.Api.Services.Dsa;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api/student")]
[Authorize(Policy = StudentAuthorization.PolicyName)]
public sealed class GroupInvitationsController : ControllerBase
{
    private readonly ApplicationDbContext _dbContext;
    private readonly NotificationService _notifications;

    public GroupInvitationsController(ApplicationDbContext dbContext, NotificationService notifications)
    {
        _dbContext = dbContext;
        _notifications = notifications;
    }

    [HttpGet("invitations")]
    public async Task<ActionResult<InvitationsOverviewDto>> GetMyInvitations(CancellationToken cancellationToken)
    {
        var student = await ResolveCurrentStudent(cancellationToken);
        if (student is null) return Forbid();

        var received = await (
            from inv in _dbContext.GroupInvitations.AsNoTracking()
            join fypGroup in _dbContext.FypGroups.AsNoTracking() on inv.GroupId equals fypGroup.Id
            join session in _dbContext.AcademicSessions.AsNoTracking() on inv.AcademicSessionId equals session.Id
            join inviter in _dbContext.Users.AsNoTracking() on inv.InvitedByUserId equals inviter.Id
            join projectRow in _dbContext.Projects.AsNoTracking() on fypGroup.Id equals projectRow.GroupId into projects
            from project in projects.DefaultIfEmpty()
            where inv.InvitedStudentId == student.Id
            orderby inv.CreatedAt descending
            select new GroupInvitationDto(
                inv.Id,
                inv.GroupId,
                project == null ? null : project.Title,
                session.Name,
                inviter.FullName,
                student.FullName,
                student.RegistrationNumber,
                inv.Status,
                inv.CreatedAt,
                inv.RespondedAt)
        ).ToListAsync(cancellationToken);

        var sent = await (
            from inv in _dbContext.GroupInvitations.AsNoTracking()
            join fypGroup in _dbContext.FypGroups.AsNoTracking() on inv.GroupId equals fypGroup.Id
            join session in _dbContext.AcademicSessions.AsNoTracking() on inv.AcademicSessionId equals session.Id
            join target in _dbContext.Students.AsNoTracking() on inv.InvitedStudentId equals target.Id
            join targetUser in _dbContext.Users.AsNoTracking() on target.UserId equals targetUser.Id
            join projectRow in _dbContext.Projects.AsNoTracking() on fypGroup.Id equals projectRow.GroupId into projects
            from project in projects.DefaultIfEmpty()
            where inv.InvitedByUserId == student.UserId
            orderby inv.CreatedAt descending
            select new GroupInvitationDto(
                inv.Id,
                inv.GroupId,
                project == null ? null : project.Title,
                session.Name,
                student.FullName,
                targetUser.FullName,
                target.RegistrationNumber,
                inv.Status,
                inv.CreatedAt,
                inv.RespondedAt)
        ).ToListAsync(cancellationToken);

        return Ok(new InvitationsOverviewDto(received, sent));
    }

    [HttpPost("groups/{groupId:guid}/invitations")]
    public async Task<ActionResult<GroupInvitationDto>> SendInvitation(
        Guid groupId,
        [FromBody] SendGroupInvitationRequest request,
        CancellationToken cancellationToken)
    {
        var sender = await ResolveCurrentStudent(cancellationToken);
        if (sender is null) return Forbid();

        var regNo = request.RegistrationNumber?.Trim().ToUpperInvariant() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(regNo) || regNo.Length > 50)
        {
            return BadRequest(new ProblemDetails { Title = "Invalid registration number", Status = StatusCodes.Status400BadRequest });
        }

        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken)
            : null;

        var group = await _dbContext.FypGroups.AsNoTracking().FirstOrDefaultAsync(g => g.Id == groupId, cancellationToken);
        if (group is null) return NotFound();

        var isMember = await _dbContext.GroupMembers.AsNoTracking()
            .AnyAsync(m => m.GroupId == groupId && m.StudentId == sender.Id && m.Status != "Removed", cancellationToken);
        if (!isMember) return Forbid();
        if (group.Status is not ("Active" or "Pending"))
        {
            return Conflict(new ProblemDetails { Title = "This group is not accepting invitations right now", Status = StatusCodes.Status409Conflict });
        }

        var session = await _dbContext.AcademicSessions.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == group.AcademicSessionId, cancellationToken);
        if (session is null) return Conflict(new ProblemDetails { Title = "Academic session not found", Status = StatusCodes.Status409Conflict });

        var currentMemberCount = await _dbContext.GroupMembers.AsNoTracking()
            .CountAsync(m => m.GroupId == groupId && m.Status != "Removed", cancellationToken);
        if (currentMemberCount >= session.MaxGroupSize)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Group is full",
                Detail = $"This session limits groups to a maximum of {session.MaxGroupSize} members.",
                Status = StatusCodes.Status409Conflict
            });
        }

        var target = await _dbContext.Students.AsNoTracking()
            .Where(s => s.RegistrationNumber.ToUpper() == regNo)
            .Select(s => new { s.Id, s.UserId, s.RegistrationNumber, s.User.FullName, s.User.IsActive, s.User.Role })
            .FirstOrDefaultAsync(cancellationToken);
        if (target is null || !target.IsActive || target.Role != "student")
        {
            return NotFound(new ProblemDetails { Title = "Active student not found", Status = StatusCodes.Status404NotFound });
        }

        if (target.Id == sender.Id)
        {
            return BadRequest(new ProblemDetails { Title = "You cannot invite yourself", Status = StatusCodes.Status400BadRequest });
        }

        var alreadyInThisGroup = await _dbContext.GroupMembers.AsNoTracking()
            .AnyAsync(m => m.GroupId == groupId && m.StudentId == target.Id && m.Status != "Removed", cancellationToken);
        if (alreadyInThisGroup)
        {
            return Conflict(new ProblemDetails { Title = "Student is already a member of this group", Status = StatusCodes.Status409Conflict });
        }

        var hasGroupMembership = await _dbContext.GroupMembers.AsNoTracking()
            .AnyAsync(m => m.StudentId == target.Id && m.AcademicSessionId == group.AcademicSessionId &&
                (m.Status == "Active" || m.Status == "Pending"), cancellationToken);
        if (hasGroupMembership)
        {
            return Conflict(new ProblemDetails { Title = "Student already belongs to a group in this session", Status = StatusCodes.Status409Conflict });
        }

        var duplicateInvite = await _dbContext.GroupInvitations.AsNoTracking()
            .AnyAsync(i => i.GroupId == groupId && i.InvitedStudentId == target.Id && i.Status == "Pending", cancellationToken);
        if (duplicateInvite)
        {
            return Conflict(new ProblemDetails { Title = "A pending invitation already exists for this student", Status = StatusCodes.Status409Conflict });
        }

        var projectTitle = await _dbContext.Projects.AsNoTracking()
            .Where(p => p.GroupId == groupId)
            .Select(p => p.Title)
            .FirstOrDefaultAsync(cancellationToken);

        var now = DateTimeOffset.UtcNow;
        var invitation = new GroupInvitation
        {
            Id = Guid.NewGuid(),
            GroupId = groupId,
            InvitedStudentId = target.Id,
            InvitedByUserId = sender.UserId,
            AcademicSessionId = group.AcademicSessionId,
            Status = "Pending",
            CreatedAt = now
        };

        _dbContext.GroupInvitations.Add(invitation);
        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = sender.UserId,
            Action = "Sent group invitation",
            EntityType = "GroupInvitation",
            EntityId = invitation.Id,
            Details = projectTitle is null
                ? $"Invited {target.FullName} ({target.RegistrationNumber}) to an FYP group in {session.Name}."
                : $"Invited {target.FullName} ({target.RegistrationNumber}) to {projectTitle} ({session.Name}).",
            CreatedAt = now
        });

        await _notifications.EnqueueUniqueAsync(
            [target.UserId],
            "Group invitation received",
            $"{sender.FullName} invited you to join {projectTitle ?? "an FYP group"} ({session.Name}).",
            "info",
            cancellationToken);

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction is not null) await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new ProblemDetails { Title = "Invitation conflicts with an existing pending invitation", Status = StatusCodes.Status409Conflict });
        }

        return StatusCode(
            StatusCodes.Status201Created,
            new GroupInvitationDto(
                invitation.Id,
                groupId,
                projectTitle,
                session.Name,
                sender.FullName,
                target.FullName,
                target.RegistrationNumber,
                invitation.Status,
                invitation.CreatedAt,
                invitation.RespondedAt));
    }

    [HttpPost("invitations/{invitationId:guid}/accept")]
    public async Task<IActionResult> AcceptInvitation(Guid invitationId, CancellationToken cancellationToken)
    {
        var student = await ResolveCurrentStudent(cancellationToken);
        if (student is null) return Forbid();

        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken)
            : null;

        var invitation = await _dbContext.GroupInvitations
            .FirstOrDefaultAsync(i => i.Id == invitationId, cancellationToken);
        if (invitation is null) return NotFound();
        if (invitation.InvitedStudentId != student.Id) return Forbid();
        if (!StatusTransitionValidator.CanTransitionInvitation(invitation.Status, "Accepted"))
        {
            return Conflict(new ProblemDetails { Title = "Invitation has already been responded to", Status = StatusCodes.Status409Conflict });
        }

        var group = await _dbContext.FypGroups.FirstOrDefaultAsync(g => g.Id == invitation.GroupId, cancellationToken);
        if (group is null || group.Status is not ("Active" or "Pending"))
        {
            return Conflict(new ProblemDetails { Title = "Group is no longer accepting members", Status = StatusCodes.Status409Conflict });
        }

        var session = await _dbContext.AcademicSessions.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == invitation.AcademicSessionId, cancellationToken);
        if (session is null) return Conflict(new ProblemDetails { Title = "Academic session not found", Status = StatusCodes.Status409Conflict });

        var currentMemberCount = await _dbContext.GroupMembers
            .CountAsync(m => m.GroupId == group.Id && m.Status != "Removed", cancellationToken);
        if (currentMemberCount >= session.MaxGroupSize)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Group is already at maximum size",
                Detail = $"Groups in {session.Name} cannot exceed {session.MaxGroupSize} members.",
                Status = StatusCodes.Status409Conflict
            });
        }

        var existingMemberships = await _dbContext.GroupMembers.AsNoTracking()
            .Where(m => m.StudentId == student.Id && m.AcademicSessionId == session.Id && m.Status != "Removed")
            .Select(m => new { m.GroupId, m.Status })
            .ToListAsync(cancellationToken);
        if (existingMemberships.Any(m => m.GroupId == group.Id))
        {
            return Conflict(new ProblemDetails { Title = "You are already a member of this group", Status = StatusCodes.Status409Conflict });
        }
        if (existingMemberships.Any(m => m.Status == "Active" || m.Status == "Pending"))
        {
            return Conflict(new ProblemDetails { Title = "You already belong to a group in this session", Status = StatusCodes.Status409Conflict });
        }

        var now = DateTimeOffset.UtcNow;
        invitation.Status = "Accepted";
        invitation.RespondedAt = now;

        var membershipStatus = group.Status == "Active" ? "Active" : "Pending";
        _dbContext.GroupMembers.Add(new GroupMember
        {
            Id = Guid.NewGuid(),
            GroupId = group.Id,
            StudentId = student.Id,
            AcademicSessionId = session.Id,
            Status = membershipStatus,
            JoinedAt = now
        });

        var otherPending = await _dbContext.GroupInvitations
            .Where(i => i.Id != invitation.Id && i.InvitedStudentId == student.Id && i.AcademicSessionId == session.Id && i.Status == "Pending")
            .ToListAsync(cancellationToken);
        foreach (var other in otherPending)
        {
            other.Status = "Cancelled";
            other.RespondedAt = now;
        }

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = student.UserId,
            Action = "Accepted group invitation",
            EntityType = "GroupInvitation",
            EntityId = invitation.Id,
            Details = $"{student.FullName} ({student.RegistrationNumber}) joined the {session.Name} group ({membershipStatus}).",
            CreatedAt = now
        });

        await _notifications.EnqueueUniqueAsync(
            [invitation.InvitedByUserId],
            "Group invitation accepted",
            $"{student.FullName} ({student.RegistrationNumber}) accepted your group invitation.",
            "success",
            cancellationToken);

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction is not null) await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new ProblemDetails { Title = "Membership conflicts with existing group records", Status = StatusCodes.Status409Conflict });
        }

        return NoContent();
    }

    [HttpPost("invitations/{invitationId:guid}/decline")]
    public async Task<IActionResult> DeclineInvitation(Guid invitationId, CancellationToken cancellationToken)
    {
        var student = await ResolveCurrentStudent(cancellationToken);
        if (student is null) return Forbid();

        var invitation = await _dbContext.GroupInvitations
            .FirstOrDefaultAsync(i => i.Id == invitationId, cancellationToken);
        if (invitation is null) return NotFound();
        if (invitation.InvitedStudentId != student.Id) return Forbid();
        if (!StatusTransitionValidator.CanTransitionInvitation(invitation.Status, "Declined"))
        {
            return Conflict(new ProblemDetails { Title = "Invitation has already been responded to", Status = StatusCodes.Status409Conflict });
        }

        var now = DateTimeOffset.UtcNow;
        invitation.Status = "Declined";
        invitation.RespondedAt = now;

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = student.UserId,
            Action = "Declined group invitation",
            EntityType = "GroupInvitation",
            EntityId = invitation.Id,
            Details = $"{student.FullName} ({student.RegistrationNumber}) declined the group invitation.",
            CreatedAt = now
        });

        await _notifications.EnqueueUniqueAsync(
            [invitation.InvitedByUserId],
            "Group invitation declined",
            $"{student.FullName} ({student.RegistrationNumber}) declined your group invitation.",
            "warning",
            cancellationToken);

        await _dbContext.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    private async Task<CurrentStudentInfo?> ResolveCurrentStudent(CancellationToken cancellationToken)
    {
        var subject = User.FindFirst("sub")?.Value ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!Guid.TryParse(subject, out var userId)) return null;
        return await _dbContext.Students.AsNoTracking()
            .Where(s => s.UserId == userId && s.User.IsActive && s.User.Role == "student")
            .Select(s => new CurrentStudentInfo(s.Id, s.UserId, s.User.FullName, s.RegistrationNumber))
            .FirstOrDefaultAsync(cancellationToken);
    }

    private sealed record CurrentStudentInfo(Guid Id, Guid UserId, string FullName, string RegistrationNumber);
}

public sealed record SendGroupInvitationRequest(string RegistrationNumber);

public sealed record GroupInvitationDto(
    Guid Id,
    Guid GroupId,
    string? ProjectTitle,
    string AcademicSessionName,
    string InvitedByName,
    string InvitedStudentName,
    string InvitedStudentRegistrationNumber,
    string Status,
    DateTimeOffset CreatedAt,
    DateTimeOffset? RespondedAt);

public sealed record InvitationsOverviewDto(
    IReadOnlyList<GroupInvitationDto> Received,
    IReadOnlyList<GroupInvitationDto> Sent);
