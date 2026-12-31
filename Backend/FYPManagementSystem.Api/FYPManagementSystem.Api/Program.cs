using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using FYPManagementSystem.Api.Authorization;
using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Services;

var builder = WebApplication.CreateBuilder(args);

var supabaseUrl = (builder.Configuration["Supabase:Url"] ?? builder.Configuration["SUPABASE_URL"] ?? string.Empty).Trim().TrimEnd('/');
if (string.IsNullOrWhiteSpace(supabaseUrl))
{
    throw new InvalidOperationException("Supabase:Url (or SUPABASE_URL) must be configured before the API can start.");
}
var supabaseAuthority = supabaseUrl.EndsWith("/auth/v1", StringComparison.OrdinalIgnoreCase)
    ? supabaseUrl
    : $"{supabaseUrl}/auth/v1";
var jwtAudience = (builder.Configuration["Supabase:JwtAudience"] ?? "authenticated").Trim();
var configuredAlgorithms = builder.Configuration["Supabase:JwtAlgorithms"];
if (string.IsNullOrWhiteSpace(configuredAlgorithms)) configuredAlgorithms = "RS256,ES256";
var jwtAlgorithms = configuredAlgorithms.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
    .Select(algorithm => algorithm.ToUpperInvariant() switch
    {
        "RS256" => SecurityAlgorithms.RsaSha256,
        "ES256" => SecurityAlgorithms.EcdsaSha256,
        _ => throw new InvalidOperationException($"Unsupported Supabase JWT algorithm '{algorithm}'. Configure RS256 and/or ES256.")
    })
    .Distinct()
    .ToArray();
if (jwtAlgorithms.Length == 0)
{
    throw new InvalidOperationException("Supabase:JwtAlgorithms must contain RS256 and/or ES256.");
}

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
        options.Authority = supabaseAuthority;

        options.Audience = jwtAudience;
        options.RequireHttpsMetadata = true;

        options.TokenValidationParameters =
            new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuer = supabaseAuthority,

                ValidateAudience = true,
                ValidAudience = jwtAudience,

                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,

                ValidAlgorithms = jwtAlgorithms,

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
