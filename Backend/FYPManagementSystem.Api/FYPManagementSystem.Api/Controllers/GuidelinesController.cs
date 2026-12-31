using System.Security.Claims;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Models.Audit;
using FYPManagementSystem.Api.Models.Guidelines;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api")]
[Authorize(Policy = ActiveUserAuthorization.PolicyName)]
public sealed class GuidelinesController : ControllerBase
{
    private readonly ApplicationDbContext _dbContext;

    public GuidelinesController(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    [HttpGet("guidelines")]
    public async Task<ActionResult<IReadOnlyList<GuidelineDto>>> GetActiveGuidelines(CancellationToken cancellationToken)
    {
        var items = await _dbContext.GuidelineDocuments
            .AsNoTracking()
            .Where(g => g.IsActive)
            .OrderByDescending(g => g.UploadedAt)
            .Select(g => new GuidelineDto(g.Id, g.Title, g.Category, g.ContentText ?? "", g.Version, g.IsActive, g.UploadedAt))
            .ToListAsync(cancellationToken);

        return Ok(items);
    }

    [HttpGet("admin/guidelines")]
    [Authorize(Policy = AdminAuthorization.PolicyName)]
    public async Task<ActionResult<IReadOnlyList<GuidelineDto>>> GetAllGuidelines(CancellationToken cancellationToken)
    {
        var items = await _dbContext.GuidelineDocuments
            .AsNoTracking()
            .OrderByDescending(g => g.UploadedAt)
            .Select(g => new GuidelineDto(g.Id, g.Title, g.Category, g.ContentText ?? "", g.Version, g.IsActive, g.UploadedAt))
            .ToListAsync(cancellationToken);

        return Ok(items);
    }

    [HttpPost("admin/guidelines")]
    [Authorize(Policy = AdminAuthorization.PolicyName)]
    public async Task<ActionResult<GuidelineDto>> CreateGuideline(
        [FromBody] CreateGuidelineRequest request,
        CancellationToken cancellationToken)
    {
        var userId = TryGetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        var title = request.Title?.Trim() ?? string.Empty;
        var category = string.IsNullOrWhiteSpace(request.Category) ? "General" : request.Category.Trim();
        var content = request.ContentText?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(title) || title.Length > 200)
        {
            return BadRequest(new ProblemDetails { Title = "Invalid title", Detail = "Title is required (max 200 chars).", Status = StatusCodes.Status400BadRequest });
        }
        if (category.Length > 100)
        {
            return BadRequest(new ProblemDetails { Title = "Invalid category", Detail = "Category must not exceed 100 chars.", Status = StatusCodes.Status400BadRequest });
        }
        if (string.IsNullOrWhiteSpace(content) || content.Length > 50000)
        {
            return BadRequest(new ProblemDetails { Title = "Invalid content", Detail = "Guideline content is required (max 50,000 chars).", Status = StatusCodes.Status400BadRequest });
        }

        var now = DateTimeOffset.UtcNow;
        var doc = new GuidelineDocument
        {
            Id = Guid.NewGuid(),
            Title = title,
            Category = category,
            ContentText = content,
            StorageKey = $"inline/{Guid.NewGuid():N}",
            Version = 1,
            UploadedByUserId = userId.Value,
            IsActive = true,
            UploadedAt = now
        };

        _dbContext.GuidelineDocuments.Add(doc);
        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = userId.Value,
            Action = "Published guideline",
            EntityType = "GuidelineDocument",
            EntityId = doc.Id,
            Details = $"Published guideline \"{doc.Title}\" ({doc.Category}).",
            CreatedAt = now
        });

        await _dbContext.SaveChangesAsync(cancellationToken);

        return StatusCode(
            StatusCodes.Status201Created,
            new GuidelineDto(doc.Id, doc.Title, doc.Category, doc.ContentText ?? "", doc.Version, doc.IsActive, doc.UploadedAt));
    }

    [HttpPut("admin/guidelines/{guidelineId:guid}")]
    [Authorize(Policy = AdminAuthorization.PolicyName)]
    public async Task<ActionResult<GuidelineDto>> UpdateGuideline(
        Guid guidelineId,
        [FromBody] UpdateGuidelineRequest request,
        CancellationToken cancellationToken)
    {
        var userId = TryGetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        var doc = await _dbContext.GuidelineDocuments.FirstOrDefaultAsync(g => g.Id == guidelineId, cancellationToken);
        if (doc is null) return NotFound();

        var title = request.Title?.Trim() ?? string.Empty;
        var category = string.IsNullOrWhiteSpace(request.Category) ? "General" : request.Category.Trim();
        var content = request.ContentText?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(title) || title.Length > 200 || category.Length > 100 ||
            string.IsNullOrWhiteSpace(content) || content.Length > 50000)
        {
            return BadRequest(new ProblemDetails { Title = "Invalid guideline fields", Status = StatusCodes.Status400BadRequest });
        }

        var now = DateTimeOffset.UtcNow;
        doc.Title = title;
        doc.Category = category;
        doc.ContentText = content;
        doc.Version += 1;
        doc.IsActive = request.IsActive;
        doc.UploadedAt = now;

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = userId.Value,
            Action = "Updated guideline",
            EntityType = "GuidelineDocument",
            EntityId = doc.Id,
            Details = $"Updated guideline \"{doc.Title}\" to v{doc.Version} (active={doc.IsActive}).",
            CreatedAt = now
        });

        await _dbContext.SaveChangesAsync(cancellationToken);

        return Ok(new GuidelineDto(doc.Id, doc.Title, doc.Category, doc.ContentText ?? "", doc.Version, doc.IsActive, doc.UploadedAt));
    }

    private Guid? TryGetCurrentUserId()
    {
        var subject = User.FindFirst("sub")?.Value ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return Guid.TryParse(subject, out var userId) ? userId : null;
    }
}

public sealed record GuidelineDto(
    Guid Id,
    string Title,
    string Category,
    string ContentText,
    int Version,
    bool IsActive,
    DateTimeOffset UploadedAt);

public sealed record CreateGuidelineRequest(string Title, string? Category, string ContentText);
public sealed record UpdateGuidelineRequest(string Title, string? Category, string ContentText, bool IsActive);
