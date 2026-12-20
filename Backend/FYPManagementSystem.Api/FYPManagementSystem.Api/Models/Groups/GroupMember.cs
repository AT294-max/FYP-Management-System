
using System.ComponentModel.DataAnnotations;
using FYPManagementSystem.Api.Models.Identity;
using FYPManagementSystem.Api.Models.Academic;

namespace FYPManagementSystem.Api.Models.Groups;

public class GroupMember
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public Guid GroupId { get; set; }

    [Required]
    public Guid StudentId { get; set; }

    [Required]
    public Guid AcademicSessionId { get; set; }

    [Required]
    [MaxLength(20)]
    public string Status { get; set; } = "Active";

    public DateTimeOffset JoinedAt { get; set; } = DateTimeOffset.UtcNow;

    public DateTimeOffset? RemovedAt { get; set; }

    
    public FypGroup Group { get; set; } = null!;

    public Student Student { get; set; } = null!;

    public AcademicSession AcademicSession { get; set; } = null!;
}
