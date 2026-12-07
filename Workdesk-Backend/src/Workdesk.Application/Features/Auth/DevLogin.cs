using MediatR;
using Microsoft.EntityFrameworkCore;
using Workdesk.Application.Common.Interfaces;
using Workdesk.Domain.Entities;
using Workdesk.Domain.Enums;

namespace Workdesk.Application.Features.Auth;

/// <summary>
/// DEV / TEST ONLY sign-in. Mints a Workdesk session for a chosen role WITHOUT MyHE, so the app can be
/// run and clicked through locally (and on a throwaway test host) where no SSO provider exists. It mirrors
/// <see cref="MyHeSsoLoginHandler"/> exactly except it skips the server-to-server code exchange — the
/// identity is a fixed per-role dev account (dev-admin@local.test, …) instead of one MyHE vouched for.
///
/// Gated by config <c>DevAuth:Enabled</c> (default false): the only caller, <c>DevAuthController</c>,
/// returns 404 unless it is on, so this command never runs in production. NEVER enable in production —
/// set DEV_AUTH=false / omit it and the endpoint is inert.
/// </summary>
public record DevLoginCommand(string Role, string? Ip) : IRequest<AuthResultDto>;

public class DevLoginHandler : IRequestHandler<DevLoginCommand, AuthResultDto>
{
    private readonly IAppDbContext _db;
    private readonly IJwtTokenService _jwt;
    private readonly IDateTime _clock;
    private readonly IAuditLogger _audit;

    public DevLoginHandler(IAppDbContext db, IJwtTokenService jwt, IDateTime clock, IAuditLogger audit)
        => (_db, _jwt, _clock, _audit) = (db, jwt, clock, audit);

    public async Task<AuthResultDto> Handle(DevLoginCommand r, CancellationToken ct)
    {
        var role = MapRole(r.Role);
        var email = $"dev-{role.ToString().ToLowerInvariant()}@local.test";

        var user = await _db.Users.Include(u => u.Organization).FirstOrDefaultAsync(u => u.Email == email, ct);
        if (user is null)
        {
            var org = await _db.Organizations.FirstOrDefaultAsync(ct)
                ?? throw new InvalidOperationException("No organization is configured.");
            user = new User
            {
                OrganizationId = org.Id,
                Organization = org,
                Email = email,
                FullName = $"Dev {role}",
                Initials = $"D{role.ToString()[0]}",
                Role = role,
                IsActive = true,
                CreatedAt = _clock.UtcNow,
            };
            _db.Users.Add(user);
            await _db.SaveChangesAsync(ct);
        }
        else
        {
            user.Role = role;      // keep the role in step with the button that was clicked
            user.IsActive = true;
        }

        user.LastLoginAt = _clock.UtcNow;
        var (token, exp) = _jwt.CreateAccessToken(user);
        var refresh = new RefreshToken
        {
            UserId = user.Id, Token = _jwt.CreateRefreshToken(),
            ExpiresAt = _clock.UtcNow + RefreshToken.SessionLength, CreatedAt = _clock.UtcNow, CreatedByIp = r.Ip,
        };
        _db.RefreshTokens.Add(refresh);
        await _db.SaveChangesAsync(ct);

        await _audit.LogAsync(AuditAction.Login, "User", user.Id, new { method = "dev-login", role = role.ToString() },
            user.OrganizationId, user.Id, r.Ip, ct);

        return new AuthResultDto(token, exp, refresh.Token,
            UserDto.From(user, user.Organization.Name, user.Organization.DemoMode));
    }

    private static UserRole MapRole(string role) => role switch
    {
        "Admin" => UserRole.Admin,
        "Uploader" => UserRole.Uploader,
        "Approver" => UserRole.Approver,
        "Viewer" => UserRole.Viewer,
        _ => UserRole.Admin,
    };
}
