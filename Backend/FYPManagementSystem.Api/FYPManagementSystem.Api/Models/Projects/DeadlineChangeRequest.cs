using System.ComponentModel.DataAnnotations;
using FYPManagementSystem.Api.Models.Identity;

namespace FYPManagementSystem.Api.Models.Projects;

public class DeadlineChangeRequest
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public Guid MilestoneId { get; set; }

    [Required]
    public Guid ProjectId { get; set; }

    [Required]
    public Guid RequestedByAdvisorId { get; set; }

    public DateOnly CurrentDueDate { get; set; }

    public DateOnly RequestedDueDate { get; set; }

    [Required]
    [MaxLength(1000)]
    public string Reason { get; set; } = string.Empty;

    [Required]
    [MaxLength(20)]
    public string Status { get; set; } = "Pending";

    public Guid? ReviewedByUserId { get; set; }

    [MaxLength(1000)]
    public string? ReviewNotes { get; set; }

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public DateTimeOffset? ReviewedAt { get; set; }

    public Milestone Milestone { get; set; } = null!;

    public Project Project { get; set; } = null!;

    public Advisor RequestedByAdvisor { get; set; } = null!;

    public User? ReviewedBy { get; set; }
}
