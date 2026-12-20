using System.ComponentModel.DataAnnotations;
using FYPManagementSystem.Api.Models.Groups;

namespace FYPManagementSystem.Api.Models.Projects;

public class Project
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public Guid GroupId { get; set; }

    [Required]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string? Description { get; set; }

    [MaxLength(2000)]
    public string? Objectives { get; set; }

    [MaxLength(2000)]
    public string? Methodology { get; set; }

    [Required]
    [MaxLength(30)]
    public string Status { get; set; } = "Proposed";

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public DateTimeOffset? UpdatedAt { get; set; }

    public FypGroup Group { get; set; } = null!;
}