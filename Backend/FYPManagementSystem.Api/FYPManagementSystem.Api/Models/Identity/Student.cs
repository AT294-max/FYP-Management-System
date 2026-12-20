
using System.ComponentModel.DataAnnotations;

namespace FYPManagementSystem.Api.Models.Identity;

public class Student
{
    [Key]
    public Guid Id { get; set; }


    [Required]
    public Guid UserId { get; set; }


    [Required]
    [MaxLength(50)]
    public string RegistrationNumber { get; set; } = string.Empty;

    
    [Required]
    [MaxLength(150)]
    public string Department { get; set; } = string.Empty;

    
    public User User { get; set; } = null!;
}

