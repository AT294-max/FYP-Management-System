using System.Security.Claims;
using FYPManagementSystem.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Authorization;

public static class AdminAuthorization
{
    public const string PolicyName = "ApplicationAdmin";
}

public static class StudentAuthorization
{
    public const string PolicyName = "ApplicationStudent";
}

public static class AdvisorAuthorization
{
    public const string PolicyName = "ApplicationAdvisor";
}

public static class ActiveUserAuthorization
{
    public const string PolicyName = "ActiveApplicationUser";
}

public sealed class AdminRequirement : IAuthorizationRequirement;
public sealed class StudentRequirement : IAuthorizationRequirement;
public sealed class AdvisorRequirement : IAuthorizationRequirement;
public sealed class ActiveUserRequirement : IAuthorizationRequirement;

public sealed class AdminAuthorizationHandler : AuthorizationHandler<AdminRequirement>
{
    private readonly ApplicationDbContext _dbContext;

    public AdminAuthorizationHandler(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        AdminRequirement requirement)
    {
        var subject = context.User.FindFirst("sub")?.Value
            ?? context.User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

        if (!Guid.TryParse(subject, out var userId))
        {
            return;
        }

        var isActiveAdmin = await _dbContext.Users
            .AsNoTracking()
            .AnyAsync(user => user.Id == userId && user.IsActive && user.Role == "admin");

        if (isActiveAdmin)
        {
            context.Succeed(requirement);
        }
    }
}

public sealed class StudentAuthorizationHandler : AuthorizationHandler<StudentRequirement>
{
    private readonly ApplicationDbContext _dbContext;

    public StudentAuthorizationHandler(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        StudentRequirement requirement)
    {
        var subject = context.User.FindFirst("sub")?.Value
            ?? context.User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

        if (!Guid.TryParse(subject, out var userId))
        {
            return;
        }

        var isActiveStudent = await _dbContext.Users
            .AsNoTracking()
            .AnyAsync(user => user.Id == userId && user.IsActive && user.Role == "student");

        if (isActiveStudent)
        {
            context.Succeed(requirement);
        }
    }
}

public sealed class AdvisorAuthorizationHandler : AuthorizationHandler<AdvisorRequirement>
{
    private readonly ApplicationDbContext _dbContext;

    public AdvisorAuthorizationHandler(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        AdvisorRequirement requirement)
    {
        var subject = context.User.FindFirst("sub")?.Value
            ?? context.User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

        if (!Guid.TryParse(subject, out var userId)) return;

        var isActiveAdvisor = await _dbContext.Advisors
            .AsNoTracking()
            .AnyAsync(advisor => advisor.UserId == userId && advisor.User.IsActive && advisor.User.Role == "advisor");

        if (isActiveAdvisor) context.Succeed(requirement);
    }
}

public sealed class ActiveUserAuthorizationHandler : AuthorizationHandler<ActiveUserRequirement>
{
    private readonly ApplicationDbContext _dbContext;

    public ActiveUserAuthorizationHandler(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        ActiveUserRequirement requirement)
    {
        var subject = context.User.FindFirst("sub")?.Value
            ?? context.User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

        if (!Guid.TryParse(subject, out var userId))
        {
            return;
        }

        var isActive = await _dbContext.Users
            .AsNoTracking()
            .AnyAsync(user => user.Id == userId && user.IsActive);

        if (isActive)
        {
            context.Succeed(requirement);
        }
    }
}
