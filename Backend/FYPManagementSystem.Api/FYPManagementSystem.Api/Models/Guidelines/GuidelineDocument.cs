using System.ComponentModel.DataAnnotations;
using FYPManagementSystem.Api.Models.Identity;

namespace FYPManagementSystem.Api.Models.Guidelines;

public class GuidelineDocument
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [Required]
    [MaxLength(100)]
    public string Category { get; set; } = "General";

    [MaxLength(50000)]
    public string? ContentText { get; set; }

    [Required]
    [MaxLength(500)]
    public string StorageKey { get; set; } = string.Empty;

    public int Version { get; set; } = 1;

    [Required]
    public Guid UploadedByUserId { get; set; }

    public bool IsActive { get; set; } = true;

    public DateTimeOffset UploadedAt { get; set; } = DateTimeOffset.UtcNow;

    public User UploadedBy { get; set; } = null!;
}
