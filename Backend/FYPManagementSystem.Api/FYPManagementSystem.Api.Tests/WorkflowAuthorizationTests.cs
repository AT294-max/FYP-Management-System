using System.Security.Claims;
using FYPManagementSystem.Api.Controllers;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Dtos;
using FYPManagementSystem.Api.Models.Academic;
using FYPManagementSystem.Api.Models.Evaluations;
using FYPManagementSystem.Api.Models.Groups;
using FYPManagementSystem.Api.Models.Projects;
using FYPManagementSystem.Api.Models.Submissions;
using FYPManagementSystem.Api.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace FYPManagementSystem.Api.Tests;

public static class WorkflowAuthorizationTests
{
    private static string? ResolveConnectionString()
    {
        var config = new ConfigurationBuilder()
            .AddUserSecrets(typeof(ApplicationDbContext).Assembly, optional: true)
            .AddEnvironmentVariables()
            .Build();
        return config.GetConnectionString("DefaultConnection");
    }

    public static async Task RunAllPostgreSqlRolledBackTestsAsync()
    {
        var connStr = ResolveConnectionString();
        if (string.IsNullOrWhiteSpace(connStr))
        {
            Console.WriteLine("[SKIP] PostgreSQL integration tests skipped (ConnectionStrings:DefaultConnection not configured).");
            return;
        }

        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql(connStr)
            .Options;

        await using var db = new ApplicationDbContext(options);
        var adminUser = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.IsActive && u.Role == "admin");
        var students = await db.Students.Include(s => s.User).AsNoTracking()
            .Where(s => s.User.IsActive && s.User.Role == "student")
            .Take(3)
            .ToListAsync();
        var advisors = await db.Advisors.Include(a => a.User).AsNoTracking()
            .Where(a => a.User.IsActive && a.User.Role == "advisor")
            .Take(2)
            .ToListAsync();

        if (adminUser is null || students.Count < 2 || advisors.Count < 1)
        {
            Console.WriteLine($"[SKIP] PostgreSQL integration tests require >=1 admin, >=2 students, >=1 advisor (found admin={adminUser is not null}, students={students.Count}, advisors={advisors.Count}).");
            return;
        }

        await GroupInvitations_EnforceAuthorizationDuplicatesMaxSizeAndAcceptWorkflow(db, students);
        await EvaluationCorrections_RequirePublishedEvaluation_AndApprovalUpdatesScores(db, adminUser.Id, advisors[0], students[0]);

        await using var tx = await db.Database.BeginTransactionAsync();
        try
        {
            await DeadlineRequests_RequireAssignedAdvisor_AndAdminApprovalUpdatesMilestone(db, adminUser.Id, advisors);
            await NotificationService_DeduplicatesUnreadNotificationsWithinWindow(db, students[0].UserId);
        }
        finally
        {
            await tx.RollbackAsync();
        }
    }

    private static void SetUser(ControllerBase controller, Guid userId, string role)
    {
        var identity = new ClaimsIdentity(
        [
            new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
            new Claim("sub", userId.ToString()),
            new Claim(ClaimTypes.Role, role)
        ], "TestAuth");
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) }
        };
    }

    private static async Task GroupInvitations_EnforceAuthorizationDuplicatesMaxSizeAndAcceptWorkflow(
        ApplicationDbContext db,
        IReadOnlyList<FYPManagementSystem.Api.Models.Identity.Student> students)
    {
        var notifications = new NotificationService(db);
        var s1 = students[0];
        var s2 = students[1];

        var session = new AcademicSession
        {
            Id = Guid.NewGuid(),
            Name = $"Test Session {Guid.NewGuid():N}"[..32],
            StartDate = new DateOnly(2026, 9, 1),
            EndDate = new DateOnly(2027, 6, 30),
            Status = "Active",
            MinGroupSize = 2,
            MaxGroupSize = 2
        };

        var group = new FypGroup
        {
            Id = Guid.NewGuid(),
            AcademicSessionId = session.Id,
            Status = "Pending",
            FormationMethod = "StudentProposal",
            CreatedByUserId = s1.UserId
        };
        var member1 = new GroupMember
        {
            Id = Guid.NewGuid(),
            GroupId = group.Id,
            StudentId = s1.Id,
            AcademicSessionId = session.Id,
            Status = "Active"
        };

        var testStartedAt = DateTimeOffset.UtcNow.AddSeconds(-5);
        db.AcademicSessions.Add(session);
        db.FypGroups.Add(group);
        db.GroupMembers.Add(member1);
        await db.SaveChangesAsync();

        try
        {
            var controller = new GroupInvitationsController(db, notifications);
            SetUser(controller, s1.UserId, "student");

            var sendRes = await controller.SendInvitation(group.Id, new SendGroupInvitationRequest(s2.RegistrationNumber), CancellationToken.None);
            var inviteDto = TestAssert.IsCreated<GroupInvitationDto>(sendRes.Result);

            var dupRes = await controller.SendInvitation(group.Id, new SendGroupInvitationRequest(s2.RegistrationNumber), CancellationToken.None);
            TestAssert.IsType<ConflictObjectResult>(dupRes.Result);

            SetUser(controller, s1.UserId, "student");
            var nonInviteeRes = await controller.AcceptInvitation(inviteDto.Id, CancellationToken.None);
            TestAssert.IsType<ForbidResult>(nonInviteeRes);

            SetUser(controller, s2.UserId, "student");
            var acceptRes = await controller.AcceptInvitation(inviteDto.Id, CancellationToken.None);
            TestAssert.IsType<NoContentResult>(acceptRes);
            TestAssert.Equal(2, await db.GroupMembers.CountAsync(m => m.GroupId == group.Id));

            if (students.Count >= 3)
            {
                SetUser(controller, s1.UserId, "student");
                var fullRes = await controller.SendInvitation(group.Id, new SendGroupInvitationRequest(students[2].RegistrationNumber), CancellationToken.None);
                TestAssert.IsType<BadRequestObjectResult>(fullRes.Result);
            }
        }
        finally
        {
            await db.Notifications.Where(n => (n.UserId == s1.UserId || n.UserId == s2.UserId) && n.CreatedAt >= testStartedAt && EF.Functions.ILike(n.Title, "%invitation%")).ExecuteDeleteAsync();
            await db.AuditLogs.Where(a => a.EntityId == group.Id).ExecuteDeleteAsync();
            await db.GroupInvitations.Where(i => i.GroupId == group.Id).ExecuteDeleteAsync();
            await db.GroupMembers.Where(m => m.GroupId == group.Id).ExecuteDeleteAsync();
            await db.FypGroups.Where(g => g.Id == group.Id).ExecuteDeleteAsync();
            await db.AcademicSessions.Where(s => s.Id == session.Id).ExecuteDeleteAsync();
        }
    }

    private static async Task DeadlineRequests_RequireAssignedAdvisor_AndAdminApprovalUpdatesMilestone(
        ApplicationDbContext db,
        Guid adminUserId,
        IReadOnlyList<FYPManagementSystem.Api.Models.Identity.Advisor> advisors)
    {
        var notifications = new NotificationService(db);
        var adv1 = advisors[0];

        var session = new AcademicSession
        {
            Id = Guid.NewGuid(),
            Name = $"DL Session {Guid.NewGuid():N}"[..32],
            StartDate = new DateOnly(2026, 9, 1),
            EndDate = new DateOnly(2027, 6, 30),
            Status = "Active"
        };

        var group = new FypGroup
        {
            Id = Guid.NewGuid(),
            AcademicSessionId = session.Id,
            FormationMethod = "AdminAssigned",
            Status = "Active",
            CreatedByUserId = adminUserId
        };
        var assignment = new AdvisorAssignment
        {
            Id = Guid.NewGuid(),
            GroupId = group.Id,
            AdvisorId = adv1.Id,
            AssignedByUserId = adminUserId
        };
        var project = new Project { Id = Guid.NewGuid(), GroupId = group.Id, Title = "Smart Lab", Status = "Active" };
        var milestone = new Milestone
        {
            Id = Guid.NewGuid(),
            ProjectId = project.Id,
            Title = "SRS Document",
            DueDate = new DateOnly(2026, 10, 15),
            Status = "Pending"
        };

        db.AcademicSessions.Add(session);
        db.FypGroups.Add(group);
        db.AdvisorAssignments.Add(assignment);
        db.Projects.Add(project);
        db.Milestones.Add(milestone);
        await db.SaveChangesAsync();

        var controller = new DeadlineRequestsController(db, notifications);

        if (advisors.Count > 1)
        {
            SetUser(controller, advisors[1].UserId, "advisor");
            var unassignedRes = await controller.CreateRequest(
                milestone.Id,
                new CreateDeadlineChangeRequest(new DateOnly(2026, 10, 25), "Lab outage"),
                CancellationToken.None);
            TestAssert.IsType<NotFoundResult>(unassignedRes.Result);
        }

        SetUser(controller, adv1.UserId, "advisor");
        var createRes = await controller.CreateRequest(
            milestone.Id,
            new CreateDeadlineChangeRequest(new DateOnly(2026, 10, 25), "Lab outage"),
            CancellationToken.None);
        var reqDto = TestAssert.IsCreated<DeadlineChangeRequestDto>(createRes.Result);
        TestAssert.Equal("Pending", reqDto.Status);

        SetUser(controller, adminUserId, "admin");
        var reviewRes = await controller.ReviewRequest(
            reqDto.Id,
            new ReviewDeadlineChangeRequest("Approved", "Approved for lab outage"),
            CancellationToken.None);
        var ok = TestAssert.IsType<OkObjectResult>(reviewRes.Result);
        var updatedDto = TestAssert.IsType<DeadlineChangeRequestDto>(ok.Value);
        TestAssert.Equal("Approved", updatedDto.Status);

        var reloadedMilestone = await db.Milestones.FindAsync(milestone.Id);
        TestAssert.Equal(new DateOnly(2026, 10, 25), reloadedMilestone!.DueDate);
    }

    private static async Task EvaluationCorrections_RequirePublishedEvaluation_AndApprovalUpdatesScores(
        ApplicationDbContext db,
        Guid adminUserId,
        FYPManagementSystem.Api.Models.Identity.Advisor adv,
        FYPManagementSystem.Api.Models.Identity.Student stu)
    {
        var notifications = new NotificationService(db);

        var session = new AcademicSession
        {
            Id = Guid.NewGuid(),
            Name = $"EC Session {Guid.NewGuid():N}"[..32],
            StartDate = new DateOnly(2026, 9, 1),
            EndDate = new DateOnly(2027, 6, 30),
            Status = "Active"
        };
        var group = new FypGroup { Id = Guid.NewGuid(), AcademicSessionId = session.Id, FormationMethod = "AdminAssigned", Status = "Active", CreatedByUserId = adminUserId };
        var assignment = new AdvisorAssignment { Id = Guid.NewGuid(), GroupId = group.Id, AdvisorId = adv.Id, AssignedByUserId = adminUserId };
        var project = new Project { Id = Guid.NewGuid(), GroupId = group.Id, Title = "AI Grader", Status = "Active" };
        var sub = new Submission
        {
            Id = Guid.NewGuid(),
            ProjectId = project.Id,
            SubmittedByUserId = stu.UserId,
            Type = "Proposal",
            Version = 1,
            FileName = "proposal.pdf",
            StorageKey = "local/proposal.pdf",
            Status = "approved"
        };
        var criterion = new RubricCriterion { Id = Guid.NewGuid(), Name = $"Design {Guid.NewGuid():N}"[..20], MaximumMarks = 20, IsActive = true };
        var evaluation = new Evaluation
        {
            Id = Guid.NewGuid(),
            ProjectId = project.Id,
            SubmissionId = sub.Id,
            AdvisorId = adv.Id,
            Status = "Submitted"
        };
        var score = new EvaluationScore
        {
            Id = Guid.NewGuid(),
            EvaluationId = evaluation.Id,
            RubricCriterionId = criterion.Id,
            AwardedMarks = 14
        };

        var testStartedAt = DateTimeOffset.UtcNow.AddSeconds(-5);
        db.AcademicSessions.Add(session);
        db.FypGroups.Add(group);
        db.AdvisorAssignments.Add(assignment);
        db.Projects.Add(project);
        db.Submissions.Add(sub);
        db.RubricCriteria.Add(criterion);
        db.Evaluations.Add(evaluation);
        db.EvaluationScores.Add(score);
        await db.SaveChangesAsync();

        try
        {
            var controller = new EvaluationCorrectionsController(db, notifications);
            SetUser(controller, adv.UserId, "advisor");

            var notPublishedRes = await controller.RequestCorrection(
                evaluation.Id,
                new CreateEvaluationCorrectionRequest("Typo", [new EvaluationScoreInputDto(criterion.Id, 18, null)]),
                CancellationToken.None);
            TestAssert.IsType<ConflictObjectResult>(notPublishedRes.Result);

            evaluation.Status = "Published";
            await db.SaveChangesAsync();

            var reqRes = await controller.RequestCorrection(
                evaluation.Id,
                new CreateEvaluationCorrectionRequest("Panel re-total", [new EvaluationScoreInputDto(criterion.Id, 18, "Updated")]),
                CancellationToken.None);
            var corrDto = TestAssert.IsCreated<EvaluationCorrectionDto>(reqRes.Result);
            TestAssert.Equal(14m, corrDto.OldTotal);
            TestAssert.Equal(18m, corrDto.NewTotal);

            SetUser(controller, adminUserId, "admin");
            var approveRes = await controller.ReviewCorrection(
                corrDto.Id,
                new ReviewEvaluationCorrectionRequest("Approved", "Verified sheet"),
                CancellationToken.None);
            var ok = TestAssert.IsType<OkObjectResult>(approveRes.Result);
            var approved = TestAssert.IsType<EvaluationCorrectionDto>(ok.Value);
            TestAssert.Equal("Approved", approved.Status);
            TestAssert.Equal(18m, (await db.EvaluationScores.FirstAsync(s => s.EvaluationId == evaluation.Id)).AwardedMarks);
        }
        finally
        {
            await db.Notifications.Where(n => n.CreatedAt >= testStartedAt && EF.Functions.ILike(n.Title, "%correction%")).ExecuteDeleteAsync();
            await db.AuditLogs.Where(a => a.CreatedAt >= testStartedAt && EF.Functions.ILike(a.EntityType, "%Correction%")).ExecuteDeleteAsync();
            await db.EvaluationCorrections.Where(c => c.EvaluationId == evaluation.Id).ExecuteDeleteAsync();
            await db.EvaluationScores.Where(s => s.EvaluationId == evaluation.Id).ExecuteDeleteAsync();
            await db.Evaluations.Where(e => e.Id == evaluation.Id).ExecuteDeleteAsync();
            await db.RubricCriteria.Where(c => c.Id == criterion.Id).ExecuteDeleteAsync();
            await db.Submissions.Where(s => s.Id == sub.Id).ExecuteDeleteAsync();
            await db.Projects.Where(p => p.Id == project.Id).ExecuteDeleteAsync();
            await db.AdvisorAssignments.Where(a => a.Id == assignment.Id).ExecuteDeleteAsync();
            await db.FypGroups.Where(g => g.Id == group.Id).ExecuteDeleteAsync();
            await db.AcademicSessions.Where(s => s.Id == session.Id).ExecuteDeleteAsync();
        }
    }

    private static async Task NotificationService_DeduplicatesUnreadNotificationsWithinWindow(ApplicationDbContext db, Guid userId)
    {
        var uniqueTitle = $"Deadline reminder {Guid.NewGuid():N}";
        var service = new NotificationService(db);
        await service.EnqueueUniqueAsync([userId], uniqueTitle, "Proposal due tomorrow", "deadline", CancellationToken.None);
        await db.SaveChangesAsync();
        await service.EnqueueUniqueAsync([userId], uniqueTitle, "Proposal due tomorrow", "deadline", CancellationToken.None);
        await db.SaveChangesAsync();

        TestAssert.Equal(1, await db.Notifications.CountAsync(n => n.UserId == userId && n.Title == uniqueTitle));
    }
}
