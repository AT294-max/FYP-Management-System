using System.ComponentModel.DataAnnotations;

namespace FYPManagementSystem.Api.Models.Academic;

public class AcademicSession
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    [MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    public DateOnly StartDate { get; set; }

    public DateOnly EndDate { get; set; }

    [Required]
    [MaxLength(20)]
    public string Status { get; set; } = "Upcoming";

    public int MinGroupSize { get; set; } = 2;

    public int MaxGroupSize { get; set; } = 4;

    public DateOnly? EvaluationStartDate { get; set; }

    public DateOnly? EvaluationEndDate { get; set; }

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}
