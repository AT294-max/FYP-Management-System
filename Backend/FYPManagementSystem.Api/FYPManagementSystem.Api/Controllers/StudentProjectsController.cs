using System.Data;
using System.Security.Claims;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Dtos;
using FYPManagementSystem.Api.Models.Audit;
using FYPManagementSystem.Api.Models.Submissions;
using FYPManagementSystem.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api/student/projects")]
[Authorize(Policy = StudentAuthorization.PolicyName)]
public sealed class StudentProjectsController : ControllerBase
{
    private readonly ApplicationDbContext _dbContext;
    private readonly SubmissionFileStorage _fileStorage;
    private readonly NotificationService _notifications;

    public StudentProjectsController(
        ApplicationDbContext dbContext,
        SubmissionFileStorage fileStorage,
        NotificationService notifications)
    {
        _dbContext = dbContext;
        _fileStorage = fileStorage;
        _notifications = notifications;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ProjectDto>>> GetMyProjects(CancellationToken cancellationToken)
    {
        var userId = GetSubjectUserId();
        if (!userId.HasValue) return Forbid();

        var projects = await _dbContext.Projects
            .AsNoTracking()
            .Where(project => _dbContext.GroupMembers.Any(member =>
                member.GroupId == project.GroupId && member.Student.UserId == userId.Value && member.Status == "Active"))
            .OrderByDescending(project => project.CreatedAt)
            .ThenBy(project => project.Id)
            .Select(project => new ProjectDto(project.Id, project.GroupId, project.Title, project.Description,
                project.Objectives, project.Methodology, project.Status, project.CreatedAt, project.UpdatedAt))
            .ToListAsync(cancellationToken);

        return Ok(projects);
    }

    [HttpGet("{projectId:guid}/milestones")]
    public async Task<ActionResult<IReadOnlyList<MilestoneDto>>> GetMilestones(Guid projectId, CancellationToken cancellationToken)
    {
        var userId = GetSubjectUserId();
        if (!userId.HasValue) return Forbid();

        var ownsProject = await _dbContext.GroupMembers
            .AsNoTracking()
            .AnyAsync(member => member.Student.UserId == userId.Value &&
                                member.Status == "Active" &&
                                member.GroupId == _dbContext.Projects.Where(project => project.Id == projectId).Select(project => project.GroupId).FirstOrDefault(), cancellationToken);
        if (!ownsProject) return NotFound();

        var milestones = await _dbContext.Milestones
            .AsNoTracking()
            .Where(milestone => milestone.ProjectId == projectId)
            .OrderBy(milestone => milestone.DueDate)
            .ThenBy(milestone => milestone.Id)
            .Select(milestone => new MilestoneDto(milestone.Id, milestone.ProjectId, milestone.Title,
                milestone.Description, milestone.DueDate, milestone.Status, milestone.CompletedAt))
            .ToListAsync(cancellationToken);

        return Ok(milestones);
    }

    [HttpGet("{projectId:guid}/submissions")]
    public async Task<ActionResult<IReadOnlyList<SubmissionDto>>> GetSubmissionHistory(Guid projectId, CancellationToken cancellationToken)
    {
        var userId = GetSubjectUserId();
        if (!userId.HasValue) return Forbid();

        var ownsProject = await _dbContext.GroupMembers
            .AsNoTracking()
            .AnyAsync(member => member.Student.UserId == userId.Value &&
                                member.Status == "Active" &&
                                member.GroupId == _dbContext.Projects.Where(project => project.Id == projectId).Select(project => project.GroupId).FirstOrDefault(), cancellationToken);
        if (!ownsProject) return NotFound();

        var rows = await _dbContext.Submissions
            .AsNoTracking()
            .Where(submission => submission.ProjectId == projectId)
            .OrderByDescending(submission => submission.SubmittedAt)
            .ThenByDescending(submission => submission.Id)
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
        var reviews = await _dbContext.Reviews
            .AsNoTracking()
            .Where(review => submissionIds.Contains(review.SubmissionId))
            .OrderBy(review => review.ReviewedAt)
            .Select(review => new
            {
                review.SubmissionId,
                Dto = new ReviewDto(review.Id, review.AdvisorId, review.Decision, review.Comments, review.ReviewedAt)
            })
            .ToListAsync(cancellationToken);
        var reviewsBySubmission = reviews
            .GroupBy(review => review.SubmissionId)
            .ToDictionary(group => group.Key, group => (IReadOnlyList<ReviewDto>)group.Select(review => review.Dto).ToList());

        return Ok(rows.Select(row => new SubmissionDto(
            row.Id,
            row.ProjectId,
            row.MilestoneId,
            row.SubmittedByUserId,
            row.Type,
            row.Version,
            row.FileName,
            row.ContentType,
            row.FileSizeBytes,
            row.Status,
            row.SubmittedAt,
            reviewsBySubmission.GetValueOrDefault(row.Id) ?? [])).ToList());
    }

    [HttpGet("{projectId:guid}/evaluations")]
    public async Task<ActionResult<IReadOnlyList<EvaluationDto>>> GetPublishedEvaluations(Guid projectId, CancellationToken cancellationToken)
    {
        var userId = GetSubjectUserId();
        if (!userId.HasValue) return Forbid();

        var ownsProject = await _dbContext.GroupMembers
            .AsNoTracking()
            .AnyAsync(member => member.Student.UserId == userId.Value &&
                                member.Status == "Active" &&
                                member.GroupId == _dbContext.Projects.Where(project => project.Id == projectId).Select(project => project.GroupId).FirstOrDefault(), cancellationToken);
        if (!ownsProject) return NotFound();

        // Publication gate: students only receive officially published evaluations.
        var evaluations = await _dbContext.Evaluations.AsNoTracking()
            .Where(evaluation => evaluation.ProjectId == projectId &&
                (evaluation.Status == "Published" || evaluation.Status == "published"))
            .OrderByDescending(evaluation => evaluation.PublishedAt)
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

        if (evaluations.Count == 0)
        {
            return Ok(Array.Empty<EvaluationDto>());
        }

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
            evaluation.Id,
            evaluation.ProjectId,
            evaluation.SubmissionId,
            evaluation.AdvisorId,
            evaluation.Status,
            evaluation.Feedback,
            evaluation.SubmittedAt,
            evaluation.PublishedAt,
            scoresByEvaluation.GetValueOrDefault(evaluation.Id) ?? [])).ToList());
    }

    [HttpPut("{projectId:guid}")]
    public async Task<ActionResult<ProjectDto>> UpdateMyProject(
        Guid projectId,
        [FromBody] UpdateProjectRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetSubjectUserId();
        if (!userId.HasValue) return Forbid();

        var title = request.Title?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(title) || title.Length > 200 ||
            (request.Description?.Length ?? 0) > 2000 ||
            (request.Objectives?.Length ?? 0) > 2000 ||
            (request.Methodology?.Length ?? 0) > 2000)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid project fields",
                Detail = "Enter a title of 200 characters or fewer; descriptions, objectives, and methodology must each be 2,000 characters or fewer.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var project = await _dbContext.Projects.FirstOrDefaultAsync(p => p.Id == projectId, cancellationToken);
        if (project is null) return NotFound();

        var ownsProject = await _dbContext.GroupMembers.AsNoTracking().AnyAsync(member =>
            member.GroupId == project.GroupId &&
            member.Student.UserId == userId.Value &&
            member.Status == "Active", cancellationToken);
        if (!ownsProject) return NotFound();

        var now = DateTimeOffset.UtcNow;
        project.Title = title;
        project.Description = request.Description?.Trim();
        project.Objectives = request.Objectives?.Trim();
        project.Methodology = request.Methodology?.Trim();
        project.UpdatedAt = now;

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = userId.Value,
            Action = "Updated project details",
            EntityType = "Project",
            EntityId = project.Id,
            Details = $"Updated project \"{project.Title}\".",
            CreatedAt = now
        });

        await _dbContext.SaveChangesAsync(cancellationToken);

        return Ok(new ProjectDto(
            project.Id,
            project.GroupId,
            project.Title,
            project.Description,
            project.Objectives,
            project.Methodology,
            project.Status,
            project.CreatedAt,
            project.UpdatedAt));
    }

    [HttpPost("{projectId:guid}/submissions")]
    [RequestSizeLimit(SubmissionFileStorage.MaxFileSizeBytes + 1024 * 1024)]
    public async Task<ActionResult<SubmissionDto>> UploadSubmission(
        Guid projectId,
        [FromForm] string type,
        [FromForm] Guid? milestoneId,
        [FromForm] IFormFile? file,
        CancellationToken cancellationToken)
    {
        var userId = GetSubjectUserId();
        if (!userId.HasValue) return Forbid();

        var normalizedType = (type?.Trim() ?? string.Empty).ToLowerInvariant() switch
        {
            "proposal" => "Proposal",
            "progress" => "Progress",
            "final" => "Final",
            _ => string.Empty
        };
        if (normalizedType is not ("Proposal" or "Progress" or "Final"))
        {
            return BadRequest(new ProblemDetails { Title = "Invalid submission type", Detail = "Choose Proposal, Progress, or Final.", Status = StatusCodes.Status400BadRequest });
        }

        if (!SubmissionFileStorage.TryValidateFile(file, out var extension, out var contentType, out var fileError))
        {
            return BadRequest(new ProblemDetails { Title = "Invalid file", Detail = fileError, Status = StatusCodes.Status400BadRequest });
        }

        var project = await _dbContext.Projects.AsNoTracking().FirstOrDefaultAsync(p => p.Id == projectId, cancellationToken);
        if (project is null) return NotFound();

        var ownsProject = await _dbContext.GroupMembers.AsNoTracking().AnyAsync(member =>
            member.GroupId == project.GroupId &&
            member.Student.UserId == userId.Value &&
            member.Status == "Active", cancellationToken);
        if (!ownsProject) return NotFound();

        if (milestoneId.HasValue)
        {
            var validMilestone = await _dbContext.Milestones.AsNoTracking()
                .AnyAsync(m => m.Id == milestoneId.Value && m.ProjectId == projectId, cancellationToken);
            if (!validMilestone)
            {
                return BadRequest(new ProblemDetails { Title = "Invalid milestone", Detail = "The selected milestone does not belong to this project.", Status = StatusCodes.Status400BadRequest });
            }
        }

        string? storageKey = null;
        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken)
            : null;

        try
        {
            var savedStorageKey = await _fileStorage.SaveAsync(projectId, file!, extension, cancellationToken);
            storageKey = savedStorageKey;
            var safeFileName = Path.GetFileName(file!.FileName);
            if (safeFileName.Length > 100) safeFileName = safeFileName[..100];

            var now = DateTimeOffset.UtcNow;
            var latestVersion = await _dbContext.Submissions
                .Where(s => s.ProjectId == projectId && s.Type.ToLower() == normalizedType.ToLower())
                .Select(s => (int?)s.Version)
                .MaxAsync(cancellationToken) ?? 0;

            var submission = new Submission
            {
                Id = Guid.NewGuid(),
                ProjectId = projectId,
                MilestoneId = milestoneId,
                SubmittedByUserId = userId.Value,
                Type = normalizedType,
                Version = latestVersion + 1,
                StorageKey = savedStorageKey,
                FileName = safeFileName,
                ContentType = contentType,
                FileSizeBytes = file.Length,
                Status = "Submitted",
                SubmittedAt = now
            };

            _dbContext.Submissions.Add(submission);
            _dbContext.AuditLogs.Add(new AuditLog
            {
                Id = Guid.NewGuid(),
                ActorUserId = userId.Value,
                Action = "Submitted deliverable",
                EntityType = "Submission",
                EntityId = submission.Id,
                Details = $"Uploaded {normalizedType} version {submission.Version} ({safeFileName}).",
                CreatedAt = now
            });

            var advisorUserId = await _dbContext.AdvisorAssignments.AsNoTracking()
                .Where(a => a.GroupId == project.GroupId && a.EndedAt == null)
                .Select(a => (Guid?)a.Advisor.UserId)
                .FirstOrDefaultAsync(cancellationToken);
            if (advisorUserId.HasValue)
            {
                await _notifications.EnqueueUniqueAsync(
                    [advisorUserId.Value],
                    "New submission to review",
                    $"Project “{project.Title}” uploaded {normalizedType} v{submission.Version} ({safeFileName}).",
                    "info",
                    cancellationToken);
            }

            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction is not null) await transaction.CommitAsync(cancellationToken);

            return StatusCode(
                StatusCodes.Status201Created,
                new SubmissionDto(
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
                    submission.SubmittedAt,
                    []));
        }
        catch (DbUpdateException)
        {
            if (storageKey is not null) await _fileStorage.DeleteIfExistsAsync(storageKey);
            return Conflict(new ProblemDetails { Title = "Submission version conflict", Detail = "Please retry your upload.", Status = StatusCodes.Status409Conflict });
        }
        catch
        {
            if (storageKey is not null) await _fileStorage.DeleteIfExistsAsync(storageKey);
            throw;
        }
    }

    [HttpGet("/api/student/submissions/{submissionId:guid}/download")]
    public async Task<IActionResult> DownloadSubmission(Guid submissionId, CancellationToken cancellationToken)
    {
        var userId = GetSubjectUserId();
        if (!userId.HasValue) return Forbid();

        var submission = await (
            from s in _dbContext.Submissions.AsNoTracking()
            join p in _dbContext.Projects.AsNoTracking() on s.ProjectId equals p.Id
            where s.Id == submissionId &&
                  _dbContext.GroupMembers.Any(m => m.GroupId == p.GroupId && m.Student.UserId == userId.Value && m.Status == "Active")
            select s
        ).FirstOrDefaultAsync(cancellationToken);

        if (submission is null) return NotFound();

        var opened = await _fileStorage.OpenReadAsync(submission.StorageKey, cancellationToken);
        if (opened is null)
        {
            return NotFound(new ProblemDetails { Title = "The submission file could not be found", Status = StatusCodes.Status404NotFound });
        }

        var contentType = submission.ContentType ?? "application/octet-stream";
        var fileName = submission.FileName ?? $"submission-v{submission.Version}";
        return opened.Value.LocalPath is not null
            ? PhysicalFile(opened.Value.LocalPath, contentType, fileName)
            : File(opened.Value.Stream, contentType, fileName);
    }

    private Guid? GetSubjectUserId()
    {
        var subject = User.FindFirst("sub")?.Value ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return Guid.TryParse(subject, out var userId) ? userId : null;
    }
}
