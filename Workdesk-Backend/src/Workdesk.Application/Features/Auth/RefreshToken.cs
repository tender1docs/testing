using MediatR;
using Microsoft.EntityFrameworkCore;
using Workdesk.Application.Common.Exceptions;
using Workdesk.Application.Common.Interfaces;
using Workdesk.Domain.Entities;

namespace Workdesk.Application.Features.Auth;

public record RefreshTokenCommand(string RefreshToken, string? Ip) : IRequest<AuthResultDto>;

/// <summary>
/// Rotates the refresh token. Mirrors myHE's RefreshTokenHandler (2026-09-21 outage), which this app lacked:
/// when the hourly access token lapses, a page fires several requests at once and each renews with the same
/// token. Only the first could win, every other one was refused, and the page signed the user out — every
/// hour. A replay within <see cref="RotationGrace"/> of a normal rotation is that race, and the loser gets its
/// own fresh pair. Anything later, or a token revoked by sign-out, is treated as theft: every session of that
/// user here ends.
/// </summary>
public class RefreshTokenHandler : IRequestHandler<RefreshTokenCommand, AuthResultDto>
{
    private static readonly TimeSpan RotationGrace = TimeSpan.FromSeconds(30);

    private readonly IAppDbContext _db;
    private readonly IJwtTokenService _jwt;
    private readonly IDateTime _clock;

    public RefreshTokenHandler(IAppDbContext db, IJwtTokenService jwt, IDateTime clock)
        => (_db, _jwt, _clock) = (db, jwt, clock);

    public async Task<AuthResultDto> Handle(RefreshTokenCommand r, CancellationToken ct)
    {
        var now = _clock.UtcNow;
        var existing = await _db.RefreshTokens
            .FirstOrDefaultAsync(t => t.Token == r.RefreshToken, ct)
            ?? throw new ForbiddenAccessException("Invalid refresh token.");

        var race = existing.RevokedAt is { } revokedAt && existing.ReplacedByToken is not null
                   && now - revokedAt <= RotationGrace;
        if (existing.RevokedAt is not null && !race)
        {
            var active = await _db.RefreshTokens
                .Where(t => t.UserId == existing.UserId && t.RevokedAt == null).ToListAsync(ct);
            foreach (var t in active) t.RevokedAt = now;
            await _db.SaveChangesAsync(ct);
            throw new ForbiddenAccessException("Session is no longer valid. Please sign in again.");
        }
        if (existing.ExpiresAt <= now) throw new ForbiddenAccessException("Session expired. Please sign in again.");

        var user = await _db.Users.Include(u => u.Organization)
            .FirstOrDefaultAsync(u => u.Id == existing.UserId, ct);
        if (user is null || !user.IsActive) throw new ForbiddenAccessException("This account is disabled.");

        var newRefresh = new RefreshToken
        {
            UserId = user.Id, Token = _jwt.CreateRefreshToken(),
            // Absolute: the session ends when its sign-in said it would. The cap only bites on a session
            // signed in under the old 14-day rule, pulling it in to 8 hours from now.
            ExpiresAt = existing.ExpiresAt < now + RefreshToken.SessionLength ? existing.ExpiresAt : now + RefreshToken.SessionLength,
            CreatedAt = now, CreatedByIp = r.Ip,
        };
        if (!race)
        {
            // On a race `existing` already points at the winner's token; keep that trail.
            existing.RevokedAt = now;
            existing.ReplacedByToken = newRefresh.Token;
        }
        _db.RefreshTokens.Add(newRefresh);

        var (token, exp) = _jwt.CreateAccessToken(user);
        await _db.SaveChangesAsync(ct);

        return new AuthResultDto(token, exp, newRefresh.Token,
            UserDto.From(user, user.Organization.Name, user.Organization.DemoMode));
    }
}
