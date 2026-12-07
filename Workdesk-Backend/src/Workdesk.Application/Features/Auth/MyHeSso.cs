using MediatR;
using Microsoft.EntityFrameworkCore;
using Workdesk.Application.Common.Interfaces;
using Workdesk.Domain.Entities;
using Workdesk.Domain.Enums;

namespace Workdesk.Application.Features.Auth;

/// <summary>
/// "Sign in via MyHE SSO" — added alongside the existing Google / email-password login, not
/// replacing it. Access is already vetted by MyHE (it only mints a code for a user with an active
/// grant); MyHE is also the source of truth for the user's role here, kept in sync on every login.
/// </summary>
public record MyHeIdentity(string Subject, string? Email, string FullName, string Role);

/// <summary>Exchanges a MyHE SSO code (server-to-server) and verifies the returned RS256 assertion.</summary>
public interface IMyHeSsoBroker
{
    Task<MyHeIdentity> ExchangeCodeAsync(string code, CancellationToken ct = default);
}

public record MyHeSsoLoginCommand(string Code, string? Ip) : IRequest<AuthResultDto>;

public class MyHeSsoLoginHandler : IRequestHandler<MyHeSsoLoginCommand, AuthResultDto>
{
    private readonly IAppDbContext _db;
    private readonly IMyHeSsoBroker _broker;
    private readonly IJwtTokenService _jwt;
    private readonly IDateTime _clock;
    private readonly IAuditLogger _audit;

    public MyHeSsoLoginHandler(IAppDbContext db, IMyHeSsoBroker broker, IJwtTokenService jwt,
        IDateTime clock, IAuditLogger audit)
        => (_db, _broker, _jwt, _clock, _audit) = (db, broker, jwt, clock, audit);

    public async Task<AuthResultDto> Handle(MyHeSsoLoginCommand r, CancellationToken ct)
    {
        var identity = await _broker.ExchangeCodeAsync(r.Code, ct);
        var role = MapRole(identity.Role);

        var email = identity.Email?.ToLowerInvariant();
        var user = email is not null
            ? await _db.Users.Include(u => u.Organization).FirstOrDefaultAsync(u => u.Email == email, ct)
            : null;

        if (user is null)
        {
            var org = await _db.Organizations.FirstOrDefaultAsync(ct)
                ?? throw new InvalidOperationException("No organization is configured.");
            user = new User
            {
                OrganizationId = org.Id,
                Organization = org,
                Email = email ?? $"{identity.Subject}@users.myhe.in",
                FullName = identity.FullName,
                Initials = Initials(identity.FullName),
                Role = role,
                IsActive = true,
                CreatedAt = _clock.UtcNow,
            };
            _db.Users.Add(user);
            await _db.SaveChangesAsync(ct);
        }
        else
        {
            // MyHE is authoritative for role on every SSO login — keeps drift from creeping in if
            // someone changes a role in MyHE without also editing it here.
            user.Role = role;
        }

        if (!user.IsActive)
            throw new UnauthorizedAccessException("This account is disabled. Contact your administrator.");

        user.LastLoginAt = _clock.UtcNow;
        var (token, exp) = _jwt.CreateAccessToken(user);
        var refresh = new RefreshToken
        {
            UserId = user.Id, Token = _jwt.CreateRefreshToken(),
            ExpiresAt = _clock.UtcNow + RefreshToken.SessionLength, CreatedAt = _clock.UtcNow, CreatedByIp = r.Ip,
        };
        _db.RefreshTokens.Add(refresh);
        await _db.SaveChangesAsync(ct);

        await _audit.LogAsync(AuditAction.Login, "User", user.Id, new { method = "myhe-sso", myheSub = identity.Subject },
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
        _ => UserRole.Viewer,
    };

    private static string Initials(string name)
    {
        var parts = name.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length == 0) return "U";
        if (parts.Length == 1) return parts[0][..Math.Min(2, parts[0].Length)].ToUpperInvariant();
        return $"{parts[0][0]}{parts[^1][0]}".ToUpperInvariant();
    }
}
