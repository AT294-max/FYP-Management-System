using System.ComponentModel.DataAnnotations;
using FYPManagementSystem.Api.Models.Identity;
using FYPManagementSystem.Api.Models.Projects;

namespace FYPManagementSystem.Api.Models.Submissions;

public class Submission
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public Guid ProjectId { get; set; }

    public Guid? MilestoneId { get; set; }

    [Required]
    public Guid SubmittedByUserId { get; set; }

    [Required]
    [MaxLength(50)]
    public string Type { get; set; } = string.Empty;

    public int Version { get; set; } = 1;

    [Required]
    [MaxLength(500)]
    public string StorageKey { get; set; } = string.Empty;

    [MaxLength(100)]
    public string? FileName { get; set; }

    [MaxLength(100)]
    public string? ContentType { get; set; }

    public long? FileSizeBytes { get; set; }

    [Required]
    [MaxLength(30)]
    public string Status { get; set; } = "Submitted";

    public DateTimeOffset SubmittedAt { get; set; } = DateTimeOffset.UtcNow;

    public Project Project { get; set; } = null!;

    public Milestone? Milestone { get; set; }

    public User SubmittedBy { get; set; } = null!;
}