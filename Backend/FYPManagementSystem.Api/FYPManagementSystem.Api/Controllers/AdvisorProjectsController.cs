using System.Security.Claims;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Dtos;
using FYPManagementSystem.Api.Models.Audit;
using FYPManagementSystem.Api.Models.Evaluations;
using FYPManagementSystem.Api.Models.Projects;
using FYPManagementSystem.Api.Models.Submissions;
using FYPManagementSystem.Api.Services;
using FYPManagementSystem.Api.Services.Dsa;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api/advisor")]
[Authorize(Policy = AdvisorAuthorization.PolicyName)]
public sealed class AdvisorProjectsController : ControllerBase
{
    private readonly ApplicationDbContext _dbContext;
    private readonly SubmissionFileStorage _fileStorage;
    private readonly NotificationService _notifications;

    public AdvisorProjectsController(
        ApplicationDbContext dbContext,
        SubmissionFileStorage fileStorage,
        NotificationService notifications)
    {
        _dbContext = dbContext;
        _fileStorage = fileStorage;
        _notifications = notifications;
    }

    [HttpGet("groups")]
    public async Task<ActionResult<IReadOnlyList<AdvisorGroupDto>>> GetAssignedGroups(CancellationToken cancellationToken)
    {
        var advisorId = await ResolveAdvisorId(cancellationToken);
        if (!advisorId.HasValue) return Forbid();

        var groups = await (
            from assignment in _dbContext.AdvisorAssignments.AsNoTracking()
            join fypGroup in _dbContext.FypGroups.AsNoTracking() on assignment.GroupId equals fypGroup.Id
            join session in _dbContext.AcademicSessions.AsNoTracking() on fypGroup.AcademicSessionId equals session.Id
            join projectRow in _dbContext.Projects.AsNoTracking() on fypGroup.Id equals projectRow.GroupId into projects
            from project in projects.DefaultIfEmpty()
            where assignment.AdvisorId == advisorId.Value && assignment.EndedAt == null && fypGroup.Status == "Active"
            orderby assignment.AssignedAt descending, fypGroup.Id
            select new
            {
                GroupId = fypGroup.Id,
                fypGroup.AcademicSessionId,
                SessionName = session.Name,
                fypGroup.FormationMethod,
                fypGroup.Status,
                fypGroup.CreatedAt,
                ProjectId = project == null ? (Guid?)null : project.Id,
                ProjectTitle = project == null ? null : project.Title,
                ProjectStatus = project == null ? null : project.Status
            }).ToListAsync(cancellationToken);

        var groupIds = groups.Select(item => item.GroupId).ToArray();
        var memberRows = await (
            from member in _dbContext.GroupMembers.AsNoTracking()
            join student in _dbContext.Students.AsNoTracking() on member.StudentId equals student.Id
            join user in _dbContext.Users.AsNoTracking() on student.UserId equals user.Id
            where groupIds.Contains(member.GroupId) && member.Status == "Active"
            orderby member.JoinedAt, student.RegistrationNumber
            select new { member.GroupId, StudentId = student.Id, student.RegistrationNumber, user.FullName, user.Email }
        ).ToListAsync(cancellationToken);
        var membersByGroup = memberRows.GroupBy(row => row.GroupId).ToDictionary(
            rows => rows.Key,
            rows => (IReadOnlyList<GroupMemberDto>)rows.Select(row => new GroupMemberDto(row.StudentId, row.RegistrationNumber, row.FullName, row.Email, "Active")).ToList());

        return Ok(groups.Select(group => new AdvisorGroupDto(
            group.GroupId,
            group.AcademicSessionId,
            group.SessionName,
            group.FormationMethod,
            group.Status,
            group.CreatedAt,
            group.ProjectId,
            group.ProjectTitle,
            group.ProjectStatus,
            membersByGroup.GetValueOrDefault(group.GroupId) ?? [])).ToList());
    }

    [HttpGet("groups/{groupId:guid}/submissions")]
    public async Task<ActionResult<IReadOnlyList<SubmissionDto>>> GetGroupSubmissions(Guid groupId, CancellationToken cancellationToken)
    {
        var advisorId = await ResolveAdvisorId(cancellationToken);
        if (!advisorId.HasValue) return Forbid();

        var assigned = await _dbContext.AdvisorAssignments.AsNoTracking()
            .AnyAsync(assignment => assignment.AdvisorId == advisorId.Value && assignment.GroupId == groupId && assignment.EndedAt == null, cancellationToken);
        if (!assigned) return NotFound();

        var projectId = await _dbContext.Projects.AsNoTracking()
            .Where(project => project.GroupId == groupId)
            .Select(project => (Guid?)project.Id)
            .FirstOrDefaultAsync(cancellationToken);
        if (!projectId.HasValue) return Ok(Array.Empty<SubmissionDto>());

        return Ok(await LoadSubmissions(projectId.Value, cancellationToken));
    }

    [HttpGet("groups/{groupId:guid}/milestones")]
    public async Task<ActionResult<IReadOnlyList<MilestoneDto>>> GetGroupMilestones(Guid groupId, CancellationToken cancellationToken)
    {
        var advisorId = await ResolveAdvisorId(cancellationToken);
        if (!advisorId.HasValue) return Forbid();

        var assigned = await _dbContext.AdvisorAssignments.AsNoTracking()
            .AnyAsync(assignment => assignment.AdvisorId == advisorId.Value && assignment.GroupId == groupId && assignment.EndedAt == null, cancellationToken);
        if (!assigned) return NotFound();

        var projectId = await _dbContext.Projects.AsNoTracking()
            .Where(project => project.GroupId == groupId)
            .Select(project => (Guid?)project.Id)
            .FirstOrDefaultAsync(cancellationToken);
        if (!projectId.HasValue) return Ok(Array.Empty<MilestoneDto>());

        var milestones = await _dbContext.Milestones.AsNoTracking()
            .Where(milestone => milestone.ProjectId == projectId.Value)
            .OrderBy(milestone => milestone.DueDate)
            .ThenBy(milestone => milestone.Id)
            .Select(milestone => new MilestoneDto(
                milestone.Id,
                milestone.ProjectId,
                milestone.Title,
                milestone.Description,
                milestone.DueDate,
                milestone.Status,
                milestone.CompletedAt))
            .ToListAsync(cancellationToken);

        return Ok(milestones);
    }

    [HttpPost("groups/{groupId:guid}/milestones")]
    public async Task<ActionResult<MilestoneDto>> CreateGroupMilestone(
        Guid groupId,
        [FromBody] CreateAdvisorMilestoneRequest request,
        CancellationToken cancellationToken)
    {
        var advisorId = await ResolveAdvisorId(cancellationToken);
        if (!advisorId.HasValue) return Forbid();

        if (string.IsNullOrWhiteSpace(request.Title) || request.Title.Trim().Length > 150 || (request.Description?.Length ?? 0) > 1000)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid milestone fields",
                Detail = "Enter a title of 150 characters or fewer and a description of 1,000 characters or fewer.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var assigned = await _dbContext.AdvisorAssignments.AsNoTracking()
            .AnyAsync(assignment => assignment.AdvisorId == advisorId.Value && assignment.GroupId == groupId && assignment.EndedAt == null, cancellationToken);
        if (!assigned) return NotFound();

        var projectId = await _dbContext.Projects.AsNoTracking()
            .Where(project => project.GroupId == groupId)
            .Select(project => (Guid?)project.Id)
            .FirstOrDefaultAsync(cancellationToken);
        if (!projectId.HasValue)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Project not found for group",
                Detail = "A project must exist for this group before adding milestones.",
                Status = StatusCodes.Status409Conflict
            });
        }

        var now = DateTimeOffset.UtcNow;
        var milestone = new Milestone
        {
            Id = Guid.NewGuid(),
            ProjectId = projectId.Value,
            Title = request.Title.Trim(),
            Description = request.Description?.Trim(),
            DueDate = request.DueDate,
            Status = "Pending"
        };

        _dbContext.Milestones.Add(milestone);
        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = TryGetCurrentUserId(),
            Action = "Created milestone",
            EntityType = "Milestone",
            EntityId = milestone.Id,
            Details = $"Advisor set milestone \"{milestone.Title}\" due {milestone.DueDate:yyyy-MM-dd}.",
            CreatedAt = now
        });

        var studentUserIds = await _dbContext.GroupMembers.AsNoTracking()
            .Where(m => m.GroupId == groupId && m.Status == "Active")
            .Select(m => m.Student.UserId)
            .ToListAsync(cancellationToken);
        await _notifications.EnqueueUniqueAsync(
            studentUserIds,
            "New milestone assigned",
            $"Milestone “{milestone.Title}” is due {milestone.DueDate:yyyy-MM-dd}.",
            "deadline",
            cancellationToken);

        await _dbContext.SaveChangesAsync(cancellationToken);

        return StatusCode(
            StatusCodes.Status201Created,
            new MilestoneDto(milestone.Id, milestone.ProjectId, milestone.Title, milestone.Description, milestone.DueDate, milestone.Status, milestone.CompletedAt));
    }

    [HttpPut("milestones/{milestoneId:guid}")]
    public async Task<ActionResult<MilestoneDto>> UpdateGroupMilestone(
        Guid milestoneId,
        [FromBody] UpdateMilestoneRequest request,
        CancellationToken cancellationToken)
    {
        var advisorId = await ResolveAdvisorId(cancellationToken);
        if (!advisorId.HasValue) return Forbid();

        if (string.IsNullOrWhiteSpace(request.Title) || request.Title.Trim().Length > 150 ||
            (request.Description?.Length ?? 0) > 1000 || request.Status is not ("Pending" or "Completed"))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid milestone fields",
                Detail = "Enter a title and description within the allowed lengths, and choose Pending or Completed.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var row = await (
            from milestone in _dbContext.Milestones
            join project in _dbContext.Projects.AsNoTracking() on milestone.ProjectId equals project.Id
            join assignment in _dbContext.AdvisorAssignments.AsNoTracking() on project.GroupId equals assignment.GroupId
            where milestone.Id == milestoneId && assignment.AdvisorId == advisorId.Value && assignment.EndedAt == null
            select milestone
        ).FirstOrDefaultAsync(cancellationToken);

        if (row is null) return NotFound();

        row.Title = request.Title.Trim();
        row.Description = request.Description?.Trim();
        row.DueDate = request.DueDate;
        row.Status = request.Status;
        row.CompletedAt = row.Status == "Completed" ? row.CompletedAt ?? DateTimeOffset.UtcNow : null;

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = TryGetCurrentUserId(),
            Action = row.Status == "Completed" ? "Completed milestone" : "Updated milestone",
            EntityType = "Milestone",
            EntityId = row.Id,
            Details = $"Milestone \"{row.Title}\" marked {row.Status}.",
            CreatedAt = DateTimeOffset.UtcNow
        });

        await _dbContext.SaveChangesAsync(cancellationToken);

        return Ok(new MilestoneDto(row.Id, row.ProjectId, row.Title, row.Description, row.DueDate, row.Status, row.CompletedAt));
    }

    [HttpPost("submissions/{submissionId:guid}/reviews")]
    public async Task<ActionResult<ReviewDto>> ReviewSubmission(
        Guid submissionId,
        [FromBody] ReviewSubmissionRequest request,
        CancellationToken cancellationToken)
    {
        var advisorId = await ResolveAdvisorId(cancellationToken);
        if (!advisorId.HasValue) return Forbid();

        var decision = request.Decision?.Trim().ToLowerInvariant() ?? string.Empty;
        if (decision is not ("approved" or "revision-requested" or "rejected"))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid review decision",
                Detail = "Decision must be approved, revision-requested, or rejected.",
                Status = StatusCodes.Status400BadRequest
            });
        }
        if ((request.Comments?.Length ?? 0) > 3000)
        {
            return BadRequest(new ProblemDetails { Title = "Review comments are too long", Status = StatusCodes.Status400BadRequest });
        }

        var row = await (
            from submission in _dbContext.Submissions
            join project in _dbContext.Projects on submission.ProjectId equals project.Id
            join assignment in _dbContext.AdvisorAssignments on project.GroupId equals assignment.GroupId
            where submission.Id == submissionId && assignment.AdvisorId == advisorId.Value && assignment.EndedAt == null
            select new { Submission = submission, assignment.GroupId }).FirstOrDefaultAsync(cancellationToken);
        if (row is null) return NotFound();
        if (row.Submission.Status is not ("Submitted" or "PendingReview" or "pending-review"))
        {
            return Conflict(new ProblemDetails { Title = "Submission is not awaiting review", Status = StatusCodes.Status409Conflict });
        }

        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(cancellationToken)
            : null;
        var now = DateTimeOffset.UtcNow;
        var review = new Review
        {
            Id = Guid.NewGuid(),
            SubmissionId = submissionId,
            AdvisorId = advisorId.Value,
            Decision = decision,
            Comments = request.Comments?.Trim(),
            ReviewedAt = now
        };
        row.Submission.Status = decision;
        _dbContext.Reviews.Add(review);
        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = TryGetCurrentUserId(),
            Action = $"Reviewed submission ({decision})",
            EntityType = "Submission",
            EntityId = submissionId,
            Details = request.Comments?.Trim(),
            CreatedAt = now
        });

        var studentUserIds = await _dbContext.GroupMembers.AsNoTracking()
            .Where(m => m.GroupId == row.GroupId && m.Status == "Active")
            .Select(m => m.Student.UserId)
            .ToListAsync(cancellationToken);
        await _notifications.EnqueueUniqueAsync(
            studentUserIds,
            $"Submission {decision}",
            $"Your {row.Submission.Type} v{row.Submission.Version} was marked {decision}.",
            decision == "approved" ? "success" : "warning",
            cancellationToken);

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction is not null) await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new ProblemDetails { Title = "Review conflicts with existing submission state", Status = StatusCodes.Status409Conflict });
        }

        return Ok(new ReviewDto(review.Id, review.AdvisorId, review.Decision, review.Comments, review.ReviewedAt));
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

    [HttpGet("evaluations")]
    public async Task<ActionResult<IReadOnlyList<EvaluationDto>>> GetMyEvaluations(CancellationToken cancellationToken)
    {
        var advisorId = await ResolveAdvisorId(cancellationToken);
        if (!advisorId.HasValue) return Forbid();

        var evaluations = await (
            from evaluation in _dbContext.Evaluations.AsNoTracking()
            join project in _dbContext.Projects.AsNoTracking() on evaluation.ProjectId equals project.Id
            join assignment in _dbContext.AdvisorAssignments.AsNoTracking() on project.GroupId equals assignment.GroupId
            where evaluation.AdvisorId == advisorId.Value && assignment.AdvisorId == advisorId.Value && assignment.EndedAt == null
            orderby evaluation.SubmittedAt descending, evaluation.Id
            select new
            {
                evaluation.Id,
                evaluation.ProjectId,
                evaluation.SubmissionId,
                evaluation.AdvisorId,
                evaluation.Status,
                evaluation.Feedback,
                evaluation.SubmittedAt,
                evaluation.PublishedAt
            }).ToListAsync(cancellationToken);

        if (evaluations.Count == 0) return Ok(Array.Empty<EvaluationDto>());

        var evaluationIds = evaluations.Select(e => e.Id).ToArray();
        var scores = await (
            from score in _dbContext.EvaluationScores.AsNoTracking()
            join criterion in _dbContext.RubricCriteria.AsNoTracking() on score.RubricCriterionId equals criterion.Id
            where evaluationIds.Contains(score.EvaluationId)
            orderby criterion.Name
            select new
            {
                score.EvaluationId,
                Dto = new EvaluationScoreDto(score.Id, criterion.Id, criterion.Name, criterion.MaximumMarks, score.AwardedMarks, score.Comments)
            }).ToListAsync(cancellationToken);

        var scoresByEvaluation = scores
            .GroupBy(score => score.EvaluationId)
            .ToDictionary(group => group.Key, group => (IReadOnlyList<EvaluationScoreDto>)group.Select(s => s.Dto).ToList());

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

    [HttpPost("projects/{projectId:guid}/evaluations")]
    public async Task<ActionResult<EvaluationDto>> SubmitEvaluation(
        Guid projectId,
        [FromBody] SubmitEvaluationRequest request,
        CancellationToken cancellationToken)
    {
        var advisorId = await ResolveAdvisorId(cancellationToken);
        if (!advisorId.HasValue) return Forbid();

        if ((request.Feedback?.Length ?? 0) > 3000)
        {
            return BadRequest(new ProblemDetails { Title = "Feedback is too long", Status = StatusCodes.Status400BadRequest });
        }

        var assignedProject = await (
            from project in _dbContext.Projects.AsNoTracking()
            join fypGroup in _dbContext.FypGroups.AsNoTracking() on project.GroupId equals fypGroup.Id
            join session in _dbContext.AcademicSessions.AsNoTracking() on fypGroup.AcademicSessionId equals session.Id
            join assignment in _dbContext.AdvisorAssignments.AsNoTracking() on project.GroupId equals assignment.GroupId
            where project.Id == projectId && assignment.AdvisorId == advisorId.Value && assignment.EndedAt == null
            select new { Project = project, Session = session, SessionId = fypGroup.AcademicSessionId }
        ).FirstOrDefaultAsync(cancellationToken);
        if (assignedProject is null) return NotFound();

        if (!request.IsDraft)
        {
            var today = DateOnly.FromDateTime(DateTime.UtcNow);
            if ((assignedProject.Session.EvaluationStartDate.HasValue && today < assignedProject.Session.EvaluationStartDate.Value) ||
                (assignedProject.Session.EvaluationEndDate.HasValue && today > assignedProject.Session.EvaluationEndDate.Value))
            {
                return Conflict(new ProblemDetails
                {
                    Title = "Outside evaluation period",
                    Detail = $"Evaluations for {assignedProject.Session.Name} are only open from {assignedProject.Session.EvaluationStartDate:yyyy-MM-dd} to {assignedProject.Session.EvaluationEndDate:yyyy-MM-dd}.",
                    Status = StatusCodes.Status409Conflict
                });
            }
        }

        var submissionExists = await _dbContext.Submissions.AsNoTracking()
            .AnyAsync(submission => submission.Id == request.SubmissionId && submission.ProjectId == projectId, cancellationToken);
        if (!submissionExists)
        {
            return BadRequest(new ProblemDetails { Title = "Invalid submission", Detail = "The selected submission does not belong to this project.", Status = StatusCodes.Status400BadRequest });
        }

        var criteria = await _dbContext.RubricCriteria.AsNoTracking()
            .Where(c => c.IsActive && (c.AcademicSessionId == null || c.AcademicSessionId == assignedProject.SessionId))
            .ToDictionaryAsync(c => c.Id, cancellationToken);
        if (criteria.Count == 0)
        {
            return Conflict(new ProblemDetails { Title = "No active rubric criteria configured", Status = StatusCodes.Status409Conflict });
        }

        if (request.Scores is null || request.Scores.Count == 0)
        {
            return BadRequest(new ProblemDetails { Title = "Criterion scores are required", Status = StatusCodes.Status400BadRequest });
        }
        if (request.Scores.Select(score => score.RubricCriterionId).Distinct().Count() != request.Scores.Count)
        {
            return BadRequest(new ProblemDetails { Title = "Duplicate rubric criterion", Detail = "Each rubric criterion may appear only once.", Status = StatusCodes.Status400BadRequest });
        }
        if (request.Scores.Count != criteria.Count || request.Scores.Any(score => !criteria.ContainsKey(score.RubricCriterionId)))
        {
            return BadRequest(new ProblemDetails { Title = "Incomplete rubric scores", Detail = "Provide one score for every active criterion for this academic session.", Status = StatusCodes.Status400BadRequest });
        }

        foreach (var scoreInput in request.Scores)
        {
            if (!criteria.TryGetValue(scoreInput.RubricCriterionId, out var criterion))
            {
                return BadRequest(new ProblemDetails { Title = "Unknown rubric criterion", Status = StatusCodes.Status400BadRequest });
            }
            if (scoreInput.AwardedMarks < 0 || scoreInput.AwardedMarks > criterion.MaximumMarks)
            {
                return BadRequest(new ProblemDetails
                {
                    Title = "Invalid criterion score",
                    Detail = $"Score for {criterion.Name} must be between 0 and {criterion.MaximumMarks}.",
                    Status = StatusCodes.Status400BadRequest
                });
            }
            if ((scoreInput.Comments?.Length ?? 0) > 1000)
            {
                return BadRequest(new ProblemDetails
                {
                    Title = "Criterion comments are too long",
                    Detail = "Comments for each criterion must be 1,000 characters or fewer.",
                    Status = StatusCodes.Status400BadRequest
                });
            }
        }

        var targetStatus = request.IsDraft ? "Draft" : "Submitted";
        var now = DateTimeOffset.UtcNow;
        var existing = await _dbContext.Evaluations
            .FirstOrDefaultAsync(e => e.ProjectId == projectId && e.AdvisorId == advisorId.Value, cancellationToken);
        if (existing is not null && string.Equals(existing.Status, "Published", StringComparison.OrdinalIgnoreCase))
        {
            return Conflict(new ProblemDetails { Title = "Published evaluation is locked", Status = StatusCodes.Status409Conflict });
        }

        if (existing is not null && string.Equals(existing.Status, "Submitted", StringComparison.OrdinalIgnoreCase) && request.IsDraft)
        {
            return Conflict(new ProblemDetails { Title = "Submitted evaluation cannot be reverted to draft", Status = StatusCodes.Status409Conflict });
        }

        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(cancellationToken)
            : null;
        var existingScores = existing is null
            ? new List<EvaluationScore>()
            : await _dbContext.EvaluationScores
                .Include(score => score.RubricCriterion)
                .Where(score => score.EvaluationId == existing.Id)
                .ToListAsync(cancellationToken);
        var existingComments = existingScores.ToDictionary(score => score.RubricCriterionId, score => score.Comments);
        // A rubric can change between sessions or be deactivated after an
        // evaluation was drafted. Only replace criteria in the current editable
        // rubric; retain historical scores for every other criterion.
        var retainedScores = existingScores
            .Where(score => !criteria.ContainsKey(score.RubricCriterionId))
            .ToList();
        if (existing is null)
        {
            existing = new Evaluation
            {
                Id = Guid.NewGuid(),
                ProjectId = projectId,
                SubmissionId = request.SubmissionId,
                AdvisorId = advisorId.Value,
                Status = targetStatus,
                Feedback = request.Feedback?.Trim(),
                SubmittedAt = request.IsDraft ? null : now
            };
            _dbContext.Evaluations.Add(existing);
        }
        else
        {
            existing.SubmissionId = request.SubmissionId;
            existing.Status = targetStatus;
            existing.Feedback = request.Feedback?.Trim();
            if (!request.IsDraft) existing.SubmittedAt ??= now;

        }

        var existingScoreByCriterion = existingScores.ToDictionary(score => score.RubricCriterionId);
        var requestedCriterionIds = request.Scores.Select(score => score.RubricCriterionId).ToHashSet();
        var newScores = new List<EvaluationScore>();
        foreach (var scoreInput in request.Scores)
        {
            var comments = scoreInput.Comments?.Trim() ?? existingComments.GetValueOrDefault(scoreInput.RubricCriterionId);
            if (criteria.ContainsKey(scoreInput.RubricCriterionId) &&
                existingScoreByCriterion.TryGetValue(scoreInput.RubricCriterionId, out var existingScore))
            {
                existingScore.AwardedMarks = scoreInput.AwardedMarks;
                existingScore.Comments = comments;
                newScores.Add(existingScore);
            }
            else
            {
                var newScore = new EvaluationScore
                {
                    Id = Guid.NewGuid(),
                    EvaluationId = existing.Id,
                    RubricCriterionId = scoreInput.RubricCriterionId,
                    AwardedMarks = scoreInput.AwardedMarks,
                    Comments = comments
                };
                _dbContext.EvaluationScores.Add(newScore);
                newScores.Add(newScore);
            }
        }

        // The request must contain every active session criterion. Remove only
        // an obsolete editable row if an older client omitted one; never remove
        // a retained score outside the current rubric.
        foreach (var existingScore in existingScores)
        {
            if (criteria.ContainsKey(existingScore.RubricCriterionId) &&
                !requestedCriterionIds.Contains(existingScore.RubricCriterionId))
            {
                _dbContext.EvaluationScores.Remove(existingScore);
            }
        }

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = TryGetCurrentUserId(),
            Action = request.IsDraft ? "Saved evaluation draft" : "Submitted evaluation",
            EntityType = "Evaluation",
            EntityId = existing.Id,
            Details = $"{(request.IsDraft ? "Saved draft" : "Submitted")} rubric evaluation for project {assignedProject.Project.Title}.",
            CreatedAt = now
        });

        if (!request.IsDraft)
        {
            var adminIds = await _dbContext.Users.AsNoTracking()
                .Where(u => u.IsActive && u.Role == "admin")
                .Select(u => u.Id)
                .ToListAsync(cancellationToken);
            await _notifications.EnqueueUniqueAsync(
                adminIds,
                "Evaluation submitted",
                $"An evaluation for “{assignedProject.Project.Title}” was submitted and awaits publication.",
                "info",
                cancellationToken);
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
        if (transaction is not null) await transaction.CommitAsync(cancellationToken);

        var responseCriteria = criteria.Values
            .Concat(retainedScores.Select(score => score.RubricCriterion))
            .ToDictionary(criterion => criterion.Id);
        var scoreDtos = retainedScores.Concat(newScores)
            .Select(s =>
            {
                var c = responseCriteria[s.RubricCriterionId];
                return new EvaluationScoreDto(s.Id, c.Id, c.Name, c.MaximumMarks, s.AwardedMarks, s.Comments);
            })
            .OrderBy(s => s.CriterionName)
            .ToList();

        return Ok(new EvaluationDto(
            existing.Id,
            existing.ProjectId,
            existing.SubmissionId,
            existing.AdvisorId,
            existing.Status,
            existing.Feedback,
            existing.SubmittedAt,
            existing.PublishedAt,
            scoreDtos));
    }

    [HttpGet("submissions/{submissionId:guid}/download")]
    public async Task<IActionResult> DownloadSubmission(Guid submissionId, CancellationToken cancellationToken)
    {
        var advisorId = await ResolveAdvisorId(cancellationToken);
        if (!advisorId.HasValue) return Forbid();

        var submission = await (
            from s in _dbContext.Submissions.AsNoTracking()
            join p in _dbContext.Projects.AsNoTracking() on s.ProjectId equals p.Id
            join a in _dbContext.AdvisorAssignments.AsNoTracking() on p.GroupId equals a.GroupId
            where s.Id == submissionId && a.AdvisorId == advisorId.Value && a.EndedAt == null
            select s
        ).FirstOrDefaultAsync(cancellationToken);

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

    [HttpGet("overdue")]
    public async Task<ActionResult<IReadOnlyList<DeadlineWorkItem>>> GetOverdueMilestones(
        [FromQuery] int limit = 20,
        CancellationToken cancellationToken = default)
    {
        var advisorId = await ResolveAdvisorId(cancellationToken);
        if (!advisorId.HasValue) return Forbid();

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var rows = await (
            from milestone in _dbContext.Milestones.AsNoTracking()
            join project in _dbContext.Projects.AsNoTracking() on milestone.ProjectId equals project.Id
            join assignment in _dbContext.AdvisorAssignments.AsNoTracking() on project.GroupId equals assignment.GroupId
            where assignment.AdvisorId == advisorId.Value &&
                  assignment.EndedAt == null &&
                  milestone.Status != "Completed" &&
                  milestone.DueDate < today
            select new
            {
                milestone.Id,
                milestone.ProjectId,
                ProjectTitle = project.Title,
                milestone.Title,
                milestone.DueDate,
                milestone.Status
            }
        ).ToListAsync(cancellationToken);

        var items = rows.Select(r => new DeadlineWorkItem(
            r.Id,
            r.ProjectId,
            r.ProjectTitle,
            r.Title,
            r.DueDate,
            r.Status,
            today.DayNumber - r.DueDate.DayNumber));

        return Ok(DeadlinePriorityService.RankByUrgency(items, Math.Clamp(limit, 1, 100)));
    }

    private Guid? TryGetCurrentUserId()
    {
        var subject = User.FindFirst("sub")?.Value ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return Guid.TryParse(subject, out var userId) ? userId : null;
    }

    private async Task<Guid?> ResolveAdvisorId(CancellationToken cancellationToken)
    {
        var subject = User.FindFirst("sub")?.Value ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!Guid.TryParse(subject, out var userId)) return null;
        return await _dbContext.Advisors.AsNoTracking()
            .Where(advisor => advisor.UserId == userId && advisor.User.IsActive && advisor.User.Role == "advisor")
            .Select(advisor => (Guid?)advisor.Id)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private async Task<IReadOnlyList<SubmissionDto>> LoadSubmissions(Guid projectId, CancellationToken cancellationToken)
    {
        var rows = await _dbContext.Submissions.AsNoTracking()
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
            }).ToListAsync(cancellationToken);

        var ids = rows.Select(row => row.Id).ToArray();
        var reviews = await _dbContext.Reviews.AsNoTracking()
            .Where(review => ids.Contains(review.SubmissionId))
            .OrderBy(review => review.ReviewedAt)
            .Select(review => new { review.SubmissionId, Dto = new ReviewDto(review.Id, review.AdvisorId, review.Decision, review.Comments, review.ReviewedAt) })
            .ToListAsync(cancellationToken);
        var reviewsBySubmission = reviews.GroupBy(review => review.SubmissionId)
            .ToDictionary(group => group.Key, group => (IReadOnlyList<ReviewDto>)group.Select(review => review.Dto).ToList());

        return rows.Select(row => new SubmissionDto(
            row.Id, row.ProjectId, row.MilestoneId, row.SubmittedByUserId, row.Type, row.Version,
            row.FileName, row.ContentType, row.FileSizeBytes, row.Status, row.SubmittedAt,
            reviewsBySubmission.GetValueOrDefault(row.Id) ?? [])).ToList();
    }
}

public sealed record AdvisorGroupDto(
    Guid GroupId,
    Guid AcademicSessionId,
    string AcademicSessionName,
    string FormationMethod,
    string Status,
    DateTimeOffset CreatedAt,
    Guid? ProjectId,
    string? ProjectTitle,
    string? ProjectStatus,
    IReadOnlyList<GroupMemberDto> Members);
