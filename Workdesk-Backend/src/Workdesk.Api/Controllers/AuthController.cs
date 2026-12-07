using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Workdesk.Application.Features.Auth;

namespace Workdesk.Api.Controllers;

// NOT [AllowAnonymous] at class level — that would override the method-level [Authorize] on /me and let
// an expired session 500 instead of 401. Login itself is MyHE SSO only (see MyHeSsoController).
public class AuthController : ApiControllerBase
{
    public record RefreshRequest(string RefreshToken);

    /// <summary>Exchange a refresh token for a new access token (rotates the refresh token).</summary>
    [AllowAnonymous]
    [HttpPost("refresh")]
    public async Task<ActionResult<AuthResultDto>> Refresh(RefreshRequest req, CancellationToken ct)
        => Ok(await Mediator.Send(new RefreshTokenCommand(req.RefreshToken, ClientIp), ct));

    /// <summary>The signed-in user's profile (id, name, role granted by MyHE).</summary>
    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<UserDto>> Me(CancellationToken ct)
        => Ok(await Mediator.Send(new GetCurrentUserQuery(), ct));
}
