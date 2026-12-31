using System.Data;
using System.Security.Claims;
using System.Text.Json;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Dtos;
using FYPManagementSystem.Api.Models.Audit;
using FYPManagementSystem.Api.Models.Evaluations;
using FYPManagementSystem.Api.Services;
using FYPManagementSystem.Api.Services.Dsa;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api")]
public sealed class EvaluationCorrectionsController : ControllerBase
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly ApplicationDbContext _dbContext;
    private readonly NotificationService _notifications;

    public EvaluationCorrectionsController(ApplicationDbContext dbContext, NotificationService notifications)
    {
        _dbContext = dbContext;
        _notifications = notifications;
    }

    [HttpPost("evaluations/{evaluationId:guid}/correction-requests")]
    [Authorize]
    public async Task<ActionResult<EvaluationCorrectionDto>> RequestCorrection(
        Guid evaluationId,
        [FromBody] CreateEvaluationCorrectionRequest request,
        CancellationToken cancellationToken)
    {
        var actorUserId = TryGetCurrentUserId();
        if (!actorUserId.HasValue) return Unauthorized();

        var actor = await _dbContext.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == actorUserId.Value && u.IsActive, cancellationToken);
        if (actor is null) return Forbid();

        var reason = request.Reason?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(reason) || reason.Length > 1000)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid correction reason",
                Detail = "A clear reason (1–1000 characters) is required for published mark corrections.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken)
            : null;


        var evaluation = await _dbContext.Evaluations.AsNoTracking()
            .FirstOrDefaultAsync(e => e.Id == evaluationId, cancellationToken);
        if (evaluation is null) return NotFound();

        if (!string.Equals(evaluation.Status, "Published", StringComparison.OrdinalIgnoreCase))
        {
            return Conflict(new ProblemDetails
            {
                Title = "Evaluation is not published",
                Detail = "Correction workflows apply only to published evaluations.",
                Status = StatusCodes.Status409Conflict
            });
        }

        var project = await _dbContext.Projects.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == evaluation.ProjectId, cancellationToken);
        if (project is null) return NotFound();

        if (actor.Role == "advisor")
        {
            var isAssignedAdvisor = await _dbContext.Advisors.AsNoTracking()
                .AnyAsync(a => a.UserId == actor.Id && a.Id == evaluation.AdvisorId &&
                               _dbContext.AdvisorAssignments.Any(aa => aa.GroupId == project.GroupId && aa.AdvisorId == a.Id && aa.EndedAt == null),
                    cancellationToken);
            if (!isAssignedAdvisor) return Forbid();
        }
        else if (actor.Role != "admin")
        {
            return Forbid();
        }

        var hasPendingCorrection = await _dbContext.EvaluationCorrections.AsNoTracking()
            .AnyAsync(item => item.EvaluationId == evaluationId && item.Status == "Pending", cancellationToken);
        if (hasPendingCorrection)
        {
            return Conflict(new ProblemDetails { Title = "A correction request is already pending", Detail = "Wait for the existing request to be reviewed before submitting another one.", Status = StatusCodes.Status409Conflict });
        }

        if (request.Scores is null || request.Scores.Count == 0)
        {
            return BadRequest(new ProblemDetails { Title = "Updated criterion scores are required", Status = StatusCodes.Status400BadRequest });
        }
        if (request.Scores.Select(item => item.RubricCriterionId).Distinct().Count() != request.Scores.Count)
        {
            return BadRequest(new ProblemDetails { Title = "Duplicate rubric criterion", Detail = "Each rubric criterion may appear only once.", Status = StatusCodes.Status400BadRequest });
        }

        // Corrections replace the published score set, so use that evaluation's
        // criteria rather than the currently active rubric. Otherwise a rubric
        // change can silently remove scores or reject a valid historical result.
        var oldScores = await (
            from score in _dbContext.EvaluationScores.AsNoTracking()
            join c in _dbContext.RubricCriteria.AsNoTracking() on score.RubricCriterionId equals c.Id
            where score.EvaluationId == evaluationId
            orderby c.Name
            select new CorrectionScoreSnapshot(c.Id, c.Name, c.MaximumMarks, score.AwardedMarks, score.Comments)
        ).ToListAsync(cancellationToken);
        if (oldScores.Count == 0)
        {
            return Conflict(new ProblemDetails { Title = "Evaluation has no criterion scores", Detail = "A published evaluation must have criterion scores before a correction can be requested.", Status = StatusCodes.Status409Conflict });
        }

        var oldScoreByCriterion = oldScores.ToDictionary(score => score.RubricCriterionId);
        if (request.Scores.Any(item => !oldScoreByCriterion.ContainsKey(item.RubricCriterionId)))
        {
            return BadRequest(new ProblemDetails { Title = "Unknown rubric criterion", Detail = "Every proposed score must belong to the published evaluation.", Status = StatusCodes.Status400BadRequest });
        }
        if (request.Scores.Count != oldScores.Count)
        {
            return BadRequest(new ProblemDetails { Title = "Incomplete criterion scores", Detail = "Provide one proposed score for every criterion in the published evaluation.", Status = StatusCodes.Status400BadRequest });
        }

        foreach (var item in request.Scores)
        {
            var criterion = oldScoreByCriterion[item.RubricCriterionId];
            if (item.AwardedMarks < 0 || item.AwardedMarks > criterion.MaximumMarks)
            {
                return BadRequest(new ProblemDetails
                {
                    Title = "Invalid criterion score",
                    Detail = $"Score for {criterion.CriterionName} must be between 0 and {criterion.MaximumMarks}.",
                    Status = StatusCodes.Status400BadRequest
                });
            }
            if ((item.Comments?.Length ?? 0) > 1000)
            {
                return BadRequest(new ProblemDetails
                {
                    Title = "Criterion comments are too long",
                    Detail = "Comments for each criterion must be 1,000 characters or fewer.",
                    Status = StatusCodes.Status400BadRequest
                });
            }
        }

        var newScores = request.Scores
            .Select(s =>
            {
                var oldScore = oldScoreByCriterion[s.RubricCriterionId];
                return new CorrectionScoreSnapshot(
                    oldScore.RubricCriterionId,
                    oldScore.CriterionName,
                    oldScore.MaximumMarks,
                    s.AwardedMarks,
                    s.Comments?.Trim() ?? oldScore.Comments);
            })
            .OrderBy(s => s.CriterionName)
            .ToList();

        var oldTotal = oldScores.Sum(s => s.AwardedMarks);
        var newTotal = newScores.Sum(s => s.AwardedMarks);
        var now = DateTimeOffset.UtcNow;

        var correction = new EvaluationCorrection
        {
            Id = Guid.NewGuid(),
            EvaluationId = evaluationId,
            RequestedByUserId = actor.Id,
            Reason = reason,
            Status = "Pending",
            OldTotal = oldTotal,
            NewTotal = newTotal,
            OldScoresJson = JsonSerializer.Serialize(oldScores, JsonOptions),
            NewScoresJson = JsonSerializer.Serialize(newScores, JsonOptions),
            CreatedAt = now
        };

        _dbContext.EvaluationCorrections.Add(correction);
        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = actor.Id,
            Action = "Requested mark correction",
            EntityType = "EvaluationCorrection",
            EntityId = correction.Id,
            Details = $"Requested a mark correction for {project.Title} (from {oldTotal} to {newTotal}). Reason: {reason}",
            CreatedAt = now
        });

        var adminIds = await _dbContext.Users.AsNoTracking()
            .Where(u => u.IsActive && u.Role == "admin")
            .Select(u => u.Id)
            .ToListAsync(cancellationToken);

        await _notifications.EnqueueUniqueAsync(
            adminIds,
            "Mark correction requested",
            $"{actor.FullName} requested a mark correction for “{project.Title}” ({oldTotal} → {newTotal}).",
            "warning",
            cancellationToken);

        await _dbContext.SaveChangesAsync(cancellationToken);
        if (transaction is not null) await transaction.CommitAsync(cancellationToken);

        return StatusCode(
            StatusCodes.Status201Created,
            ToDto(correction, project.Title, actor.FullName, null, oldScores, newScores));
    }

    [HttpGet("admin/correction-requests")]
    [Authorize(Policy = AdminAuthorization.PolicyName)]
    public async Task<ActionResult<IReadOnlyList<EvaluationCorrectionDto>>> GetAdminCorrections(
        [FromQuery] string? status = null,
        CancellationToken cancellationToken = default)
    {
        var query =
            from corr in _dbContext.EvaluationCorrections.AsNoTracking()
            join eval in _dbContext.Evaluations.AsNoTracking() on corr.EvaluationId equals eval.Id
            join project in _dbContext.Projects.AsNoTracking() on eval.ProjectId equals project.Id
            join reqUser in _dbContext.Users.AsNoTracking() on corr.RequestedByUserId equals reqUser.Id
            join appUser in _dbContext.Users.AsNoTracking() on corr.ApprovedByUserId equals (Guid?)appUser.Id into appUsers
            from appUser in appUsers.DefaultIfEmpty()
            select new
            {
                corr,
                ProjectTitle = project.Title,
                RequestedByName = reqUser.FullName,
                ApprovedByName = appUser == null ? null : appUser.FullName
            };

        if (!string.IsNullOrWhiteSpace(status))
        {
            var filter = status.Trim();
            query = query.Where(x => x.corr.Status == filter);
        }

        var rows = await query.OrderByDescending(x => x.corr.CreatedAt).ToListAsync(cancellationToken);
        return Ok(rows.Select(r => ToDto(
            r.corr,
            r.ProjectTitle,
            r.RequestedByName,
            r.ApprovedByName,
            DeserializeScores(r.corr.OldScoresJson),
            DeserializeScores(r.corr.NewScoresJson))).ToList());
    }

    [HttpGet("advisor/correction-requests")]
    [Authorize(Policy = AdvisorAuthorization.PolicyName)]
    public async Task<ActionResult<IReadOnlyList<EvaluationCorrectionDto>>> GetAdvisorCorrections(CancellationToken cancellationToken)
    {
        var userId = TryGetCurrentUserId();
        if (!userId.HasValue) return Forbid();

        var advisorId = await _dbContext.Advisors.AsNoTracking()
            .Where(a => a.UserId == userId.Value && a.User.IsActive)
            .Select(a => (Guid?)a.Id)
            .FirstOrDefaultAsync(cancellationToken);
        if (!advisorId.HasValue) return Forbid();

        var rows = await (
            from corr in _dbContext.EvaluationCorrections.AsNoTracking()
            join eval in _dbContext.Evaluations.AsNoTracking() on corr.EvaluationId equals eval.Id
            join project in _dbContext.Projects.AsNoTracking() on eval.ProjectId equals project.Id
            join reqUser in _dbContext.Users.AsNoTracking() on corr.RequestedByUserId equals reqUser.Id
            join appUser in _dbContext.Users.AsNoTracking() on corr.ApprovedByUserId equals (Guid?)appUser.Id into appUsers
            from appUser in appUsers.DefaultIfEmpty()
            where eval.AdvisorId == advisorId.Value
            orderby corr.CreatedAt descending
            select new
            {
                corr,
                ProjectTitle = project.Title,
                RequestedByName = reqUser.FullName,
                ApprovedByName = appUser == null ? null : appUser.FullName
            }).ToListAsync(cancellationToken);

        return Ok(rows.Select(r => ToDto(
            r.corr,
            r.ProjectTitle,
            r.RequestedByName,
            r.ApprovedByName,
            DeserializeScores(r.corr.OldScoresJson),
            DeserializeScores(r.corr.NewScoresJson))).ToList());
    }

    [HttpPost("admin/correction-requests/{correctionId:guid}/review")]
    [Authorize(Policy = AdminAuthorization.PolicyName)]
    public async Task<ActionResult<EvaluationCorrectionDto>> ReviewCorrection(
        Guid correctionId,
        [FromBody] ReviewEvaluationCorrectionRequest request,
        CancellationToken cancellationToken)
    {
        var adminUserId = TryGetCurrentUserId();
        if (!adminUserId.HasValue) return Unauthorized();

        var decision = request.Decision?.Trim() ?? string.Empty;
        if (!StatusTransitionValidator.CanTransitionRequest("Pending", decision))
        {
            return BadRequest(new ProblemDetails { Title = "Invalid decision", Detail = "Decision must be Approved or Rejected.", Status = StatusCodes.Status400BadRequest });
        }

        var normalizedDecision = string.Equals(decision, "approved", StringComparison.OrdinalIgnoreCase) ? "Approved" : "Rejected";
        if ((request.ReviewNotes?.Length ?? 0) > 1000)
        {
            return BadRequest(new ProblemDetails { Title = "Review notes are too long", Status = StatusCodes.Status400BadRequest });
        }

        await using var transaction = _dbContext.Database.CurrentTransaction is null
            ? await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken)
            : null;

        var correction = await _dbContext.EvaluationCorrections.FirstOrDefaultAsync(c => c.Id == correctionId, cancellationToken);
        if (correction is null) return NotFound();
        if (!StatusTransitionValidator.CanTransitionRequest(correction.Status, normalizedDecision))
        {
            return Conflict(new ProblemDetails { Title = "Correction request has already been reviewed", Status = StatusCodes.Status409Conflict });
        }

        var evaluation = await _dbContext.Evaluations.FirstOrDefaultAsync(e => e.Id == correction.EvaluationId, cancellationToken);
        if (evaluation is null) return NotFound();

        var project = await _dbContext.Projects.AsNoTracking()
            .FirstAsync(p => p.Id == evaluation.ProjectId, cancellationToken);

        var newScores = DeserializeScores(correction.NewScoresJson);
        var oldScores = DeserializeScores(correction.OldScoresJson);
        var now = DateTimeOffset.UtcNow;

        if (normalizedDecision == "Approved")
        {
            if (!string.Equals(evaluation.Status, "Published", StringComparison.OrdinalIgnoreCase))
            {
                return Conflict(new ProblemDetails { Title = "Evaluation is no longer published", Detail = "The evaluation status changed after the correction request was created.", Status = StatusCodes.Status409Conflict });
            }

            var currentScores = await (
                from score in _dbContext.EvaluationScores.AsNoTracking()
                join criterion in _dbContext.RubricCriteria.AsNoTracking() on score.RubricCriterionId equals criterion.Id
                where score.EvaluationId == evaluation.Id
                select new CorrectionScoreSnapshot(criterion.Id, criterion.Name, criterion.MaximumMarks, score.AwardedMarks, score.Comments)
            ).ToListAsync(cancellationToken);
            if (!ScoresMatch(oldScores, currentScores))
            {
                return Conflict(new ProblemDetails { Title = "Correction request is stale", Detail = "The published marks changed after this request was created. Submit a new request against the current marks.", Status = StatusCodes.Status409Conflict });
            }

            // Requests created by older clients could contain only the changed
            // criteria. Reconcile those snapshots against the published set so
            // omitted criteria keep their values instead of being deleted.
            if (oldScores.Count == 0 || newScores.Count == 0)
            {
                return Conflict(new ProblemDetails
                {
                    Title = "Correction snapshot is incomplete",
                    Detail = "The stored correction does not contain a usable published score set. Reject it and submit a new request.",
                    Status = StatusCodes.Status409Conflict
                });
            }

            var oldScoreByCriterion = oldScores.ToDictionary(score => score.RubricCriterionId);
            var proposedByCriterion = new Dictionary<Guid, CorrectionScoreSnapshot>();
            foreach (var proposed in newScores)
            {
                if (!oldScoreByCriterion.TryGetValue(proposed.RubricCriterionId, out var oldScore) ||
                    proposed.AwardedMarks < 0 || proposed.AwardedMarks > oldScore.MaximumMarks ||
                    !proposedByCriterion.TryAdd(proposed.RubricCriterionId, proposed))
                {
                    return Conflict(new ProblemDetails
                    {
                        Title = "Correction snapshot is invalid",
                        Detail = "The stored correction contains an unknown, duplicate, or out-of-range score. Submit a new request.",
                        Status = StatusCodes.Status409Conflict
                    });
                }
            }

            newScores = oldScores.Select(oldScore =>
                proposedByCriterion.TryGetValue(oldScore.RubricCriterionId, out var proposed)
                    ? proposed with
                    {
                        CriterionName = oldScore.CriterionName,
                        MaximumMarks = oldScore.MaximumMarks,
                        Comments = proposed.Comments ?? oldScore.Comments
                    }
                    : oldScore)
                .OrderBy(score => score.CriterionName)
                .ToList();
            correction.NewScoresJson = JsonSerializer.Serialize(newScores, JsonOptions);
            correction.NewTotal = newScores.Sum(score => score.AwardedMarks);

            // Update existing rows rather than deleting and reinserting the full
            // set. This avoids transient unique-key conflicts and preserves score
            // identities for the evaluation's historical readers.
            var existingScores = await _dbContext.EvaluationScores
                .Where(s => s.EvaluationId == evaluation.Id)
                .ToListAsync(cancellationToken);
            var existingByCriterion = existingScores.ToDictionary(score => score.RubricCriterionId);
            var newScoreByCriterion = newScores.ToDictionary(score => score.RubricCriterionId);

            foreach (var proposed in newScores)
            {
                if (existingByCriterion.TryGetValue(proposed.RubricCriterionId, out var existingScore))
                {
                    existingScore.AwardedMarks = proposed.AwardedMarks;
                    existingScore.Comments = proposed.Comments;
                }
                else
                {
                    _dbContext.EvaluationScores.Add(new EvaluationScore
                    {
                        Id = Guid.NewGuid(),
                        EvaluationId = evaluation.Id,
                        RubricCriterionId = proposed.RubricCriterionId,
                        AwardedMarks = proposed.AwardedMarks,
                        Comments = proposed.Comments
                    });
                }
            }

            foreach (var existingScore in existingScores)
            {
                if (!newScoreByCriterion.ContainsKey(existingScore.RubricCriterionId))
                {
                    _dbContext.EvaluationScores.Remove(existingScore);
                }
            }
        }

        correction.Status = normalizedDecision;
        correction.ApprovedByUserId = adminUserId.Value;
        correction.ReviewNotes = request.ReviewNotes?.Trim();
        correction.ReviewedAt = now;

        _dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = adminUserId.Value,
            Action = $"{normalizedDecision} published mark correction",
            EntityType = "EvaluationCorrection",
            EntityId = correction.Id,
            Details = $"Published mark correction for {project.Title} (from {correction.OldTotal} to {correction.NewTotal}): {normalizedDecision}.",
            CreatedAt = now
        });

        var studentUserIds = await _dbContext.GroupMembers.AsNoTracking()
            .Where(m => m.GroupId == project.GroupId && m.Status == "Active")
            .Select(m => m.Student.UserId)
            .ToListAsync(cancellationToken);

        var advisorUserId = await _dbContext.Advisors.AsNoTracking()
            .Where(a => a.Id == evaluation.AdvisorId)
            .Select(a => a.UserId)
            .FirstAsync(cancellationToken);

        var recipients = normalizedDecision == "Approved"
            ? studentUserIds.Append(advisorUserId).Append(correction.RequestedByUserId)
            : new[] { correction.RequestedByUserId, advisorUserId };

        await _notifications.EnqueueUniqueAsync(
            recipients,
            normalizedDecision == "Approved" ? "Published results updated" : "Mark correction rejected",
            normalizedDecision == "Approved"
                ? $"Authorized mark correction for “{project.Title}” was approved ({correction.OldTotal} → {correction.NewTotal})."
                : $"Mark correction request for “{project.Title}” was rejected.",
            normalizedDecision == "Approved" ? "info" : "warning",
            cancellationToken);

        await _dbContext.SaveChangesAsync(cancellationToken);
        if (transaction is not null) await transaction.CommitAsync(cancellationToken);

        var reqUserName = await _dbContext.Users.AsNoTracking()
            .Where(u => u.Id == correction.RequestedByUserId)
            .Select(u => u.FullName)
            .FirstAsync(cancellationToken);

        var appUserName = await _dbContext.Users.AsNoTracking()
            .Where(u => u.Id == adminUserId.Value)
            .Select(u => u.FullName)
            .FirstAsync(cancellationToken);

        return Ok(ToDto(
            correction,
            project.Title,
            reqUserName,
            appUserName,
            DeserializeScores(correction.OldScoresJson),
            newScores));
    }

    private Guid? TryGetCurrentUserId()
    {
        var subject = User.FindFirst("sub")?.Value ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return Guid.TryParse(subject, out var userId) ? userId : null;
    }

    private static bool ScoresMatch(
        IReadOnlyList<CorrectionScoreSnapshot> expected,
        IReadOnlyList<CorrectionScoreSnapshot> actual)
    {
        if (expected.Count != actual.Count ||
            expected.Select(score => score.RubricCriterionId).Distinct().Count() != expected.Count ||
            actual.Select(score => score.RubricCriterionId).Distinct().Count() != actual.Count)
        {
            return false;
        }

        var actualByCriterion = actual.ToDictionary(score => score.RubricCriterionId);
        return expected.All(expectedScore =>
            actualByCriterion.TryGetValue(expectedScore.RubricCriterionId, out var actualScore) &&
            actualScore.AwardedMarks == expectedScore.AwardedMarks &&
            actualScore.MaximumMarks == expectedScore.MaximumMarks &&
            string.Equals(actualScore.Comments, expectedScore.Comments, StringComparison.Ordinal));
    }

    private static IReadOnlyList<CorrectionScoreSnapshot> DeserializeScores(string json) =>
        JsonSerializer.Deserialize<List<CorrectionScoreSnapshot>>(json, JsonOptions) ?? [];

    private static EvaluationCorrectionDto ToDto(
        EvaluationCorrection corr,
        string projectTitle,
        string requestedByName,
        string? approvedByName,
        IReadOnlyList<CorrectionScoreSnapshot> oldScores,
        IReadOnlyList<CorrectionScoreSnapshot> newScores) =>
        new(
            corr.Id,
            corr.EvaluationId,
            projectTitle,
            requestedByName,
            approvedByName,
            corr.Reason,
            corr.Status,
            corr.OldTotal,
            corr.NewTotal,
            oldScores,
            newScores,
            corr.ReviewNotes,
            corr.CreatedAt,
            corr.ReviewedAt);
}

public sealed record CreateEvaluationCorrectionRequest(
    string Reason,
    IReadOnlyList<EvaluationScoreInputDto> Scores);

public sealed record ReviewEvaluationCorrectionRequest(string Decision, string? ReviewNotes);

public sealed record CorrectionScoreSnapshot(
    Guid RubricCriterionId,
    string CriterionName,
    decimal MaximumMarks,
    decimal AwardedMarks,
    string? Comments);

public sealed record EvaluationCorrectionDto(
    Guid Id,
    Guid EvaluationId,
    string ProjectTitle,
    string RequestedByName,
    string? ApprovedByName,
    string Reason,
    string Status,
    decimal OldTotal,
    decimal NewTotal,
    IReadOnlyList<CorrectionScoreSnapshot> OldScores,
    IReadOnlyList<CorrectionScoreSnapshot> NewScores,
    string? ReviewNotes,
    DateTimeOffset CreatedAt,
    DateTimeOffset? ReviewedAt);
