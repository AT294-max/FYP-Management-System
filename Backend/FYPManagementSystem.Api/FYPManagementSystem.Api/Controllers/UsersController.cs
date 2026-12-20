using FYPManagementSystem.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api/users")]
[Authorize]
public sealed class UsersController : ControllerBase
{
    private readonly ApplicationDbContext _dbContext;

    public UsersController(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    [HttpGet("me")]
    public async Task<ActionResult<UserProfileDto>> GetCurrentUser(CancellationToken cancellationToken)
    {
        var subject = User.FindFirst("sub")?.Value
            ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!Guid.TryParse(subject, out var userId))
        {
            return Unauthorized();
        }

        var user = await _dbContext.Users
            .AsNoTracking()
            .Where(applicationUser => applicationUser.Id == userId)
            .Select(applicationUser => new
            {
                applicationUser.Id,
                applicationUser.FullName,
                applicationUser.Email,
                applicationUser.Role,
                applicationUser.IsActive
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (user is null)
        {
            return NotFound();
        }

        if (!user.IsActive)
        {
            return Forbid();
        }

        return Ok(new UserProfileDto(user.Id, user.FullName, user.Email, user.Role));
    }
}

public sealed record UserProfileDto(Guid Id, string FullName, string Email, string Role);
