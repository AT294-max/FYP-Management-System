using System.ComponentModel.DataAnnotations;
using FYPManagementSystem.Api.Models.Identity;

namespace FYPManagementSystem.Api.Models.Evaluations;

public class EvaluationCorrection
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public Guid EvaluationId { get; set; }

    [Required]
    public Guid RequestedByUserId { get; set; }

    public Guid? ApprovedByUserId { get; set; }

    [Required]
    [MaxLength(1000)]
    public string Reason { get; set; } = string.Empty;

    [Required]
    [MaxLength(20)]
    public string Status { get; set; } = "Pending";

    public decimal OldTotal { get; set; }

    public decimal NewTotal { get; set; }

    [Required]
    public string OldScoresJson { get; set; } = "[]";

    [Required]
    public string NewScoresJson { get; set; } = "[]";

    [MaxLength(1000)]
    public string? ReviewNotes { get; set; }

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public DateTimeOffset? ReviewedAt { get; set; }

    public Evaluation Evaluation { get; set; } = null!;

    public User RequestedBy { get; set; } = null!;

    public User? ApprovedBy { get; set; }
}
