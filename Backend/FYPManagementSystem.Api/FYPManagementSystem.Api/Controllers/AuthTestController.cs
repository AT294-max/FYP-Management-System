
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace FYPManagementSystem.Api.Controllers;

[ApiController]
[Route("api/auth-test")]
[Authorize]
public class AuthTestController : ControllerBase
{
    [HttpGet]
    public IActionResult Get()
    {
        var userId = User.FindFirst("sub")?.Value;
        var email = User.FindFirst("email")?.Value;

        return Ok(new
        {
            message = "Authentication successful!",
            userId,
            email
        });
    }
}
