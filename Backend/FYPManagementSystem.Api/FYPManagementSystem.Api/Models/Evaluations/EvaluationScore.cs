using System.ComponentModel.DataAnnotations;

namespace FYPManagementSystem.Api.Models.Evaluations;

public class EvaluationScore
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public Guid EvaluationId { get; set; }

    [Required]
    public Guid RubricCriterionId { get; set; }

    public decimal AwardedMarks { get; set; }

    [MaxLength(1000)]
    public string? Comments { get; set; }

    
    public Evaluation Evaluation { get; set; } = null!;

    public RubricCriterion RubricCriterion { get; set; } = null!;
}