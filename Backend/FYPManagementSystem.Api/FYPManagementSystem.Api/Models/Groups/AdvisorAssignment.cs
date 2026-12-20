using System.ComponentModel.DataAnnotations;
using FYPManagementSystem.Api.Models.Identity;

namespace FYPManagementSystem.Api.Models.Groups;

public class AdvisorAssignment
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public Guid GroupId { get; set; }

    [Required]
    public Guid AdvisorId { get; set; }

    [Required]
    public Guid AssignedByUserId { get; set; }

    public DateTimeOffset AssignedAt { get; set; } = DateTimeOffset.UtcNow;

    public DateTimeOffset? EndedAt { get; set; }

    public FypGroup Group { get; set; } = null!;

    public Advisor Advisor { get; set; } = null!;

    public User AssignedBy { get; set; } = null!;
}