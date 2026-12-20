using System.Security.Claims;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Dtos;
using FYPManagementSystem.Api.Models.Audit;
using FYPManagementSystem.Api.Models.Evaluations;
using FYPManagementSystem.Api.Models.Projects;
using FYPManagementSystem.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api/admin")]
[Authorize(Policy = AdminAuthorization.PolicyName)]
public sealed class AdminProjectLifecycleController : ControllerBase
{
    private const int DefaultPageSize = 20;
    private const int MaximumPageSize = 100;
    private readonly ApplicationDbContext _dbContext;
    private readonly SubmissionFileStorage _fileStorage;
    private readonly NotificationService _notifications;

    public AdminProjectLifecycleController(
        ApplicationDbContext dbContext,
        SubmissionFileStorage fileStorage,
        NotificationService notifications)
    {
        _dbContext = dbContext;
        _fileStorage = fileStorage;
        _notifications = notifications;
    }

    [HttpGet("projects")]
    public async Task<ActionResult<PagedResponse<ProjectDto>>> GetProjects(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = DefaultPageSize,
        [FromQuery] string? search = null,
        [FromQuery] string? status = null,
        CancellationToken cancellationToken = default)
    {
        if (!ValidatePaging(page, pageSize)) return BadRequest(PagingProblem());
        if (search?.Length > 200 || status?.Length > 30)
        {
            return BadRequest(new ProblemDetails { Title = "Filter is too long", Status = StatusCodes.Status400BadRequest });
        }

        var query = _dbContext.Projects.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var pattern = $"%{EscapeLikePattern(search.Trim())}%";
            query = query.Where(project =>
                EF.Functions.ILike(project.Title, pattern, "\\") ||
                (project.Description != null && EF.Functions.ILike(project.Description, pattern, "\\")));
        }
        if (!string.IsNullOrWhiteSpace(status))
        {
            var statusFilter = status.Trim();
            query = query.Where(project => project.Status == statusFilter);
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var rows = await query
            .OrderByDescending(project => project.CreatedAt)
            .ThenBy(project => project.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(project => new ProjectDto(project.Id, project.GroupId, project.Title, project.Description,
                project.Objectives, project.Methodology, project.Status, project.CreatedAt, project.UpdatedAt))
            .ToListAsync(cancellationToken);

        return Ok(CreatePage(rows, page, pageSize, totalCount));
    }

    [HttpGet("projects/{projectId:guid}/milestones")]
    public async Task<ActionResult<IReadOnlyList<MilestoneDto>>> GetProjectMilestones(Guid projectId, CancellationToken cancellationToken)
    {
        if (!await _dbContext.Projects.AsNoTracking().AnyAsync(project => project.Id == projectId, cancellationToken)) return NotFound();
        var rows = await _dbContext.Milestones.AsNoTracking()
            .Where(milestone => milestone.ProjectId == projectId)
            .OrderBy(milestone => milestone.DueDate)
            .ThenBy(milestone => milestone.Id)
            .Select(milestone => new MilestoneDto(milestone.Id, milestone.ProjectId, milestone.Title,
                milestone.Description, milestone.DueDate, milestone.Status, milestone.CompletedAt))
            .ToListAsync(cancellationToken);
        return Ok(rows);
    }

    [HttpGet("projects/{projectId:guid}/submissions")]
    public async Task<ActionResult<PagedResponse<SubmissionDto>>> GetProjectSubmissions(
        Guid projectId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = DefaultPageSize,
        CancellationToken cancellationToken = default)
    {
        if (!ValidatePaging(page, pageSize)) return BadRequest(PagingProblem());
        if (!await _dbContext.Projects.AsNoTracking().AnyAsync(project => project.Id == projectId, cancellationToken)) return NotFound();

        var query = _dbContext.Submissions.AsNoTracking().Where(submission => submission.ProjectId == projectId);
        var totalCount = await query.CountAsync(cancellationToken);
        var rows = await query
            .OrderByDescending(submission => submission.SubmittedAt)
            .ThenByDescending(submission => submission.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(submission => new
            {
                submission.Id,
                submission.ProjectId,
                submission.MilestoneId,
                submission.SubmittedByUserId,
                submission.Type,
                submission.Version,
                submission.FileName,
                submission.ContentType,
                submission.FileSizeBytes,
                submission.Status,
                submission.SubmittedAt
            })
            .ToListAsync(cancellationToken);

        var submissionIds = rows.Select(row => row.Id).ToArray();
        var reviews = await _dbContext.Reviews.AsNoTracking()
            .Where(review => submissionIds.Contains(review.SubmissionId))
            .OrderBy(review => review.ReviewedAt)
            .Select(review => new
            {
                review.SubmissionId,
                Dto = new ReviewDto(review.Id, review.AdvisorId, review.Decision, review.Comments, review.ReviewedAt)
            })
            .ToListAsync(cancellationToken);
        var reviewsBySubmission = reviews.GroupBy(review => review.SubmissionId)
            .ToDictionary(group => group.Key, group => (IReadOnlyList<ReviewDto>)group.Select(review => review.Dto).ToList());

        var items = rows.Select(row => new SubmissionDto(row.Id, row.ProjectId, row.MilestoneId,
            row.SubmittedByUserId, row.Type, row.Version, row.FileName, row.ContentType,
            row.FileSizeBytes, row.Status, row.SubmittedAt,
            reviewsBySubmission.GetValueOrDefault(row.Id) ?? [])).ToList();
        return Ok(CreatePage(items, page, pageSize, totalCount));
    }

    [HttpGet("projects/{projectId:guid}/evaluations")]
    public async Task<ActionResult<IReadOnlyList<EvaluationDto>>> GetProjectEvaluations(Guid projectId, CancellationToken cancellationToken)
    {
        if (!await _dbContext.Projects.AsNoTracking().AnyAsync(project => project.Id == projectId, cancellationToken)) return NotFound();

        var evaluations = await _dbContext.Evaluations.AsNoTracking()
            .Where(evaluation => evaluation.ProjectId == projectId)
            .OrderByDescending(evaluation => evaluation.SubmittedAt)
            .ThenBy(evaluation => evaluation.Id)
            .Select(evaluation => new
            {
                evaluation.Id,
                evaluation.ProjectId,
                evaluation.SubmissionId,
                evaluation.AdvisorId,
                evaluation.Status,
                evaluation.Feedback,
                evaluation.SubmittedAt,
                evaluation.PublishedAt
            })
            .ToListAsync(cancellationToken);

        var evaluationIds = evaluations.Select(evaluation => evaluation.Id).ToArray();
        var scores = await (
            from score in _dbContext.EvaluationScores.AsNoTracking()
            join criterion in _dbContext.RubricCriteria.AsNoTracking() on score.RubricCriterionId equals criterion.Id
            where evaluationIds.Contains(score.EvaluationId)
            orderby criterion.Name
            select new
            {
                score.EvaluationId,
                Dto = new EvaluationScoreDto(score.Id, criterion.Id, criterion.Name,
                    criterion.MaximumMarks, score.AwardedMarks, score.Comments)
            }).ToListAsync(cancellationToken);
        var scoresByEvaluation = scores.GroupBy(score => score.EvaluationId)
            .ToDictionary(group => group.Key, group => (IReadOnlyList<EvaluationScoreDto>)group.Select(score => score.Dto).ToList());

        return Ok(evaluations.Select(evaluation => new EvaluationDto(
            evaluation.Id, evaluation.ProjectId, evaluation.SubmissionId, evaluation.AdvisorId,
            evaluation.Status, evaluation.Feedback, evaluation.SubmittedAt, evaluation.PublishedAt,
            scoresByEvaluation.GetValueOrDefault(evaluation.Id) ?? [])).ToList());
    }

    [HttpGet("milestones")]
    public async Task<ActionResult<PagedResponse<MilestoneDto>>> GetMilestones(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = DefaultPageSize,
        [FromQuery] Guid? projectId = null,
        [FromQuery] string? status = null,
        CancellationToken cancellationToken = default)
    {
        if (!ValidatePaging(page, pageSize)) return BadRequest(PagingProblem());
        if (status?.Length > 30) return BadRequest(new ProblemDetails { Title = "Status filter is too long", Status = StatusCodes.Status400BadRequest });

        var query = _dbContext.Milestones.AsNoTracking();
        if (projectId.HasValue) query = query.Where(milestone => milestone.ProjectId == projectId.Value);
        if (!string.IsNullOrWhiteSpace(status))
        {
            var statusFilter = status.Trim();
            query = query.Where(milestone => milestone.Status == statusFilter);
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderBy(milestone => milestone.DueDate)
            .ThenBy(milestone => milestone.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(milestone => new MilestoneDto(milestone.Id, milestone.ProjectId, milestone.Title,
                milestone.Description, milestone.DueDate, milestone.Status, milestone.CompletedAt))
            .ToListAsync(cancellationToken);
        return Ok(CreatePage(items, page, pageSize, totalCount));
    }

    [HttpPost("milestones")]
    public async Task<ActionResult<MilestoneDto>> CreateMilestone([FromBody] CreateMilestoneRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Title) || request.Title.Trim().Length > 150 || (request.Description?.Length ?? 0) > 1000)
        {
            return BadRequest(new ProblemDetails { Title = "Invalid milestone fields", Status = StatusCodes.Status400BadRequest });
        }
        if (!await _dbContext.Projects.AsNoTracking().AnyAsync(project => project.Id == request.ProjectId, cancellationToken)) return NotFound();

        var milestone = new Milestone
        {
            Id = Guid.NewGuid(),
            ProjectId = request.ProjectId,
            Title = request.Title.Trim(),
            Description = request.Description?.Trim(),
            DueDate = request.DueDate,
            Status = "Pending"
        };
        _dbContext.Milestones.Add(milestone);
        await _dbContext.SaveChangesAsync(cancellationToken);

        var response = new MilestoneDto(milestone.Id, milestone.ProjectId, milestone.Title,
            milestone.Description, milestone.DueDate, milestone.Status, milestone.CompletedAt);
        return CreatedAtAction(nameof(GetProjectMilestones), new { projectId = milestone.ProjectId }, response);
    }

    [HttpPut("milestones/{milestoneId:guid}")]
    public async Task<ActionResult<MilestoneDto>> UpdateMilestone(Guid milestoneId, [FromBody] UpdateMilestoneRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Title) || request.Title.Trim().Length > 150 ||
            (request.Description?.Length ?? 0) > 1000 || request.Status is not ("Pending" or "Completed"))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid milestone fields",
                Detail = "Title and description exceed their allowed lengths, or status is not a supported milestone state (Pending or Completed).",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var milestone = await _dbContext.Milestones.FirstOrDefaultAsync(item => item.Id == milestoneId, cancellationToken);
        if (milestone is null) return NotFound();
        if (milestone.Status == "Completed" && request.Status != "Completed")
        {
            return Conflict(new ProblemDetails { Title = "Completed milestones cannot be reopened through this endpoint", Status = StatusCodes.Status409Conflict });
        }

        milestone.Title = request.Title.Trim();
        milestone.Description = request.Description?.Trim();
        milestone.DueDate = request.DueDate;
        milestone.Status = request.Status;
        milestone.CompletedAt = milestone.Status == "Completed" ? milestone.CompletedAt ?? DateTimeOffset.UtcNow : null;
        await _dbContext.SaveChangesAsync(cancellationToken);

        return Ok(new MilestoneDto(milestone.Id, milestone.ProjectId, milestone.Title,
            milestone.Description, milestone.DueDate, milestone.Status, milestone.CompletedAt));
    }

    [HttpDelete("milestones/{milestoneId:guid}")]
    public async Task<IActionResult> DeleteMilestone(Guid milestoneId, CancellationToken cancellationToken)
    {
        var milestone = await _dbContext.Milestones.FirstOrDefaultAsync(item => item.Id == milestoneId, cancellationToken);
        if (milestone is null) return NotFound();
        var hasSubmissions = await _dbContext.Submissions.AsNoTracking()
            .AnyAsync(submission => submission.MilestoneId == milestoneId, cancellationToken);
        if (hasSubmissions) return Conflict(new ProblemDetails { Title = "Milestone has submissions and cannot be deleted", Status = StatusCodes.Status409Conflict });

        _dbContext.Milestones.Remove(milestone);
        await _dbContext.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    [HttpPost("evaluations/{evaluationId:guid}/publish")]
    public async Task<ActionResult<EvaluationDto>> PublishEvaluation(Guid evaluationId, CancellationToken cancellationToken)
    {
        var evaluation = await _dbContext.Evaluations.FirstOrDefaultAsync(e => e.Id == evaluationId, cancellationToken);
        if (evaluation is null) return NotFound();

        if (string.Equals(evaluation.Status, "Published", StringComparison.OrdinalIgnoreCase))
        {
            return Conflict(new ProblemDetails { Title = "Evaluation is already published", Status = StatusCodes.Status409Conflict });
        }

        if (!string.Equals(evaluation.Status, "Submitted", StringComparison.OrdinalIgnoreCase))
        {
            return Conflict(new ProblemDetails { Title = "Only submitted evaluations can be published", Status = StatusCodes.Status409Conflict });
        }

        var now = DateTimeOffset.UtcNow;
        evaluation.Status = "Published";
        evaluation.PublishedAt = now;

        var project = await _dbContext.Projects.FirstOrDefaultAsync(p => p.Id == evaluation.ProjectId, cancellationToken);
        if (project is not null)
        {
            project.Status = "Completed";
            project.UpdatedAt = now;
        }

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = TryGetCurrentUserId(),
            Action = "Published evaluation",
            EntityType = "Evaluation",
            EntityId = evaluation.Id,
            Details = $"Published evaluation for project {project?.Title ?? evaluation.ProjectId.ToString()}.",
            CreatedAt = now
        });

        if (project is not null)
        {
            var studentUserIds = await _dbContext.GroupMembers.AsNoTracking()
                .Where(m => m.GroupId == project.GroupId && m.Status == "Active")
                .Select(m => m.Student.UserId)
                .ToListAsync(cancellationToken);
            await _notifications.EnqueueUniqueAsync(
                studentUserIds,
                "Official results published",
                $"Evaluation results for “{project.Title}” have been published.",
                "success",
                cancellationToken);
        }

        await _dbContext.SaveChangesAsync(cancellationToken);

        var scores = await (
            from score in _dbContext.EvaluationScores.AsNoTracking()
            join criterion in _dbContext.RubricCriteria.AsNoTracking() on score.RubricCriterionId equals criterion.Id
            where score.EvaluationId == evaluation.Id
            orderby criterion.Name
            select new EvaluationScoreDto(score.Id, criterion.Id, criterion.Name, criterion.MaximumMarks, score.AwardedMarks, score.Comments)
        ).ToListAsync(cancellationToken);

        return Ok(new EvaluationDto(
            evaluation.Id,
            evaluation.ProjectId,
            evaluation.SubmissionId,
            evaluation.AdvisorId,
            evaluation.Status,
            evaluation.Feedback,
            evaluation.SubmittedAt,
            evaluation.PublishedAt,
            scores));
    }

    [HttpGet("rubric")]
    public async Task<ActionResult<IReadOnlyList<RubricCriterionDto>>> GetRubricCriteria(CancellationToken cancellationToken)
    {
        var criteria = await _dbContext.RubricCriteria
            .AsNoTracking()
            .Where(criterion => criterion.IsActive)
            .OrderBy(criterion => criterion.Name)
            .Select(criterion => new RubricCriterionDto(
                criterion.Id,
                criterion.Name,
                criterion.Description,
                criterion.MaximumMarks,
                criterion.Weight,
                criterion.AcademicSessionId))
            .ToListAsync(cancellationToken);
        return Ok(criteria);
    }

    [HttpPost("rubric")]
    public async Task<ActionResult<RubricCriterionDto>> CreateRubricCriterion(
        [FromBody] CreateRubricCriterionRequest request,
        CancellationToken cancellationToken)
    {
        var name = request.Name?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(name) || name.Length > 150 || (request.Description?.Length ?? 0) > 1000)
        {
            return BadRequest(new ProblemDetails { Title = "Invalid rubric criterion fields", Status = StatusCodes.Status400BadRequest });
        }
        if (request.MaximumMarks <= 0 || request.Weight < 0)
        {
            return BadRequest(new ProblemDetails { Title = "Invalid marks or weight", Detail = "MaximumMarks must be > 0 and Weight >= 0.", Status = StatusCodes.Status400BadRequest });
        }

        var criterion = new RubricCriterion
        {
            Id = Guid.NewGuid(),
            Name = name,
            Description = request.Description?.Trim(),
            MaximumMarks = request.MaximumMarks,
            Weight = request.Weight,
            IsActive = true
        };
        _dbContext.RubricCriteria.Add(criterion);
        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = TryGetCurrentUserId(),
            Action = "Created rubric criterion",
            EntityType = "RubricCriterion",
            EntityId = criterion.Id,
            Details = $"Added rubric criterion {criterion.Name} ({criterion.MaximumMarks} marks).",
            CreatedAt = DateTimeOffset.UtcNow
        });
        await _dbContext.SaveChangesAsync(cancellationToken);

        return StatusCode(
            StatusCodes.Status201Created,
            new RubricCriterionDto(criterion.Id, criterion.Name, criterion.Description, criterion.MaximumMarks, criterion.Weight, criterion.AcademicSessionId));
    }

    [HttpGet("submissions/{submissionId:guid}/download")]
    public async Task<IActionResult> DownloadSubmission(Guid submissionId, CancellationToken cancellationToken)
    {
        var submission = await _dbContext.Submissions
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == submissionId, cancellationToken);
        if (submission is null) return NotFound();

        var opened = await _fileStorage.OpenReadAsync(submission.StorageKey, cancellationToken);
        if (opened is null)
        {
            return NotFound(new ProblemDetails { Title = "Submission file not stored on server", Status = StatusCodes.Status404NotFound });
        }

        var contentType = submission.ContentType ?? "application/octet-stream";
        var fileName = submission.FileName ?? $"submission-v{submission.Version}";
        return opened.Value.LocalPath is not null
            ? PhysicalFile(opened.Value.LocalPath, contentType, fileName)
            : File(opened.Value.Stream, contentType, fileName);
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

    private static bool ValidatePaging(int page, int pageSize) => page >= 1 && pageSize is >= 1 and <= MaximumPageSize && (long)(page - 1) * pageSize <= int.MaxValue;

    private static ProblemDetails PagingProblem() => new()
    {
        Title = "Invalid pagination",
        Detail = $"Page must be at least 1 and pageSize must be between 1 and {MaximumPageSize}.",
        Status = StatusCodes.Status400BadRequest
    };

    private static PagedResponse<T> CreatePage<T>(IReadOnlyList<T> items, int page, int pageSize, int totalCount) =>
        new(items, page, pageSize, totalCount, (int)Math.Ceiling(totalCount / (double)pageSize));
}
