using System.ComponentModel.DataAnnotations;
using FYPManagementSystem.Api.Models.Academic;
using FYPManagementSystem.Api.Models.Identity;

namespace FYPManagementSystem.Api.Models.Groups;

public class FypGroup
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public Guid AcademicSessionId { get; set; }

    [Required]
    [MaxLength(50)]
    public string FormationMethod { get; set; } = string.Empty;

    [Required]
    [MaxLength(30)]
    public string Status { get; set; } = "Pending";

    [Required]
    public Guid CreatedByUserId { get; set; }

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public DateTimeOffset? ApprovedAt { get; set; }

    public Guid? ApprovedByUserId { get; set; }

    
    public AcademicSession AcademicSession { get; set; } = null!;

    public User CreatedBy { get; set; } = null!;

    public User? ApprovedBy { get; set; }
}