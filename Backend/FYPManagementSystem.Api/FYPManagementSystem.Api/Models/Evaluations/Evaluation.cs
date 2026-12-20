using System.ComponentModel.DataAnnotations;
using FYPManagementSystem.Api.Models.Identity;
using FYPManagementSystem.Api.Models.Projects;
using FYPManagementSystem.Api.Models.Submissions;

namespace FYPManagementSystem.Api.Models.Evaluations;

public class Evaluation
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public Guid ProjectId { get; set; }

    [Required]
    public Guid SubmissionId { get; set; }

    [Required]
    public Guid AdvisorId { get; set; }

    [Required]
    [MaxLength(30)]
    public string Status { get; set; } = "Draft";

    [MaxLength(3000)]
    public string? Feedback { get; set; }

    public DateTimeOffset? SubmittedAt { get; set; }

    public DateTimeOffset? PublishedAt { get; set; }

 
    public Project Project { get; set; } = null!;

    public Submission Submission { get; set; } = null!;

    public Advisor Advisor { get; set; } = null!;
}