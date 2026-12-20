using System.ComponentModel.DataAnnotations;

namespace FYPManagementSystem.Api.Models.Evaluations;

public class RubricCriterion
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    [MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string? Description { get; set; }

    public decimal MaximumMarks { get; set; }

    public decimal Weight { get; set; }

    public Guid? AcademicSessionId { get; set; }

    public bool IsActive { get; set; } = true;
}