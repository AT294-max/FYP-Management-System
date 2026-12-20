using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api/assistant")]
[Authorize(Policy = StudentAuthorization.PolicyName)]
public sealed class AssistantController : ControllerBase
{
    private const int MaximumQuestionLength = 1000;
    private readonly ApplicationDbContext _dbContext;
    private readonly GeminiAssistantService _assistantService;

    public AssistantController(ApplicationDbContext dbContext, GeminiAssistantService assistantService)
    {
        _dbContext = dbContext;
        _assistantService = assistantService;
    }

    [HttpPost("chat")]
    public async Task<ActionResult<AssistantChatResult>> Chat(
        [FromBody] AssistantChatRequest request,
        CancellationToken cancellationToken)
    {
        var question = request.Question?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(question))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Question is required",
                Detail = "Please enter a non-empty question.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        if (question.Length > MaximumQuestionLength)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Question is too long",
                Detail = $"Questions must not exceed {MaximumQuestionLength} characters.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var activeGuidelines = await _dbContext.GuidelineDocuments
            .AsNoTracking()
            .Where(g => g.IsActive && g.ContentText != null && g.ContentText != "")
            .OrderByDescending(g => g.UploadedAt)
            .ToListAsync(cancellationToken);

        var result = await _assistantService.AnswerAsync(question, activeGuidelines, cancellationToken);
        return Ok(result);
    }
}

public sealed record AssistantChatRequest(string Question);
