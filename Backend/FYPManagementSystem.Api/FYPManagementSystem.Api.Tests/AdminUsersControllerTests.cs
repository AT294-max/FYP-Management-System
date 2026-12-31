using System.Reflection;
using System.Security.Claims;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Controllers;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Dtos;
using FYPManagementSystem.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace FYPManagementSystem.Api.Tests;

public static class AdminUsersControllerTests
{
    private sealed class StubSupabaseAuthAdminService : ISupabaseAuthAdminService
    {
        public List<(Guid UserId, bool Banned)> BanCalls { get; } = [];
        public List<Guid> DeleteStrictCalls { get; } = [];
        public List<string> PasswordResetEmails { get; } = [];

        public Task<SupabaseAuthAdminResult> CreateUserAsync(string email, string password, string fullName, string role, CancellationToken cancellationToken) =>
            Task.FromResult(SupabaseAuthAdminResult.Success(Guid.NewGuid()));

        public Task DeleteUserAsync(Guid userId, CancellationToken cancellationToken) =>
            Task.CompletedTask;

        public Task<SupabaseAuthAdminResult> DeleteUserStrictAsync(Guid userId, CancellationToken cancellationToken)
        {
            DeleteStrictCalls.Add(userId);
            return Task.FromResult(new SupabaseAuthAdminResult(true, userId, StatusCodes.Status200OK, null, null));
        }

        public Task<SupabaseAuthAdminResult> SetUserBannedAsync(Guid userId, bool banned, CancellationToken cancellationToken)
        {
            BanCalls.Add((userId, banned));
            return Task.FromResult(new SupabaseAuthAdminResult(true, userId, StatusCodes.Status200OK, null, null));
        }

        public Task<SupabaseAuthAdminResult> SendPasswordResetEmailAsync(string email, string? redirectTo, CancellationToken cancellationToken)
        {
            PasswordResetEmails.Add(email);
            return Task.FromResult(new SupabaseAuthAdminResult(true, null, StatusCodes.Status200OK, null, null));
        }
    }

    private static AdminUsersController CreateController(ApplicationDbContext db, ISupabaseAuthAdminService supabase, Guid adminUserId)
    {
        var config = new ConfigurationBuilder().Build();
        var controller = new AdminUsersController(db, supabase, config);
        var identity = new ClaimsIdentity(
        [
            new Claim(ClaimTypes.NameIdentifier, adminUserId.ToString()),
            new Claim("sub", adminUserId.ToString()),
            new Claim(ClaimTypes.Role, "admin")
        ], "TestAuth");
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) }
        };
        return controller;
    }

    public static void SecurityAttributesAndDtos_EnforceAdminPolicyRateLimitingAndNoPasswordExposure()
    {
        var controllerType = typeof(AdminUsersController);
        var authAttr = controllerType.GetCustomAttribute<AuthorizeAttribute>();
        TestAssert.True(authAttr is not null && authAttr.Policy == AdminAuthorization.PolicyName,
            "AdminUsersController must require AdminAuthorization.PolicyName.");

        var notificationsAuth = typeof(NotificationsController).GetCustomAttribute<AuthorizeAttribute>();
        TestAssert.True(notificationsAuth is not null && notificationsAuth.Policy == ActiveUserAuthorization.PolicyName,
            "NotificationsController must require ActiveUserAuthorization.PolicyName.");

        var guidelinesAuth = typeof(GuidelinesController).GetCustomAttribute<AuthorizeAttribute>();
        TestAssert.True(guidelinesAuth is not null && guidelinesAuth.Policy == ActiveUserAuthorization.PolicyName,
            "GuidelinesController must require ActiveUserAuthorization.PolicyName.");

        foreach (var methodName in new[] { nameof(AdminUsersController.UpdateUserStatus), nameof(AdminUsersController.DeleteUser), nameof(AdminUsersController.InitiatePasswordReset) })
        {
            var method = controllerType.GetMethod(methodName);
            TestAssert.True(method is not null, $"Method {methodName} must exist.");
            var rateLimit = method!.GetCustomAttribute<EnableRateLimitingAttribute>();
            TestAssert.True(rateLimit is not null && rateLimit.PolicyName == "sensitive-admin",
                $"{methodName} must have [EnableRateLimiting(\"sensitive-admin\")].");
        }

        // Ensure DTOs never expose passwords, hashes, or reset tokens.
        var forbiddenNames = new[] { "password", "hash", "token", "secret", "link" };
        foreach (var dtoType in new[] { typeof(AdminUserListItemDto), typeof(AdminUserDetailDto), typeof(PasswordResetInitiatedDto), typeof(UserProfileDto) })
        {
            foreach (var prop in dtoType.GetProperties())
            {
                var lower = prop.Name.ToLowerInvariant();
                TestAssert.True(!forbiddenNames.Any(lower.Contains),
                    $"DTO {dtoType.Name} must not expose sensitive property '{prop.Name}'.");
            }
        }
    }

    public static async Task InvalidInputs_ReturnBadRequest_WithoutTouchingDatabase()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql("Host=localhost;Database=unused;Username=unused;Password=unused")
            .Options;
        await using var db = new ApplicationDbContext(options);
        var adminId = Guid.NewGuid();
        var controller = CreateController(db, new StubSupabaseAuthAdminService(), adminId);

        var badPage = await controller.GetUsers(page: 0);
        TestAssert.IsType<BadRequestObjectResult>(badPage.Result);

        var badSize = await controller.GetUsers(page: 1, pageSize: 101);
        TestAssert.IsType<BadRequestObjectResult>(badSize.Result);

        var badRole = await controller.GetUsers(page: 1, pageSize: 20, role: "superadmin");
        TestAssert.IsType<BadRequestObjectResult>(badRole.Result);

        var longSearch = await controller.GetUsers(page: 1, pageSize: 20, search: new string('a', 101));
        TestAssert.IsType<BadRequestObjectResult>(longSearch.Result);

        var selfDeactivate = await controller.UpdateUserStatus(adminId, new UpdateUserStatusRequest(false), CancellationToken.None);
        TestAssert.IsType<BadRequestObjectResult>(selfDeactivate.Result);

        var selfDelete = await controller.DeleteUser(adminId, CancellationToken.None);
        TestAssert.IsType<BadRequestObjectResult>(selfDelete);
    }

    public static async Task RunPostgreSqlRolledBackTestsAsync()
    {
        var config = new ConfigurationBuilder()
            .AddUserSecrets(typeof(ApplicationDbContext).Assembly, optional: true)
            .AddEnvironmentVariables()
            .Build();
        var connStr = config.GetConnectionString("DefaultConnection");
        if (string.IsNullOrWhiteSpace(connStr))
        {
            Console.WriteLine("[SKIP] AdminUsersController PostgreSQL integration tests skipped (ConnectionStrings:DefaultConnection not configured).");
            return;
        }

        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql(connStr)
            .Options;

        await using var db = new ApplicationDbContext(options);
        await using var tx = await db.Database.BeginTransactionAsync();
        try
        {
            var adminUser = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.IsActive && u.Role == "admin");
            var student = await db.Students.Include(s => s.User).AsNoTracking().FirstOrDefaultAsync(s => s.User.Role == "student");
            var advisor = await db.Advisors.Include(a => a.User).AsNoTracking().FirstOrDefaultAsync(a => a.User.Role == "advisor");

            if (adminUser is null || student is null || advisor is null)
            {
                Console.WriteLine("[SKIP] AdminUsersController PostgreSQL integration tests require at least 1 admin, 1 student, and 1 advisor.");
                return;
            }

            var stubSupabase = new StubSupabaseAuthAdminService();
            var controller = CreateController(db, stubSupabase, adminUser.Id);

            // 1. Listing & filtering by role and search
            var listRes = await controller.GetUsers(page: 1, pageSize: 20, role: "student", search: student.RegistrationNumber, cancellationToken: CancellationToken.None);
            var okList = TestAssert.IsType<OkObjectResult>(listRes.Result);
            var paged = TestAssert.IsType<PagedResponse<AdminUserListItemDto>>(okList.Value);
            TestAssert.True(paged.Items.Any(u => u.UserId == student.UserId && u.RegistrationNumber == student.RegistrationNumber),
                "Student search by registration number must return the student.");

            // 2. Account details & associated records check
            var detailRes = await controller.GetUserDetails(student.UserId, CancellationToken.None);
            var okDetail = TestAssert.IsType<OkObjectResult>(detailRes.Result);
            var detail = TestAssert.IsType<AdminUserDetailDto>(okDetail.Value);
            TestAssert.Equal(student.User.Email, detail.Email);
            TestAssert.Equal("student", detail.Role);

            // 3. Password reset initiation on inactive & active user (using existing student inside rolled-back tx)
            var trackedStudentUser = await db.Users.FirstAsync(u => u.Id == student.UserId);
            trackedStudentUser.IsActive = false;
            await db.SaveChangesAsync();

            var inactiveReset = await controller.InitiatePasswordReset(trackedStudentUser.Id, CancellationToken.None);
            TestAssert.IsType<ConflictObjectResult>(inactiveReset.Result);

            // Reactivate in transaction and verify password reset succeeds without exposing secrets
            trackedStudentUser.IsActive = true;
            await db.SaveChangesAsync();
            var activeReset = await controller.InitiatePasswordReset(trackedStudentUser.Id, CancellationToken.None);
            var okReset = TestAssert.IsType<OkObjectResult>(activeReset.Result);
            var resetDto = TestAssert.IsType<PasswordResetInitiatedDto>(okReset.Value);
            TestAssert.Equal(trackedStudentUser.Email, resetDto.Email);
            TestAssert.True(stubSupabase.PasswordResetEmails.Contains(trackedStudentUser.Email), "Supabase recovery email must be triggered.");

            // 4. Authorization handlers: deactivated user, student, and advisor must fail AdminRequirement / ActiveUserRequirement
            trackedStudentUser.IsActive = false;
            await db.SaveChangesAsync();

            var activeHandler = new ActiveUserAuthorizationHandler(db);
            var activeReq = new ActiveUserRequirement();
            var deactivatedPrincipal = new ClaimsPrincipal(new ClaimsIdentity([new Claim("sub", trackedStudentUser.Id.ToString())], "TestAuth"));
            var activeCtx = new AuthorizationHandlerContext([activeReq], deactivatedPrincipal, null);
            await ((IAuthorizationHandler)activeHandler).HandleAsync(activeCtx);
            TestAssert.True(!activeCtx.HasSucceeded, "Deactivated user must fail ActiveUserRequirement.");

            var adminHandler = new AdminAuthorizationHandler(db);
            var adminReq = new AdminRequirement();
            var studentPrincipal = new ClaimsPrincipal(new ClaimsIdentity([new Claim("sub", student.UserId.ToString())], "TestAuth"));
            var studentAdminCtx = new AuthorizationHandlerContext([adminReq], studentPrincipal, null);
            await ((IAuthorizationHandler)adminHandler).HandleAsync(studentAdminCtx);
            TestAssert.True(!studentAdminCtx.HasSucceeded, "Student must fail AdminRequirement.");

            var advisorPrincipal = new ClaimsPrincipal(new ClaimsIdentity([new Claim("sub", advisor.UserId.ToString())], "TestAuth"));
            var advisorAdminCtx = new AuthorizationHandlerContext([adminReq], advisorPrincipal, null);
            await ((IAuthorizationHandler)adminHandler).HandleAsync(advisorAdminCtx);
            TestAssert.True(!advisorAdminCtx.HasSucceeded, "Advisor must fail AdminRequirement.");
        }
        finally
        {
            await tx.RollbackAsync();
        }
    }

    public static async Task DisposableSupabaseLifecycle_CreateDeactivateReactivateAndDelete()
    {
        var config = new ConfigurationBuilder()
            .AddUserSecrets(typeof(ApplicationDbContext).Assembly, optional: true)
            .AddEnvironmentVariables()
            .Build();
        var connStr = config.GetConnectionString("DefaultConnection");
        var serviceRoleKey = config["Supabase:ServiceRoleKey"] ?? config["SUPABASE_SERVICE_ROLE_KEY"];
        if (string.IsNullOrWhiteSpace(connStr) || string.IsNullOrWhiteSpace(serviceRoleKey))
        {
            Console.WriteLine("[SKIP] Disposable Supabase lifecycle test skipped (DefaultConnection or ServiceRoleKey not configured).");
            return;
        }

        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql(connStr)
            .Options;

        await using var db = new ApplicationDbContext(options);
        var adminUser = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.IsActive && u.Role == "admin");
        if (adminUser is null)
        {
            Console.WriteLine("[SKIP] Disposable Supabase lifecycle test skipped (no active admin user found).");
            return;
        }

        using var httpClient = new HttpClient();
        var supabaseAdmin = new SupabaseAuthAdminService(httpClient, config, NullLogger<SupabaseAuthAdminService>.Instance);

        var tag = Guid.NewGuid().ToString("N")[..8];
        var email = $"disposable-{tag}@example.com";
        var regNo = $"TEST-{tag.ToUpperInvariant()}";

        var directoryController = new DirectoryController(db, supabaseAdmin);
        var adminIdentity = new ClaimsIdentity(
        [
            new Claim(ClaimTypes.NameIdentifier, adminUser.Id.ToString()),
            new Claim("sub", adminUser.Id.ToString()),
            new Claim(ClaimTypes.Role, "admin")
        ], "TestAuth");
        directoryController.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(adminIdentity) }
        };

        Guid? createdUserId = null;
        try
        {
            // 1. Create disposable student in Supabase Auth + PostgreSQL
            var createRes = await directoryController.CreateStudent(
                new CreateStudentRequest("Disposable Verify Student", email, "TempPass123!", regNo, "Computer Science"),
                CancellationToken.None);
            var createdDto = TestAssert.IsCreated<StudentListItemDto>(createRes.Result);

            var createdUser = await db.Users.AsNoTracking().FirstAsync(u => u.Email == email);
            createdUserId = createdUser.Id;

            var usersController = new AdminUsersController(db, supabaseAdmin, config)
            {
                ControllerContext = directoryController.ControllerContext
            };

            // 2. Deactivate and verify ActiveUserAuthorizationHandler blocks access
            var deactivateRes = await usersController.UpdateUserStatus(createdUser.Id, new UpdateUserStatusRequest(false), CancellationToken.None);
            var deactivatedObj = TestAssert.IsType<OkObjectResult>(deactivateRes.Result);
            var deactivatedDto = TestAssert.IsType<AdminUserListItemDto>(deactivatedObj.Value);
            TestAssert.True(!deactivatedDto.IsActive, "Disposable user should be inactive.");

            var activeHandler = new ActiveUserAuthorizationHandler(db);
            var activeCtx = new AuthorizationHandlerContext(
                [new ActiveUserRequirement()],
                new ClaimsPrincipal(new ClaimsIdentity([new Claim("sub", createdUser.Id.ToString())], "TestAuth")),
                null);
            await ((IAuthorizationHandler)activeHandler).HandleAsync(activeCtx);
            TestAssert.True(!activeCtx.HasSucceeded, "Deactivated user must fail ActiveUserRequirement.");

            // 3. Reactivate
            var reactivateRes = await usersController.UpdateUserStatus(createdUser.Id, new UpdateUserStatusRequest(true), CancellationToken.None);
            var reactivatedObj = TestAssert.IsType<OkObjectResult>(reactivateRes.Result);
            var reactivatedDto = TestAssert.IsType<AdminUserListItemDto>(reactivatedObj.Value);
            TestAssert.True(reactivatedDto.IsActive, "Disposable user should be active again.");

            // 4. Permanently delete (must return 204 NoContent, NOT 501)
            var deleteRes = await usersController.DeleteUser(createdUser.Id, CancellationToken.None);
            TestAssert.IsType<NoContentResult>(deleteRes);

            var stillExists = await db.Users.AsNoTracking().AnyAsync(u => u.Id == createdUser.Id);
            TestAssert.True(!stillExists, "Deleted user must no longer exist in PostgreSQL.");
            createdUserId = null;
        }
        finally
        {
            if (createdUserId.HasValue)
            {
                var s = await db.Students.FirstOrDefaultAsync(x => x.UserId == createdUserId.Value);
                if (s is not null) db.Students.Remove(s);
                var u = await db.Users.FirstOrDefaultAsync(x => x.Id == createdUserId.Value);
                if (u is not null) db.Users.Remove(u);
                await db.SaveChangesAsync();
                await supabaseAdmin.DeleteUserAsync(createdUserId.Value, CancellationToken.None);
            }

            // Clean up audit logs created by this disposable test
            var testLogs = await db.AuditLogs
                .Where(a => a.Details != null && (a.Details.Contains(email) || a.Details.Contains(regNo) || a.Details.Contains("Disposable Verify Student")))
                .ToListAsync();
            if (testLogs.Count > 0)
            {
                db.AuditLogs.RemoveRange(testLogs);
                await db.SaveChangesAsync();
            }
        }
    }
}
