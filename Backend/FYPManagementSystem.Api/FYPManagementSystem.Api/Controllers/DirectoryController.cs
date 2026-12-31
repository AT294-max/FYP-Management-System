using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Dtos;
using FYPManagementSystem.Api.Models.Audit;
using FYPManagementSystem.Api.Models.Identity;
using FYPManagementSystem.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api")]
[Authorize(Policy = AdminAuthorization.PolicyName)]
public sealed class DirectoryController : ControllerBase
{
    private const int DefaultPageSize = 20;
    private const int MaximumPageSize = 100;
    private const int MaximumSearchLength = 100;
    private static readonly EmailAddressAttribute EmailValidator = new();

    private readonly ApplicationDbContext _dbContext;
    private readonly ISupabaseAuthAdminService _supabaseAdmin;

    public DirectoryController(
        ApplicationDbContext dbContext,
        ISupabaseAuthAdminService supabaseAdmin)
    {
        _dbContext = dbContext;
        _supabaseAdmin = supabaseAdmin;
    }

    [HttpGet("students")]
    public async Task<ActionResult<PagedResponse<StudentListItemDto>>> GetStudents(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = DefaultPageSize,
        [FromQuery] string? search = null,
        [FromQuery] string? department = null,
        [FromQuery] bool? isActive = null,
        [FromQuery] string? sortDir = "asc",
        CancellationToken cancellationToken = default)
    {
        if (!ValidatePaging(page, pageSize, search, out var validationError))
        {
            return validationError!;
        }

        var query =
            from student in _dbContext.Students.AsNoTracking()
            join user in _dbContext.Users.AsNoTracking()
                on student.UserId equals user.Id
            select new
            {
                Student = student,
                User = user
            };

        if (!string.IsNullOrWhiteSpace(search))
        {
            var pattern = $"%{EscapeLikePattern(search.Trim())}%";

            query = query.Where(x =>
                EF.Functions.ILike(x.User.FullName, pattern, "\\") ||
                EF.Functions.ILike(x.User.Email, pattern, "\\") ||
                EF.Functions.ILike(x.Student.RegistrationNumber, pattern, "\\"));
        }

        if (!string.IsNullOrWhiteSpace(department))
        {
            if (department.Length > 150)
            {
                return BadRequest(new ProblemDetails
                {
                    Title = "Invalid department filter",
                    Detail = "Department must not exceed 150 characters.",
                    Status = StatusCodes.Status400BadRequest
                });
            }

            var departmentPattern = $"%{EscapeLikePattern(department.Trim())}%";

            query = query.Where(x =>
                EF.Functions.ILike(x.Student.Department, departmentPattern, "\\"));
        }

        if (isActive.HasValue)
        {
            query = query.Where(x =>
                x.User.IsActive == isActive.Value);
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var descending = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        var orderedQuery = descending
            ? query.OrderByDescending(x => x.Student.RegistrationNumber).ThenByDescending(x => x.Student.Id)
            : query.OrderBy(x => x.Student.RegistrationNumber).ThenBy(x => x.Student.Id);

        var items = await orderedQuery
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x => new StudentListItemDto(
                x.Student.Id,
                x.Student.RegistrationNumber,
                x.Student.Department,
                x.User.FullName,
                x.User.Email,
                x.User.IsActive))
            .ToListAsync(cancellationToken);

        return Ok(CreatePage(items, page, pageSize, totalCount));
    }

    [HttpPost("students")]
    public async Task<ActionResult<StudentListItemDto>> CreateStudent(
        [FromBody] CreateStudentRequest request,
        CancellationToken cancellationToken)
    {
        var fullName = request.FullName?.Trim() ?? string.Empty;
        var email = request.Email?.Trim().ToLowerInvariant() ?? string.Empty;
        var password = request.Password ?? string.Empty;
        var registrationNumber = request.RegistrationNumber?.Trim().ToUpperInvariant() ?? string.Empty;
        var department = request.Department?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(fullName) || fullName.Length > 150)
        {
            return BadRequestProblem("Invalid full name", "Full name is required and must not exceed 150 characters.");
        }

        if (string.IsNullOrWhiteSpace(email) || email.Length > 255 || !EmailValidator.IsValid(email))
        {
            return BadRequestProblem("Invalid email address", "A valid email address (max 255 characters) is required.");
        }

        if (password.Length is < 6 or > 128)
        {
            return BadRequestProblem("Invalid password", "Temporary password must be between 6 and 128 characters.");
        }

        if (string.IsNullOrWhiteSpace(registrationNumber) || registrationNumber.Length > 50)
        {
            return BadRequestProblem("Invalid registration number", "Registration number is required and must not exceed 50 characters.");
        }

        if (string.IsNullOrWhiteSpace(department) || department.Length > 150)
        {
            return BadRequestProblem("Invalid department", "Department is required and must not exceed 150 characters.");
        }

        var emailExists = await _dbContext.Users
            .AsNoTracking()
            .AnyAsync(user => user.Email.ToLower() == email, cancellationToken);
        if (emailExists)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Email already exists",
                Detail = "A portal account with this email already exists.",
                Status = StatusCodes.Status409Conflict
            });
        }

        var regNoExists = await _dbContext.Students
            .AsNoTracking()
            .AnyAsync(student => student.RegistrationNumber.ToLower() == registrationNumber.ToLower(), cancellationToken);
        if (regNoExists)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Registration number already exists",
                Detail = "A student with this registration number already exists.",
                Status = StatusCodes.Status409Conflict
            });
        }

        var authResult = await _supabaseAdmin.CreateUserAsync(email, password, fullName, "student", cancellationToken);
        if (!authResult.Succeeded || !authResult.UserId.HasValue)
        {
            return StatusCode(authResult.StatusCode, new ProblemDetails
            {
                Title = authResult.ErrorTitle ?? "Supabase Auth error",
                Detail = authResult.ErrorDetail ?? "Could not create Supabase Auth user.",
                Status = authResult.StatusCode
            });
        }

        var now = DateTimeOffset.UtcNow;
        var userId = authResult.UserId.Value;
        var user = new User
        {
            Id = userId,
            FullName = fullName,
            Email = email,
            Role = "student",
            IsActive = true,
            CreatedAt = now
        };
        var student = new Student
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            RegistrationNumber = registrationNumber,
            Department = department
        };

        try
        {
            await using var transaction = _dbContext.Database.CurrentTransaction is null
                ? await _dbContext.Database.BeginTransactionAsync(cancellationToken)
                : null;
            _dbContext.Users.Add(user);
            _dbContext.Students.Add(student);
            _dbContext.AuditLogs.Add(new AuditLog
            {
                Id = Guid.NewGuid(),
                ActorUserId = TryGetCurrentUserId(),
                Action = "Created student",
                EntityType = "Student",
                EntityId = student.Id,
                Details = $"Created student {fullName} ({registrationNumber}) in {department}.",
                CreatedAt = now
            });

            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction is not null) await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            await _supabaseAdmin.DeleteUserAsync(userId, CancellationToken.None);
            return Conflict(new ProblemDetails
            {
                Title = "Student profile conflicts with existing record",
                Detail = "Email or registration number is already in use.",
                Status = StatusCodes.Status409Conflict
            });
        }
        catch
        {
            await _supabaseAdmin.DeleteUserAsync(userId, CancellationToken.None);
            throw;
        }

        return StatusCode(
            StatusCodes.Status201Created,
            new StudentListItemDto(student.Id, student.RegistrationNumber, student.Department, user.FullName, user.Email, user.IsActive));
    }

    [HttpPut("students/{studentId:guid}")]
    public async Task<ActionResult<StudentListItemDto>> UpdateStudent(
        Guid studentId,
        [FromBody] UpdateStudentRequest request,
        CancellationToken cancellationToken)
    {
        var fullName = request.FullName?.Trim() ?? string.Empty;
        var registrationNumber = request.RegistrationNumber?.Trim().ToUpperInvariant() ?? string.Empty;
        var department = request.Department?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(fullName) || fullName.Length > 150)
        {
            return BadRequestProblem("Invalid full name", "Full name is required and must not exceed 150 characters.");
        }

        if (string.IsNullOrWhiteSpace(registrationNumber) || registrationNumber.Length > 50)
        {
            return BadRequestProblem("Invalid registration number", "Registration number is required and must not exceed 50 characters.");
        }

        if (string.IsNullOrWhiteSpace(department) || department.Length > 150)
        {
            return BadRequestProblem("Invalid department", "Department is required and must not exceed 150 characters.");
        }

        // Blank means "keep the current password".
        var changePassword = !string.IsNullOrEmpty(request.NewPassword);
        if (changePassword && request.NewPassword!.Length is (< 6 or > 128))
        {
            return BadRequestProblem("Invalid password", "New password must be between 6 and 128 characters.");
        }

        var student = await _dbContext.Students
            .Include(s => s.User)
            .FirstOrDefaultAsync(s => s.Id == studentId, cancellationToken);
        if (student is null) return NotFound();

        var regConflict = await _dbContext.Students
            .AsNoTracking()
            .AnyAsync(s => s.Id != studentId && s.RegistrationNumber.ToLower() == registrationNumber.ToLower(), cancellationToken);
        if (regConflict)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Registration number already exists",
                Detail = "Another student already uses this registration number.",
                Status = StatusCodes.Status409Conflict
            });
        }

        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(cancellationToken)
            : null;
        var now = DateTimeOffset.UtcNow;
        student.User.FullName = fullName;
        student.User.IsActive = request.IsActive;
        student.User.UpdatedAt = now;
        student.RegistrationNumber = registrationNumber;
        student.Department = department;

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = TryGetCurrentUserId(),
            Action = "Updated student",
            EntityType = "Student",
            EntityId = student.Id,
            Details = $"Updated student {fullName} ({registrationNumber}): {(request.IsActive ? "active" : "inactive")}{(changePassword ? ", password changed" : "")}.",
            CreatedAt = now
        });

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            if (changePassword)
            {
                // Before commit, so a rejected password rolls back the profile changes too.
                var authResult = await _supabaseAdmin.UpdatePasswordAsync(student.UserId, request.NewPassword!, cancellationToken);
                if (!authResult.Succeeded)
                {
                    return StatusCode(authResult.StatusCode, new ProblemDetails
                    {
                        Title = authResult.ErrorTitle,
                        Detail = authResult.ErrorDetail,
                        Status = authResult.StatusCode
                    });
                }
            }
            if (transaction is not null) await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Student update conflicts with existing record",
                Detail = "Registration number is already in use.",
                Status = StatusCodes.Status409Conflict
            });
        }

        return Ok(new StudentListItemDto(student.Id, student.RegistrationNumber, student.Department, student.User.FullName, student.User.Email, student.User.IsActive));
    }

    [HttpGet("advisors")]
    public async Task<ActionResult<PagedResponse<AdvisorListItemDto>>> GetAdvisors(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = DefaultPageSize,
        [FromQuery] string? search = null,
        [FromQuery] string? department = null,
        [FromQuery] bool? isActive = null,
        [FromQuery] string? sortDir = "asc",
        CancellationToken cancellationToken = default)
    {
        if (!ValidatePaging(page, pageSize, search, out var validationError))
        {
            return validationError!;
        }

        var query =
            from advisor in _dbContext.Advisors.AsNoTracking()
            join user in _dbContext.Users.AsNoTracking()
                on advisor.UserId equals user.Id
            select new
            {
                Advisor = advisor,
                User = user
            };

        if (!string.IsNullOrWhiteSpace(search))
        {
            var pattern = $"%{EscapeLikePattern(search.Trim())}%";

            query = query.Where(x =>
                EF.Functions.ILike(x.User.FullName, pattern, "\\") ||
                EF.Functions.ILike(x.User.Email, pattern, "\\") ||
                EF.Functions.ILike(x.Advisor.Department, pattern, "\\") ||
                EF.Functions.ILike(x.Advisor.Designation, pattern, "\\"));
        }

        if (!string.IsNullOrWhiteSpace(department))
        {
            if (department.Length > 150)
            {
                return BadRequest(new ProblemDetails
                {
                    Title = "Invalid department filter",
                    Detail = "Department must not exceed 150 characters.",
                    Status = StatusCodes.Status400BadRequest
                });
            }

            var departmentPattern = $"%{EscapeLikePattern(department.Trim())}%";

            query = query.Where(x =>
                EF.Functions.ILike(x.Advisor.Department, departmentPattern, "\\"));
        }

        if (isActive.HasValue)
        {
            query = query.Where(x =>
                x.User.IsActive == isActive.Value);
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var descending = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        var orderedQuery = descending
            ? query.OrderByDescending(x => x.User.FullName).ThenByDescending(x => x.Advisor.Id)
            : query.OrderBy(x => x.User.FullName).ThenBy(x => x.Advisor.Id);

        var items = await orderedQuery
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x => new AdvisorListItemDto(
                x.Advisor.Id,
                x.User.FullName,
                x.User.Email,
                x.Advisor.Department,
                x.Advisor.Designation,
                x.User.IsActive))
            .ToListAsync(cancellationToken);

        return Ok(CreatePage(items, page, pageSize, totalCount));
    }

    [HttpPost("advisors")]
    public async Task<ActionResult<AdvisorListItemDto>> CreateAdvisor(
        [FromBody] CreateAdvisorRequest request,
        CancellationToken cancellationToken)
    {
        var fullName = request.FullName?.Trim() ?? string.Empty;
        var email = request.Email?.Trim().ToLowerInvariant() ?? string.Empty;
        var password = request.Password ?? string.Empty;
        var department = request.Department?.Trim() ?? string.Empty;
        var designation = request.Designation?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(fullName) || fullName.Length > 150)
        {
            return BadRequestProblem("Invalid full name", "Full name is required and must not exceed 150 characters.");
        }

        if (string.IsNullOrWhiteSpace(email) || email.Length > 255 || !EmailValidator.IsValid(email))
        {
            return BadRequestProblem("Invalid email address", "A valid email address (max 255 characters) is required.");
        }

        if (password.Length is < 6 or > 128)
        {
            return BadRequestProblem("Invalid password", "Temporary password must be between 6 and 128 characters.");
        }

        if (string.IsNullOrWhiteSpace(department) || department.Length > 150)
        {
            return BadRequestProblem("Invalid department", "Department is required and must not exceed 150 characters.");
        }

        if (string.IsNullOrWhiteSpace(designation) || designation.Length > 100)
        {
            return BadRequestProblem("Invalid designation", "Designation is required and must not exceed 100 characters.");
        }

        var emailExists = await _dbContext.Users
            .AsNoTracking()
            .AnyAsync(user => user.Email.ToLower() == email, cancellationToken);
        if (emailExists)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Email already exists",
                Detail = "A portal account with this email already exists.",
                Status = StatusCodes.Status409Conflict
            });
        }

        var authResult = await _supabaseAdmin.CreateUserAsync(email, password, fullName, "advisor", cancellationToken);
        if (!authResult.Succeeded || !authResult.UserId.HasValue)
        {
            return StatusCode(authResult.StatusCode, new ProblemDetails
            {
                Title = authResult.ErrorTitle ?? "Supabase Auth error",
                Detail = authResult.ErrorDetail ?? "Could not create Supabase Auth user.",
                Status = authResult.StatusCode
            });
        }

        var now = DateTimeOffset.UtcNow;
        var userId = authResult.UserId.Value;
        var user = new User
        {
            Id = userId,
            FullName = fullName,
            Email = email,
            Role = "advisor",
            IsActive = true,
            CreatedAt = now
        };
        var advisor = new Advisor
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Department = department,
            Designation = designation
        };

        try
        {
            await using var transaction = _dbContext.Database.CurrentTransaction is null
                ? await _dbContext.Database.BeginTransactionAsync(cancellationToken)
                : null;
            _dbContext.Users.Add(user);
            _dbContext.Advisors.Add(advisor);
            _dbContext.AuditLogs.Add(new AuditLog
            {
                Id = Guid.NewGuid(),
                ActorUserId = TryGetCurrentUserId(),
                Action = "Created advisor",
                EntityType = "Advisor",
                EntityId = advisor.Id,
                Details = $"Created advisor {fullName} ({designation}, {department}).",
                CreatedAt = now
            });

            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction is not null) await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            await _supabaseAdmin.DeleteUserAsync(userId, CancellationToken.None);
            return Conflict(new ProblemDetails
            {
                Title = "Advisor profile conflicts with existing record",
                Detail = "Email is already in use.",
                Status = StatusCodes.Status409Conflict
            });
        }
        catch
        {
            await _supabaseAdmin.DeleteUserAsync(userId, CancellationToken.None);
            throw;
        }

        return StatusCode(
            StatusCodes.Status201Created,
            new AdvisorListItemDto(advisor.Id, user.FullName, user.Email, advisor.Department, advisor.Designation, user.IsActive));
    }

    [HttpPut("advisors/{advisorId:guid}")]
    public async Task<ActionResult<AdvisorListItemDto>> UpdateAdvisor(
        Guid advisorId,
        [FromBody] UpdateAdvisorRequest request,
        CancellationToken cancellationToken)
    {
        var fullName = request.FullName?.Trim() ?? string.Empty;
        var department = request.Department?.Trim() ?? string.Empty;
        var designation = request.Designation?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(fullName) || fullName.Length > 150)
        {
            return BadRequestProblem("Invalid full name", "Full name is required and must not exceed 150 characters.");
        }

        if (string.IsNullOrWhiteSpace(department) || department.Length > 150)
        {
            return BadRequestProblem("Invalid department", "Department is required and must not exceed 150 characters.");
        }

        if (string.IsNullOrWhiteSpace(designation) || designation.Length > 100)
        {
            return BadRequestProblem("Invalid designation", "Designation is required and must not exceed 100 characters.");
        }

        // Blank means "keep the current password".
        var changePassword = !string.IsNullOrEmpty(request.NewPassword);
        if (changePassword && request.NewPassword!.Length is (< 6 or > 128))
        {
            return BadRequestProblem("Invalid password", "New password must be between 6 and 128 characters.");
        }

        var advisor = await _dbContext.Advisors
            .Include(a => a.User)
            .FirstOrDefaultAsync(a => a.Id == advisorId, cancellationToken);
        if (advisor is null) return NotFound();

        if (!request.IsActive)
        {
            var hasActiveGroups = await _dbContext.AdvisorAssignments
                .AsNoTracking()
                .AnyAsync(a => a.AdvisorId == advisorId && a.EndedAt == null, cancellationToken);
            if (hasActiveGroups)
            {
                return Conflict(new ProblemDetails
                {
                    Title = "Advisor has active group assignments",
                    Detail = "Reassign this advisor's active groups before deactivating their profile.",
                    Status = StatusCodes.Status409Conflict
                });
            }
        }

        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(cancellationToken)
            : null;
        var now = DateTimeOffset.UtcNow;
        advisor.User.FullName = fullName;
        advisor.User.IsActive = request.IsActive;
        advisor.User.UpdatedAt = now;
        advisor.Department = department;
        advisor.Designation = designation;

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = TryGetCurrentUserId(),
            Action = "Updated advisor",
            EntityType = "Advisor",
            EntityId = advisor.Id,
            Details = $"Updated advisor {fullName} ({designation}, {department}): {(request.IsActive ? "active" : "inactive")}{(changePassword ? ", password changed" : "")}.",
            CreatedAt = now
        });

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            if (changePassword)
            {
                // Before commit, so a rejected password rolls back the profile changes too.
                var authResult = await _supabaseAdmin.UpdatePasswordAsync(advisor.UserId, request.NewPassword!, cancellationToken);
                if (!authResult.Succeeded)
                {
                    return StatusCode(authResult.StatusCode, new ProblemDetails
                    {
                        Title = authResult.ErrorTitle,
                        Detail = authResult.ErrorDetail,
                        Status = authResult.StatusCode
                    });
                }
            }
            if (transaction is not null) await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Advisor update conflicts with existing record",
                Detail = "The advisor profile could not be updated because of a conflicting record.",
                Status = StatusCodes.Status409Conflict
            });
        }

        return Ok(new AdvisorListItemDto(advisor.Id, advisor.User.FullName, advisor.User.Email, advisor.Department, advisor.Designation, advisor.User.IsActive));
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

    private static bool ValidatePaging(
        int page,
        int pageSize,
        string? search,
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

        if (search?.Length > MaximumSearchLength)
        {
            validationError = new BadRequestObjectResult(new ProblemDetails
            {
                Title = "Invalid search value",
                Detail = $"Search must be {MaximumSearchLength} characters or fewer.",
                Status = StatusCodes.Status400BadRequest
            });

            return false;
        }

        validationError = null;
        return true;
    }

    private static PagedResponse<T> CreatePage<T>(
        IReadOnlyList<T> items,
        int page,
        int pageSize,
        int totalCount)
    {
        var totalPages = (int)Math.Ceiling(
            totalCount / (double)pageSize);

        return new PagedResponse<T>(
            items,
            page,
            pageSize,
            totalCount,
            totalPages);
    }
}
