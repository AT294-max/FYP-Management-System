
using System.ComponentModel.DataAnnotations;

namespace FYPManagementSystem.Api.Models.Identity;

public class Advisor
{
    [Key]
    public Guid Id { get; set; }

    [Required]
    public Guid UserId { get; set; }

    [Required]
    [MaxLength(150)]
    public string Department { get; set; } = string.Empty;

    [Required]
    [MaxLength(100)]
    public string Designation { get; set; } = string.Empty;

    public User User { get; set; } = null!;
}
