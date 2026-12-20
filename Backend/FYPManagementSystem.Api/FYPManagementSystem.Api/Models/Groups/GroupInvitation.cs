using System.ComponentModel.DataAnnotations;
using FYPManagementSystem.Api.Models.Academic;
using FYPManagementSystem.Api.Models.Identity;

namespace FYPManagementSystem.Api.Models.Groups;

public class GroupInvitation
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public Guid GroupId { get; set; }

    [Required]
    public Guid InvitedStudentId { get; set; }

    [Required]
    public Guid InvitedByUserId { get; set; }

    [Required]
    public Guid AcademicSessionId { get; set; }

    [Required]
    [MaxLength(20)]
    public string Status { get; set; } = "Pending";

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public DateTimeOffset? RespondedAt { get; set; }

    public FypGroup Group { get; set; } = null!;

    public Student InvitedStudent { get; set; } = null!;

    public User InvitedBy { get; set; } = null!;

    public AcademicSession AcademicSession { get; set; } = null!;
}
