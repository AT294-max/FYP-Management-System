using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Services;

var builder = WebApplication.CreateBuilder(args);

var renderPort = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrWhiteSpace(renderPort) && string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ASPNETCORE_URLS")))
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{renderPort}");
}

// Controllers
builder.Services.AddControllers();
builder.Services.AddHttpClient<ISupabaseAuthAdminService, SupabaseAuthAdminService>();
builder.Services.AddSingleton<GeminiAssistantService>();
builder.Services.AddSingleton<SubmissionFileStorage>();
builder.Services.AddScoped<NotificationService>();

var allowedOrigins = (builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? ["http://localhost:3000"])
    .Where(origin => !string.IsNullOrWhiteSpace(origin))
    .Select(origin => origin!.Trim().TrimEnd('/'))
    .Distinct(StringComparer.OrdinalIgnoreCase)
    .ToArray();

builder.Services.AddCors(options =>
{
    options.AddPolicy("ProjectAdvisorsHubFrontend", policy =>
    {
        policy
            .WithOrigins(allowedOrigins)
            .WithMethods("GET", "POST", "PUT", "PATCH", "DELETE")
            .WithHeaders("Authorization", "Content-Type");
    });
});

// Database connection
builder.Services.AddDbContext<ApplicationDbContext>(options =>
    options.UseNpgsql(
        builder.Configuration.GetConnectionString("DefaultConnection")
    ));

// JWT Authentication
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.Authority =
            "https://fvfvlksfznldbwngmyqn.supabase.co/auth/v1";

        options.Audience = "authenticated";
        options.RequireHttpsMetadata = true;

        options.TokenValidationParameters =
            new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuer =
                    "https://fvfvlksfznldbwngmyqn.supabase.co/auth/v1",

                ValidateAudience = true,
                ValidAudience = "authenticated",

                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,

                ValidAlgorithms = new[]
                {
                    SecurityAlgorithms.EcdsaSha256
                },

                ClockSkew = TimeSpan.FromSeconds(60)
            };

        options.Events = new JwtBearerEvents
        {
            OnAuthenticationFailed = context =>
            {
                if (builder.Environment.IsDevelopment())
                {
                    var logger = context.HttpContext.RequestServices
                        .GetRequiredService<ILoggerFactory>()
                        .CreateLogger("JwtBearerDiagnostics");
                    var exceptionType = context.Exception.GetType().Name;
                    var diagnostic = context.Exception switch
                    {
                        SecurityTokenExpiredException => "The token is expired.",
                        SecurityTokenInvalidIssuerException => "Issuer validation failed.",
                        SecurityTokenInvalidAudienceException => "Audience validation failed.",
                        SecurityTokenSignatureKeyNotFoundException => "No matching signing key was available.",
                        SecurityTokenInvalidSignatureException => "Signature validation failed.",
                        SecurityTokenInvalidSigningKeyException => "Signing key validation failed.",
                        SecurityTokenMalformedException => "The token format is invalid.",
                        _ => "Token validation failed; inspect the exception type."
                    };

                    logger.LogWarning(
                        "Supabase JWT authentication failed. ExceptionType={ExceptionType}; Diagnostic={Diagnostic}",
                        exceptionType,
                        diagnostic);
                }

                return Task.CompletedTask;
            },
            OnChallenge = context =>
            {
                if (builder.Environment.IsDevelopment())
                {
                    var logger = context.HttpContext.RequestServices
                        .GetRequiredService<ILoggerFactory>()
                        .CreateLogger("JwtBearerDiagnostics");

                    logger.LogWarning(
                        "JWT bearer challenge occurred. Scheme={Scheme}; StatusCode={StatusCode}; Diagnostic={Diagnostic}",
                        context.Scheme.Name,
                        context.Response.StatusCode,
                        "The request was not authenticated.");
                }

                return Task.CompletedTask;
            }
        };
    });

// Authorization
builder.Services.AddScoped<IAuthorizationHandler, AdminAuthorizationHandler>();
builder.Services.AddScoped<IAuthorizationHandler, StudentAuthorizationHandler>();
builder.Services.AddScoped<IAuthorizationHandler, AdvisorAuthorizationHandler>();
builder.Services.AddAuthorization(options =>
{
    options.AddPolicy(AdminAuthorization.PolicyName, policy =>
    {
        policy.RequireAuthenticatedUser();
        policy.AddRequirements(new AdminRequirement());
    });
    options.AddPolicy(StudentAuthorization.PolicyName, policy =>
    {
        policy.RequireAuthenticatedUser();
        policy.AddRequirements(new StudentRequirement());
    });
    options.AddPolicy(AdvisorAuthorization.PolicyName, policy =>
    {
        policy.RequireAuthenticatedUser();
        policy.AddRequirements(new AdvisorRequirement());
    });
});

// OpenAPI
builder.Services.AddOpenApi();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseForwardedHeaders(new ForwardedHeadersOptions
{
    ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto
});

if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("PORT")))
{
    app.UseHttpsRedirection();
}

app.UseCors("ProjectAdvisorsHubFrontend");

// Authentication must come before authorization
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

// Database health check
app.MapGet("/api/health/database", async (ApplicationDbContext db) =>
{
    try
    {
        var canConnect = await db.Database.CanConnectAsync();

        if (canConnect)
        {
            return Results.Ok(new
            {
                status = "Connected",
                database = "Supabase PostgreSQL"
            });
        }

        return Results.Problem(
            "Could not connect to the database.",
            statusCode: 503
        );
    }
    catch
    {
        return Results.Problem(
            "Database connection failed. Check your connection settings.",
            statusCode: 503
        );
    }
});

app.Run();
