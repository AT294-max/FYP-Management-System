using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace FYPManagementSystem.Api.Services;

public interface ISupabaseAuthAdminService
{
    Task<SupabaseAuthAdminResult> CreateUserAsync(
        string email,
        string password,
        string fullName,
        string role,
        CancellationToken cancellationToken);

    Task DeleteUserAsync(Guid userId, CancellationToken cancellationToken);

    Task<SupabaseAuthAdminResult> DeleteUserStrictAsync(Guid userId, CancellationToken cancellationToken);

    Task<SupabaseAuthAdminResult> SetUserBannedAsync(Guid userId, bool banned, CancellationToken cancellationToken);

    Task<SupabaseAuthAdminResult> SendPasswordResetEmailAsync(
        string email,
        string? redirectTo,
        CancellationToken cancellationToken);
}

public sealed record SupabaseAuthAdminResult(
    bool Succeeded,
    Guid? UserId,
    int StatusCode,
    string? ErrorTitle,
    string? ErrorDetail)
{
    public static SupabaseAuthAdminResult Success(Guid userId) =>
        new(true, userId, StatusCodes.Status201Created, null, null);

    public static SupabaseAuthAdminResult Failure(int statusCode, string title, string detail) =>
        new(false, null, statusCode, title, detail);
}

public sealed class SupabaseAuthAdminService : ISupabaseAuthAdminService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly ILogger<SupabaseAuthAdminService> _logger;

    public SupabaseAuthAdminService(
        HttpClient httpClient,
        IConfiguration configuration,
        ILogger<SupabaseAuthAdminService> logger)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _logger = logger;
    }

    public async Task<SupabaseAuthAdminResult> CreateUserAsync(
        string email,
        string password,
        string fullName,
        string role,
        CancellationToken cancellationToken)
    {
        var config = ResolveConfiguration();
        if (config is null)
        {
            return SupabaseAuthAdminResult.Failure(
                StatusCodes.Status503ServiceUnavailable,
                "Supabase admin configuration missing",
                "Supabase:ServiceRoleKey is not configured on the backend. Set it using dotnet user-secrets or environment variables.");
        }

        var (supabaseUrl, serviceRoleKey) = config.Value;
        using var request = new HttpRequestMessage(HttpMethod.Post, $"{supabaseUrl}/auth/v1/admin/users");
        request.Headers.Add("apikey", serviceRoleKey);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", serviceRoleKey);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));

        var payload = new
        {
            email,
            password,
            email_confirm = true,
            user_metadata = new
            {
                full_name = fullName,
                role
            },
            app_metadata = new
            {
                role
            }
        };

        request.Content = new StringContent(
            JsonSerializer.Serialize(payload, JsonOptions),
            Encoding.UTF8,
            "application/json");

        HttpResponseMessage response;
        try
        {
            response = await _httpClient.SendAsync(request, cancellationToken);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            _logger.LogWarning(ex, "Failed to reach Supabase Auth Admin API while creating user.");
            return SupabaseAuthAdminResult.Failure(
                StatusCodes.Status502BadGateway,
                "Supabase Auth unreachable",
                "Could not reach Supabase Auth Admin API. Check network connectivity and backend configuration.");
        }

        var responseBody = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var (errorTitle, errorDetail) = ParseSupabaseError(response.StatusCode, responseBody);
            var mappedStatus = response.StatusCode switch
            {
                HttpStatusCode.UnprocessableEntity or HttpStatusCode.Conflict => StatusCodes.Status409Conflict,
                HttpStatusCode.BadRequest => StatusCodes.Status400BadRequest,
                HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => StatusCodes.Status503ServiceUnavailable,
                _ => StatusCodes.Status502BadGateway
            };
            return SupabaseAuthAdminResult.Failure(mappedStatus, errorTitle, errorDetail);
        }

        try
        {
            using var document = JsonDocument.Parse(responseBody);
            if (document.RootElement.TryGetProperty("id", out var idElement) &&
                Guid.TryParse(idElement.GetString(), out var userId))
            {
                return SupabaseAuthAdminResult.Success(userId);
            }
        }
        catch (JsonException ex)
        {
            _logger.LogWarning(ex, "Unexpected JSON returned by Supabase Auth Admin API.");
        }

        return SupabaseAuthAdminResult.Failure(
            StatusCodes.Status502BadGateway,
            "Invalid Supabase Auth response",
            "Supabase Auth created a response without a valid user id.");
    }

    public async Task DeleteUserAsync(Guid userId, CancellationToken cancellationToken)
    {
        var config = ResolveConfiguration();
        if (config is null) return;

        var (supabaseUrl, serviceRoleKey) = config.Value;
        using var request = new HttpRequestMessage(HttpMethod.Delete, $"{supabaseUrl}/auth/v1/admin/users/{userId}");
        request.Headers.Add("apikey", serviceRoleKey);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", serviceRoleKey);

        try
        {
            using var response = await _httpClient.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning(
                    "Compensating Supabase Auth user cleanup failed for {UserId} with status {StatusCode}.",
                    userId,
                    (int)response.StatusCode);
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            _logger.LogWarning(ex, "Compensating Supabase Auth user cleanup failed for {UserId}.", userId);
        }
    }

    public async Task<SupabaseAuthAdminResult> DeleteUserStrictAsync(Guid userId, CancellationToken cancellationToken)
    {
        var config = ResolveConfiguration();
        if (config is null)
        {
            return SupabaseAuthAdminResult.Failure(
                StatusCodes.Status503ServiceUnavailable,
                "Supabase admin configuration missing",
                "Supabase:ServiceRoleKey is not configured on the backend.");
        }

        var (supabaseUrl, serviceRoleKey) = config.Value;
        using var request = new HttpRequestMessage(HttpMethod.Delete, $"{supabaseUrl}/auth/v1/admin/users/{userId}");
        request.Headers.Add("apikey", serviceRoleKey);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", serviceRoleKey);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        request.Content = new StringContent("{}", Encoding.UTF8, "application/json");

        try
        {
            using var response = await _httpClient.SendAsync(request, cancellationToken);
            var responseBody = await response.Content.ReadAsStringAsync(cancellationToken);
            if (!response.IsSuccessStatusCode && response.StatusCode != HttpStatusCode.NotFound)
            {
                _logger.LogWarning(
                    "Supabase Auth user deletion failed for {UserId} with status {StatusCode}.",
                    userId,
                    (int)response.StatusCode);
                var (errorTitle, errorDetail) = ParseSupabaseError(response.StatusCode, responseBody);
                var mappedStatus = response.StatusCode switch
                {
                    HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => StatusCodes.Status503ServiceUnavailable,
                    HttpStatusCode.BadRequest or HttpStatusCode.UnprocessableEntity => StatusCodes.Status400BadRequest,
                    _ => StatusCodes.Status502BadGateway
                };
                return SupabaseAuthAdminResult.Failure(mappedStatus, errorTitle, errorDetail);
            }

            return new SupabaseAuthAdminResult(true, userId, StatusCodes.Status200OK, null, null);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            _logger.LogWarning(ex, "Failed to delete Supabase Auth user {UserId}.", userId);
            return SupabaseAuthAdminResult.Failure(
                StatusCodes.Status502BadGateway,
                "Supabase Auth unreachable",
                "Could not reach Supabase Auth Admin API.");
        }
    }

    public async Task<SupabaseAuthAdminResult> SetUserBannedAsync(
        Guid userId,
        bool banned,
        CancellationToken cancellationToken)
    {
        var config = ResolveConfiguration();
        if (config is null)
        {
            return SupabaseAuthAdminResult.Failure(
                StatusCodes.Status503ServiceUnavailable,
                "Supabase admin configuration missing",
                "Supabase:ServiceRoleKey is not configured on the backend.");
        }

        var (supabaseUrl, serviceRoleKey) = config.Value;
        using var request = new HttpRequestMessage(HttpMethod.Put, $"{supabaseUrl}/auth/v1/admin/users/{userId}");
        request.Headers.Add("apikey", serviceRoleKey);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", serviceRoleKey);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));

        var payload = new
        {
            ban_duration = banned ? "876000h" : "none"
        };
        request.Content = new StringContent(
            JsonSerializer.Serialize(payload, JsonOptions),
            Encoding.UTF8,
            "application/json");

        try
        {
            using var response = await _httpClient.SendAsync(request, cancellationToken);
            var responseBody = await response.Content.ReadAsStringAsync(cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                var (errorTitle, errorDetail) = ParseSupabaseError(response.StatusCode, responseBody);
                return SupabaseAuthAdminResult.Failure(StatusCodes.Status502BadGateway, errorTitle, errorDetail);
            }

            return new SupabaseAuthAdminResult(true, userId, StatusCodes.Status200OK, null, null);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            _logger.LogWarning(ex, "Failed to update Supabase Auth ban state for {UserId}.", userId);
            return SupabaseAuthAdminResult.Failure(
                StatusCodes.Status502BadGateway,
                "Supabase Auth unreachable",
                "Could not reach Supabase Auth Admin API.");
        }
    }

    public async Task<SupabaseAuthAdminResult> SendPasswordResetEmailAsync(
        string email,
        string? redirectTo,
        CancellationToken cancellationToken)
    {
        var config = ResolveConfiguration();
        if (config is null)
        {
            return SupabaseAuthAdminResult.Failure(
                StatusCodes.Status503ServiceUnavailable,
                "Supabase admin configuration missing",
                "Supabase:ServiceRoleKey is not configured on the backend.");
        }

        var (supabaseUrl, serviceRoleKey) = config.Value;
        var endpoint = $"{supabaseUrl}/auth/v1/recover";
        if (!string.IsNullOrWhiteSpace(redirectTo))
        {
            endpoint = $"{endpoint}?redirect_to={Uri.EscapeDataString(redirectTo)}";
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, endpoint);
        request.Headers.Add("apikey", serviceRoleKey);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", serviceRoleKey);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));

        request.Content = new StringContent(
            JsonSerializer.Serialize(new { email }, JsonOptions),
            Encoding.UTF8,
            "application/json");

        try
        {
            using var response = await _httpClient.SendAsync(request, cancellationToken);
            var responseBody = await response.Content.ReadAsStringAsync(cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                var (errorTitle, errorDetail) = ParseSupabaseError(response.StatusCode, responseBody);
                var mappedStatus = response.StatusCode switch
                {
                    HttpStatusCode.TooManyRequests => StatusCodes.Status429TooManyRequests,
                    HttpStatusCode.BadRequest or HttpStatusCode.UnprocessableEntity => StatusCodes.Status400BadRequest,
                    HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => StatusCodes.Status503ServiceUnavailable,
                    _ => StatusCodes.Status502BadGateway
                };
                return SupabaseAuthAdminResult.Failure(mappedStatus, errorTitle, errorDetail);
            }

            return new SupabaseAuthAdminResult(true, null, StatusCodes.Status200OK, null, null);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            _logger.LogWarning(ex, "Failed to reach Supabase Auth while initiating password reset.");
            return SupabaseAuthAdminResult.Failure(
                StatusCodes.Status502BadGateway,
                "Supabase Auth unreachable",
                "Could not reach Supabase Auth. Check network connectivity and backend configuration.");
        }
    }

    private (string SupabaseUrl, string ServiceRoleKey)? ResolveConfiguration()
    {
        var supabaseUrl = (_configuration["Supabase:Url"]
            ?? _configuration["SUPABASE_URL"]
            ?? "https://fvfvlksfznldbwngmyqn.supabase.co").Trim().TrimEnd('/');

        var serviceRoleKey = (_configuration["Supabase:ServiceRoleKey"]
            ?? _configuration["SUPABASE_SERVICE_ROLE_KEY"]
            ?? string.Empty).Trim();

        if (string.IsNullOrWhiteSpace(supabaseUrl) || string.IsNullOrWhiteSpace(serviceRoleKey))
        {
            return null;
        }

        return (supabaseUrl, serviceRoleKey);
    }

    private static (string Title, string Detail) ParseSupabaseError(HttpStatusCode statusCode, string body)
    {
        string? rawMessage = null;
        try
        {
            if (!string.IsNullOrWhiteSpace(body))
            {
                using var doc = JsonDocument.Parse(body);
                if (doc.RootElement.TryGetProperty("msg", out var msg)) rawMessage = msg.GetString();
                else if (doc.RootElement.TryGetProperty("message", out var message)) rawMessage = message.GetString();
                else if (doc.RootElement.TryGetProperty("error_description", out var desc)) rawMessage = desc.GetString();
            }
        }
        catch (JsonException)
        {
        }

        if (statusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
        {
            return (
                "Supabase service-role authorization failed",
                "The configured Supabase service-role key was rejected by Supabase Auth.");
        }

        if (statusCode is HttpStatusCode.UnprocessableEntity or HttpStatusCode.Conflict)
        {
            return (
                "Unable to create Supabase Auth user",
                string.IsNullOrWhiteSpace(rawMessage)
                    ? "An account with this email already exists or the input was rejected by Supabase Auth."
                    : rawMessage);
        }

        return (
            "Supabase Auth error",
            string.IsNullOrWhiteSpace(rawMessage)
                ? $"Supabase Auth returned status {(int)statusCode}."
                : rawMessage);
    }
}
