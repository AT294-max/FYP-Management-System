using System.Security.Claims;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Dtos;
using FYPManagementSystem.Api.Models.Audit;
using FYPManagementSystem.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api/admin/users")]
[Authorize(Policy = AdminAuthorization.PolicyName)]
public sealed class AdminUsersController : ControllerBase
{
    private const int DefaultPageSize = 20;
    private const int MaximumPageSize = 100;
    private const int MaximumSearchLength = 100;

    private readonly ApplicationDbContext _dbContext;
    private readonly ISupabaseAuthAdminService _supabaseAdmin;
    private readonly IConfiguration _configuration;

    public AdminUsersController(
        ApplicationDbContext dbContext,
        ISupabaseAuthAdminService supabaseAdmin,
        IConfiguration configuration)
    {
        _dbContext = dbContext;
        _supabaseAdmin = supabaseAdmin;
        _configuration = configuration;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResponse<AdminUserListItemDto>>> GetUsers(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = DefaultPageSize,
        [FromQuery] string? search = null,
        [FromQuery] string? role = null,
        [FromQuery] bool? isActive = null,
        [FromQuery] string? sortDir = "asc",
        CancellationToken cancellationToken = default)
    {
        if (page < 1)
        {
            return BadRequestProblem("Invalid page", "Page must be greater than or equal to 1.");
        }

        if (pageSize < 1 || pageSize > MaximumPageSize)
        {
            return BadRequestProblem("Invalid page size", $"Page size must be between 1 and {MaximumPageSize}.");
        }

        if ((long)(page - 1) * pageSize > int.MaxValue)
        {
            return BadRequestProblem("Invalid page", "The requested page is too large.");
        }

        if (search?.Length > MaximumSearchLength)
        {
            return BadRequestProblem("Invalid search value", $"Search must not exceed {MaximumSearchLength} characters.");
        }

        string? normalizedRole = null;
        if (!string.IsNullOrWhiteSpace(role))
        {
            normalizedRole = role.Trim().ToLowerInvariant();
            if (normalizedRole is not ("student" or "advisor" or "admin"))
            {
                return BadRequestProblem("Invalid role filter", "Role must be student, advisor, or admin.");
            }
        }

        var query =
            from user in _dbContext.Users.AsNoTracking()
            join student in _dbContext.Students.AsNoTracking() on user.Id equals student.UserId into studentGroup
            from student in studentGroup.DefaultIfEmpty()
            join advisor in _dbContext.Advisors.AsNoTracking() on user.Id equals advisor.UserId into advisorGroup
            from advisor in advisorGroup.DefaultIfEmpty()
            select new
            {
                user.Id,
                StudentId = student == null ? (Guid?)null : student.Id,
                AdvisorId = advisor == null ? (Guid?)null : advisor.Id,
                user.FullName,
                user.Email,
                user.Role,
                user.IsActive,
                RegistrationNumber = student == null ? null : student.RegistrationNumber,
                Department = student != null
                    ? student.Department
                    : advisor != null
                        ? advisor.Department
                        : null,
                Designation = advisor == null ? null : advisor.Designation,
                user.CreatedAt,
                user.UpdatedAt
            };

        if (normalizedRole is not null)
        {
            query = query.Where(x => x.Role.ToLower() == normalizedRole);
        }

        if (isActive.HasValue)
        {
            query = query.Where(x => x.IsActive == isActive.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var pattern = $"%{EscapeLikePattern(search.Trim())}%";
            query = query.Where(x =>
                EF.Functions.ILike(x.FullName, pattern, "\\") ||
                EF.Functions.ILike(x.Email, pattern, "\\") ||
                (x.RegistrationNumber != null && EF.Functions.ILike(x.RegistrationNumber, pattern, "\\")));
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var descending = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        var ordered = descending
            ? query.OrderByDescending(x => x.FullName).ThenByDescending(x => x.Id)
            : query.OrderBy(x => x.FullName).ThenBy(x => x.Id);

        var items = await ordered
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x => new AdminUserListItemDto(
                x.Id,
                x.StudentId,
                x.AdvisorId,
                x.FullName,
                x.Email,
                x.Role,
                x.IsActive,
                x.RegistrationNumber,
                x.Department,
                x.Designation,
                x.CreatedAt,
                x.UpdatedAt))
            .ToListAsync(cancellationToken);

        var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);
        return Ok(new PagedResponse<AdminUserListItemDto>(items, page, pageSize, totalCount, totalPages));
    }

    [HttpGet("{userId:guid}")]
    public async Task<ActionResult<AdminUserDetailDto>> GetUserDetails(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var user = await _dbContext.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user is null) return NotFound();

        var student = await _dbContext.Students
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.UserId == userId, cancellationToken);
        var advisor = await _dbContext.Advisors
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.UserId == userId, cancellationToken);

        var records = await GetAssociatedRecordsSummaryAsync(userId, student?.Id, advisor?.Id, cancellationToken);
        var (canDelete, restrictionReason) = EvaluatePermanentDeletion(user.Id, user.Role, records);

        return Ok(new AdminUserDetailDto(
            user.Id,
            student?.Id,
            advisor?.Id,
            user.FullName,
            user.Email,
            user.Role,
            user.IsActive,
            student?.RegistrationNumber,
            student?.Department ?? advisor?.Department,
            advisor?.Designation,
            user.CreatedAt,
            user.UpdatedAt,
            records,
            canDelete,
            restrictionReason));
    }

    [HttpPatch("{userId:guid}/status")]
    [EnableRateLimiting("sensitive-admin")]
    public async Task<ActionResult<AdminUserListItemDto>> UpdateUserStatus(
        Guid userId,
        [FromBody] UpdateUserStatusRequest request,
        CancellationToken cancellationToken)
    {
        var currentUserId = TryGetCurrentUserId();
        if (currentUserId == userId && !request.IsActive)
        {
            return BadRequestProblem(
                "Cannot deactivate own account",
                "Administrators cannot deactivate their own account.");
        }

        var user = await _dbContext.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user is null) return NotFound();

        if (user.Role == "admin")
        {
            return BadRequestProblem(
                "Unsupported role operation",
                "Administrator accounts cannot be deactivated or reactivated from this endpoint.");
        }

        var student = await _dbContext.Students.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId, cancellationToken);
        var advisor = await _dbContext.Advisors.AsNoTracking().FirstOrDefaultAsync(a => a.UserId == userId, cancellationToken);

        if (!request.IsActive && advisor is not null)
        {
            var hasActiveGroups = await _dbContext.AdvisorAssignments
                .AsNoTracking()
                .AnyAsync(a => a.AdvisorId == advisor.Id && a.EndedAt == null, cancellationToken);
            if (hasActiveGroups)
            {
                return Conflict(new ProblemDetails
                {
                    Title = "Advisor has active group assignments",
                    Detail = "Reassign this advisor's active groups before deactivating their account.",
                    Status = StatusCodes.Status409Conflict
                });
            }
        }

        var now = DateTimeOffset.UtcNow;
        user.IsActive = request.IsActive;
        user.UpdatedAt = now;

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = currentUserId,
            Action = request.IsActive ? "Reactivated user account" : "Deactivated user account",
            EntityType = "User",
            EntityId = user.Id,
            Details = $"{(request.IsActive ? "Reactivated" : "Deactivated")} {user.Role} account for {user.FullName}.",
            CreatedAt = now
        });

        await using var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);

        var authResult = await _supabaseAdmin.SetUserBannedAsync(user.Id, !request.IsActive, cancellationToken);
        if (!authResult.Succeeded)
        {
            await transaction.RollbackAsync(CancellationToken.None);
            return StatusCode(authResult.StatusCode, new ProblemDetails
            {
                Title = authResult.ErrorTitle ?? "Authentication status update failed",
                Detail = authResult.ErrorDetail ?? "Could not synchronize account status with authentication provider.",
                Status = authResult.StatusCode
            });
        }

        await transaction.CommitAsync(cancellationToken);

        return Ok(new AdminUserListItemDto(
            user.Id,
            student?.Id,
            advisor?.Id,
            user.FullName,
            user.Email,
            user.Role,
            user.IsActive,
            student?.RegistrationNumber,
            student?.Department ?? advisor?.Department,
            advisor?.Designation,
            user.CreatedAt,
            user.UpdatedAt));
    }

    [HttpDelete("{userId:guid}")]
    [EnableRateLimiting("sensitive-admin")]
    public async Task<IActionResult> DeleteUser(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var currentUserId = TryGetCurrentUserId();
        if (currentUserId == userId)
        {
            return BadRequestProblem(
                "Cannot delete own account",
                "Administrators cannot delete their own account.");
        }

        var user = await _dbContext.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user is null) return NotFound();

        if (user.Role == "admin")
        {
            return BadRequestProblem(
                "Unsupported role deletion",
                "Administrator accounts cannot be deleted from user management.");
        }

        var student = await _dbContext.Students.FirstOrDefaultAsync(s => s.UserId == userId, cancellationToken);
        var advisor = await _dbContext.Advisors.FirstOrDefaultAsync(a => a.UserId == userId, cancellationToken);

        var records = await GetAssociatedRecordsSummaryAsync(userId, student?.Id, advisor?.Id, cancellationToken);
        var (canDelete, restrictionReason) = EvaluatePermanentDeletion(user.Id, user.Role, records);
        if (!canDelete)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Cannot permanently delete user with academic records",
                Detail = restrictionReason ?? "This user has associated academic records. Deactivate the account instead to preserve historical data.",
                Status = StatusCodes.Status409Conflict
            });
        }

        // Step 1: Ban the user in Supabase Auth before modifying PostgreSQL so they cannot sign in or refresh tokens.
        var banResult = await _supabaseAdmin.SetUserBannedAsync(userId, true, cancellationToken);
        if (!banResult.Succeeded)
        {
            return StatusCode(banResult.StatusCode, new ProblemDetails
            {
                Title = banResult.ErrorTitle ?? "Authentication lock failed",
                Detail = banResult.ErrorDetail ?? "Could not lock user in Supabase Auth before deletion.",
                Status = banResult.StatusCode
            });
        }

        // Step 2: Remove application profile and commit PostgreSQL transaction BEFORE deleting from auth.users
        // so FK_Users_auth_users_Id does not block or deadlock Supabase Auth's DELETE on auth.users.
        await using var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken);
        try
        {
            var notifications = await _dbContext.Notifications
                .Where(n => n.UserId == userId)
                .ToListAsync(cancellationToken);
            if (notifications.Count > 0)
            {
                _dbContext.Notifications.RemoveRange(notifications);
            }

            var actorLogs = await _dbContext.AuditLogs
                .Where(a => a.ActorUserId == userId)
                .ToListAsync(cancellationToken);
            foreach (var log in actorLogs)
            {
                log.ActorUserId = null;
            }

            if (student is not null) _dbContext.Students.Remove(student);
            if (advisor is not null) _dbContext.Advisors.Remove(advisor);
            _dbContext.Users.Remove(user);

            _dbContext.AuditLogs.Add(new AuditLog
            {
                Id = Guid.NewGuid(),
                ActorUserId = currentUserId,
                Action = "Deleted user account",
                EntityType = "User",
                EntityId = user.Id,
                Details = $"Permanently deleted {user.Role} account for {user.FullName} ({user.Email}).",
                CreatedAt = DateTimeOffset.UtcNow
            });

            await _dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        catch
        {
            await transaction.RollbackAsync(CancellationToken.None);
            if (user.IsActive)
            {
                await _supabaseAdmin.SetUserBannedAsync(userId, false, CancellationToken.None);
            }
            throw;
        }

        // Step 3: Delete user from Supabase Auth (with one retry on transient failure).
        var authResult = await _supabaseAdmin.DeleteUserStrictAsync(userId, cancellationToken);
        if (!authResult.Succeeded)
        {
            authResult = await _supabaseAdmin.DeleteUserStrictAsync(userId, cancellationToken);
        }

        if (!authResult.Succeeded)
        {
            return StatusCode(authResult.StatusCode, new ProblemDetails
            {
                Title = authResult.ErrorTitle ?? "Authentication removal incomplete",
                Detail = $"{authResult.ErrorDetail ?? "Could not remove user from Supabase Auth."} The application profile has been removed and the authentication account is disabled.",
                Status = authResult.StatusCode
            });
        }

        return NoContent();
    }

    [HttpPost("{userId:guid}/password-reset")]
    [EnableRateLimiting("sensitive-admin")]
    public async Task<ActionResult<PasswordResetInitiatedDto>> InitiatePasswordReset(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var user = await _dbContext.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user is null) return NotFound();

        if (user.Role is not ("student" or "advisor"))
        {
            return BadRequestProblem(
                "Unsupported role",
                "Password resets can only be initiated for student and advisor accounts.");
        }

        if (!user.IsActive)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Account is deactivated",
                Detail = "Reactivate this account before initiating a password reset.",
                Status = StatusCodes.Status409Conflict
            });
        }

        var redirectTo = _configuration["Supabase:PasswordResetRedirectUrl"]
            ?? _configuration["SUPABASE_PASSWORD_RESET_REDIRECT_URL"];

        if (string.IsNullOrWhiteSpace(redirectTo))
        {
            var firstOrigin = _configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
                ?.FirstOrDefault(origin => !string.IsNullOrWhiteSpace(origin))
                ?.Trim()
                .TrimEnd('/');
            if (!string.IsNullOrWhiteSpace(firstOrigin))
            {
                redirectTo = $"{firstOrigin}/reset-password";
            }
        }

        var result = await _supabaseAdmin.SendPasswordResetEmailAsync(user.Email, redirectTo, cancellationToken);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new ProblemDetails
            {
                Title = result.ErrorTitle ?? "Password reset failed",
                Detail = result.ErrorDetail ?? "Could not initiate password reset.",
                Status = result.StatusCode
            });
        }

        var now = DateTimeOffset.UtcNow;
        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = TryGetCurrentUserId(),
            Action = "Initiated password reset",
            EntityType = "User",
            EntityId = user.Id,
            Details = $"Initiated secure password reset email for {user.Role} {user.FullName}.",
            CreatedAt = now
        });
        await _dbContext.SaveChangesAsync(cancellationToken);

        return Ok(new PasswordResetInitiatedDto(
            user.Id,
            user.Email,
            $"A secure password-reset email has been sent to {user.Email}.",
            now));
    }

    private async Task<AdminUserAssociatedRecordsDto> GetAssociatedRecordsSummaryAsync(
        Guid userId,
        Guid? studentId,
        Guid? advisorId,
        CancellationToken cancellationToken)
    {
        var groupMemberships = studentId.HasValue
            ? await _dbContext.GroupMembers.AsNoTracking().CountAsync(gm => gm.StudentId == studentId.Value, cancellationToken)
            : 0;

        var createdGroups = await _dbContext.FypGroups
            .AsNoTracking()
            .CountAsync(g => g.CreatedByUserId == userId || g.ApprovedByUserId == userId, cancellationToken);

        var activeAdvisorAssignments = advisorId.HasValue
            ? await _dbContext.AdvisorAssignments.AsNoTracking().CountAsync(aa => aa.AdvisorId == advisorId.Value && aa.EndedAt == null, cancellationToken)
            : 0;

        var totalAdvisorAssignments = advisorId.HasValue
            ? await _dbContext.AdvisorAssignments.AsNoTracking().CountAsync(aa => aa.AdvisorId == advisorId.Value, cancellationToken)
            : 0;

        var submissions = await _dbContext.Submissions
            .AsNoTracking()
            .CountAsync(s => s.SubmittedByUserId == userId, cancellationToken);

        var reviews = advisorId.HasValue
            ? await _dbContext.Reviews.AsNoTracking().CountAsync(r => r.AdvisorId == advisorId.Value, cancellationToken)
            : 0;

        var evaluations = advisorId.HasValue
            ? await _dbContext.Evaluations.AsNoTracking().CountAsync(e => e.AdvisorId == advisorId.Value, cancellationToken)
            : 0;

        var invitations = await _dbContext.GroupInvitations
            .AsNoTracking()
            .CountAsync(gi => gi.InvitedByUserId == userId || (studentId.HasValue && gi.InvitedStudentId == studentId.Value), cancellationToken);

        var assignedByCount = await _dbContext.AdvisorAssignments
            .AsNoTracking()
            .CountAsync(aa => aa.AssignedByUserId == userId, cancellationToken);
        var guidelineCount = await _dbContext.GuidelineDocuments
            .AsNoTracking()
            .CountAsync(g => g.UploadedByUserId == userId, cancellationToken);
        var correctionCount = await _dbContext.EvaluationCorrections
            .AsNoTracking()
            .CountAsync(c => c.RequestedByUserId == userId || c.ApprovedByUserId == userId, cancellationToken);
        var deadlineReqCount = advisorId.HasValue
            ? await _dbContext.DeadlineChangeRequests.AsNoTracking().CountAsync(d => d.RequestedByAdvisorId == advisorId.Value || d.ReviewedByUserId == userId, cancellationToken)
            : await _dbContext.DeadlineChangeRequests.AsNoTracking().CountAsync(d => d.ReviewedByUserId == userId, cancellationToken);

        var otherAcademicRecords = assignedByCount + guidelineCount + correctionCount + deadlineReqCount;

        return new AdminUserAssociatedRecordsDto(
            groupMemberships,
            createdGroups,
            activeAdvisorAssignments,
            totalAdvisorAssignments,
            submissions,
            reviews,
            evaluations,
            invitations,
            otherAcademicRecords);
    }

    private (bool CanDelete, string? Reason) EvaluatePermanentDeletion(
        Guid targetUserId,
        string role,
        AdminUserAssociatedRecordsDto records)
    {
        if (TryGetCurrentUserId() == targetUserId)
        {
            return (false, "You cannot permanently delete your own account.");
        }

        if (role == "admin")
        {
            return (false, "Administrator accounts cannot be permanently deleted.");
        }

        var hasHistoricalRecords =
            records.GroupMembershipsCount > 0 ||
            records.CreatedGroupsCount > 0 ||
            records.TotalAdvisorAssignmentsCount > 0 ||
            records.SubmissionsCount > 0 ||
            records.ReviewsCount > 0 ||
            records.EvaluationsCount > 0 ||
            records.InvitationsCount > 0 ||
            records.OtherAcademicRecordsCount > 0;

        if (hasHistoricalRecords)
        {
            return (false, "This user has associated FYP groups, submissions, evaluations, or academic records. Deactivate the account instead to preserve academic history.");
        }

        return (true, null);
    }

    private Guid? TryGetCurrentUserId()
    {
        var subject = User.FindFirst("sub")?.Value ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return Guid.TryParse(subject, out var userId) ? userId : null;
    }

    private static BadRequestObjectResult BadRequestProblem(string title, string detail) =>
        new(new ProblemDetails
        {
            Title = title,
            Detail = detail,
            Status = StatusCodes.Status400BadRequest
        });

    private static string EscapeLikePattern(string value) =>
        value
            .Replace("\\", "\\\\")
            .Replace("%", "\\%")
            .Replace("_", "\\_");
}
