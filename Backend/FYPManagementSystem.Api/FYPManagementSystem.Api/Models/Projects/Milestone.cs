using System.ComponentModel.DataAnnotations;

namespace FYPManagementSystem.Api.Models.Projects;

public class Milestone
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public Guid ProjectId { get; set; }

    [Required]
    [MaxLength(150)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string? Description { get; set; }

    public DateOnly DueDate { get; set; }

    [Required]
    [MaxLength(30)]
    public string Status { get; set; } = "Pending";

    public DateTimeOffset? CompletedAt { get; set; }

    public Project Project { get; set; } = null!;
}