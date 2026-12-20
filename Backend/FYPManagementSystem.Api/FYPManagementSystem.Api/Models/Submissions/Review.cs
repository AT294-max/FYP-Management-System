using System.ComponentModel.DataAnnotations;
using FYPManagementSystem.Api.Models.Identity;

namespace FYPManagementSystem.Api.Models.Submissions;

public class Review
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public Guid SubmissionId { get; set; }

    [Required]
    public Guid AdvisorId { get; set; }

    [Required]
    [MaxLength(30)]
    public string Decision { get; set; } = string.Empty;

    [MaxLength(3000)]
    public string? Comments { get; set; }

    public DateTimeOffset ReviewedAt { get; set; } = DateTimeOffset.UtcNow;

    
    public Submission Submission { get; set; } = null!;

    public Advisor Advisor { get; set; } = null!;
}
