using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Workdesk.Application.Features.Auth;

namespace Workdesk.Api.Controllers;

/// <summary>Completes MyHE single sign-on. Sibling to the existing AuthController — its own new
/// endpoint, alongside (not replacing) Google/email-password login.</summary>
[AllowAnonymous]
[Route("api/auth")]
public class MyHeSsoController : ApiControllerBase
{
    public record SsoRequest(string Code);

    [HttpPost("sso")]
    public async Task<ActionResult<AuthResultDto>> Sso(SsoRequest req, CancellationToken ct)
        => Ok(await Mediator.Send(new MyHeSsoLoginCommand(req.Code, ClientIp), ct));
}
