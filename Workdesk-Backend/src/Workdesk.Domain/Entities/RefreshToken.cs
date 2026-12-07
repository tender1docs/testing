using Workdesk.Domain.Common;

namespace Workdesk.Domain.Entities;

public class RefreshToken : BaseEntity
{
    /// <summary>One sign-in lasts a working day, absolute: renewal carries the original expiry forward, so an
    /// active session is never interrupted inside it and never stretched past it (14-day sliding before 2026-09-30).</summary>
    public static readonly TimeSpan SessionLength = TimeSpan.FromHours(8);

    public Guid UserId { get; set; }
    public User User { get; set; } = default!;

    public string Token { get; set; } = default!;
    public DateTimeOffset ExpiresAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset? RevokedAt { get; set; }
    public string? ReplacedByToken { get; set; }
    public string? CreatedByIp { get; set; }

    public bool IsActive => RevokedAt is null && DateTimeOffset.UtcNow < ExpiresAt;
}
