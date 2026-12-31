using System.Net.Http.Headers;

namespace FYPManagementSystem.Api.Services;

public sealed class SubmissionFileStorage
{
    public const long MaxFileSizeBytes = 10L * 1024L * 1024L;
    private readonly string _rootDirectory;
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _environment;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<SubmissionFileStorage> _logger;

    public SubmissionFileStorage(
        IWebHostEnvironment environment,
        IConfiguration configuration,
        IHttpClientFactory httpClientFactory,
        ILogger<SubmissionFileStorage> logger)
    {
        _environment = environment;
        _configuration = configuration;
        _httpClientFactory = httpClientFactory;
        _logger = logger;
        _rootDirectory = Path.GetFullPath(Path.Combine(environment.ContentRootPath, "App_Data", "submissions"));
    }

    public static bool TryValidateFile(IFormFile? file, out string extension, out string contentType, out string? errorMessage)
    {
        extension = string.Empty;
        contentType = "application/octet-stream";
        errorMessage = null;

        if (file is null || file.Length <= 0)
        {
            errorMessage = "Please select a non-empty PDF or DOCX file.";
            return false;
        }

        if (file.Length > MaxFileSizeBytes)
        {
            errorMessage = "Uploaded files must not exceed 10 MB.";
            return false;
        }

        extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (extension is not (".pdf" or ".docx"))
        {
            errorMessage = "Only PDF (.pdf) and Word (.docx) files are accepted.";
            return false;
        }

        contentType = extension == ".pdf"
            ? "application/pdf"
            : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

        return true;
    }

    public async Task<string> SaveAsync(Guid projectId, IFormFile file, string extension, CancellationToken cancellationToken)
    {
        var relativeKey = $"{projectId:N}/{Guid.NewGuid():N}{extension}";
        var supabaseConfig = ResolveSupabaseStorageConfig();

        if (supabaseConfig is not null)
        {
            var (url, key, bucket) = supabaseConfig.Value;
            var client = _httpClientFactory.CreateClient();
            using var request = new HttpRequestMessage(HttpMethod.Post, $"{url}/storage/v1/object/{Uri.EscapeDataString(bucket)}/{relativeKey}");
            request.Headers.Add("apikey", key);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
            request.Headers.Add("x-upsert", "false");

            await using var stream = file.OpenReadStream();
            using var content = new StreamContent(stream);
            content.Headers.ContentType = new MediaTypeHeaderValue(
                extension == ".pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
            request.Content = content;

            using var response = await client.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                var body = await response.Content.ReadAsStringAsync(cancellationToken);
                _logger.LogWarning("Supabase Storage upload failed ({StatusCode}): {Body}", (int)response.StatusCode, body);
                throw new InvalidOperationException("Failed to upload file to private Supabase Storage.");
            }

            return $"supabase:{relativeKey}";
        }

        if (!_environment.IsDevelopment())
        {
            throw new InvalidOperationException("Private Supabase Storage must be configured in production (Supabase:StorageBucket and Supabase:ServiceRoleKey).");
        }

        var targetPath = ResolveSafePath(relativeKey)
            ?? throw new InvalidOperationException("Resolved upload path escaped the storage root.");
        var fileCreated = false;

        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(targetPath)!);
            await using (var localStream = new FileStream(targetPath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                fileCreated = true;
                await file.CopyToAsync(localStream, cancellationToken);
            }

            return relativeKey;
        }
        catch
        {
            if (fileCreated)
            {
                try
                {
                    File.Delete(targetPath);
                }
                catch (Exception cleanupException)
                {
                    _logger.LogWarning(cleanupException, "Compensating local upload cleanup failed for {Key}.", relativeKey);
                }
            }
            throw;
        }
    }

    public async Task<(Stream Stream, string? LocalPath)?> OpenReadAsync(string storageKey, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(storageKey)) return null;

        if (storageKey.StartsWith("supabase:", StringComparison.OrdinalIgnoreCase))
        {
            var supabaseConfig = ResolveSupabaseStorageConfig();
            if (supabaseConfig is null) return null;

            var objectKey = storageKey["supabase:".Length..];
            var (url, key, bucket) = supabaseConfig.Value;
            var client = _httpClientFactory.CreateClient();
            using var request = new HttpRequestMessage(HttpMethod.Get, $"{url}/storage/v1/object/authenticated/{Uri.EscapeDataString(bucket)}/{objectKey}");
            request.Headers.Add("apikey", key);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);

            var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                response.Dispose();
                return null;
            }

            var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            return (stream, null);
        }

        var candidate = ResolveSafePath(storageKey);
        if (candidate is not null && File.Exists(candidate))
        {
            return (Stream.Null, candidate);
        }
        return null;
    }

    public string? ResolveExistingFilePath(string storageKey)
    {
        var candidate = ResolveSafePath(storageKey);
        return candidate is not null && File.Exists(candidate) ? candidate : null;
    }

    public async Task DeleteIfExistsAsync(string storageKey)
    {
        if (string.IsNullOrWhiteSpace(storageKey)) return;

        if (storageKey.StartsWith("supabase:", StringComparison.OrdinalIgnoreCase))
        {
            var supabaseConfig = ResolveSupabaseStorageConfig();
            if (supabaseConfig is null) return;

            var objectKey = storageKey["supabase:".Length..];
            var (url, key, bucket) = supabaseConfig.Value;
            var client = _httpClientFactory.CreateClient();
            using var request = new HttpRequestMessage(HttpMethod.Delete, $"{url}/storage/v1/object/{Uri.EscapeDataString(bucket)}/{objectKey}");
            request.Headers.Add("apikey", key);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
            try
            {
                using var response = await client.SendAsync(request);
                if (!response.IsSuccessStatusCode)
                {
                    _logger.LogWarning(
                        "Compensating Supabase Storage delete returned {StatusCode} for {Key}.",
                        (int)response.StatusCode,
                        objectKey);
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Compensating Supabase Storage delete failed for {Key}.", objectKey);
            }
            return;
        }

        try
        {
            var candidate = ResolveSafePath(storageKey);
            if (candidate is not null && File.Exists(candidate))
            {
                File.Delete(candidate);
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Compensating local Storage delete failed for {Key}.", storageKey);
        }
    }

    private (string Url, string ServiceRoleKey, string Bucket)? ResolveSupabaseStorageConfig()
    {
        var url = (_configuration["Supabase:Url"] ?? _configuration["SUPABASE_URL"] ?? string.Empty).Trim().TrimEnd('/');
        var key = (_configuration["Supabase:ServiceRoleKey"] ?? _configuration["SUPABASE_SERVICE_ROLE_KEY"] ?? string.Empty).Trim();
        var bucket = (_configuration["Supabase:StorageBucket"] ?? _configuration["SUPABASE_STORAGE_BUCKET"] ?? string.Empty).Trim();

        if (string.IsNullOrWhiteSpace(url) || string.IsNullOrWhiteSpace(key) || string.IsNullOrWhiteSpace(bucket))
        {
            return null;
        }
        return (url, key, bucket);
    }

    private string? ResolveSafePath(string storageKey)
    {
        if (string.IsNullOrWhiteSpace(storageKey)) return null;
        var sanitized = storageKey.Replace('/', Path.DirectorySeparatorChar).Replace('\\', Path.DirectorySeparatorChar);
        var fullPath = Path.GetFullPath(Path.Combine(_rootDirectory, sanitized));
        if (!fullPath.StartsWith(_rootDirectory + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }
        return fullPath;
    }
}
