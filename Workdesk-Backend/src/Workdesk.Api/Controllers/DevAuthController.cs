using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Workdesk.Application.Features.Auth;

namespace Workdesk.Api.Controllers;

/// <summary>
/// DEV / TEST ONLY. Mints a session for a chosen role without MyHE so the app can be run and tested
/// locally. Returns 404 unless config <c>DevAuth:Enabled</c> is true (so in production the endpoint does
/// not even reveal that it exists). Sibling to <see cref="MyHeSsoController"/>; never a prod login path.
/// </summary>
[AllowAnonymous]
[Route("api/auth")]
public class DevAuthController : ApiControllerBase
{
    public record DevLoginRequest(string? Role);

    private readonly IConfiguration _config;
    public DevAuthController(IConfiguration config) => _config = config;

    [HttpPost("dev-login")]
    public async Task<ActionResult<AuthResultDto>> DevLogin(DevLoginRequest req, CancellationToken ct)
    {
        if (!_config.GetValue("DevAuth:Enabled", false)) return NotFound();
        return Ok(await Mediator.Send(new DevLoginCommand(req.Role ?? "Admin", ClientIp), ct));
    }
}
