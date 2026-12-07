using Workdesk.Domain.Entities;
using Workdesk.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;

namespace Workdesk.Application.Common.Interfaces;

/// <summary>Abstraction over EF Core DbContext so Application has no dependency on the concrete context.</summary>
public interface IAppDbContext
{
    DbSet<Organization> Organizations { get; }
    DbSet<User> Users { get; }
    DbSet<RefreshToken> RefreshTokens { get; }
    DbSet<AuditLog> AuditLogs { get; }
    DbSet<WorkdeskItem> WorkdeskItems { get; }
    DbSet<WorkdeskLog> WorkdeskLogs { get; }
    DbSet<WorkdeskSetting> WorkdeskSettings { get; }
    Task<int> SaveChangesAsync(CancellationToken ct = default);

    /// <summary>Access to the change-tracker entry — needed to read/set the xmin concurrency token.</summary>
    EntityEntry Entry(object entity);
}

/// <summary>Resolves the authenticated user from the JWT for the current request.</summary>
public interface ICurrentUser
{
    Guid? UserId { get; }
    Guid? OrganizationId { get; }
    string? Email { get; }
    string? Role { get; }
    bool IsAuthenticated { get; }
}

public interface IDateTime { DateTimeOffset UtcNow { get; } }

/// <summary>Issues JWT access tokens + refresh tokens.</summary>
public interface IJwtTokenService
{
    (string token, DateTimeOffset expiresAt) CreateAccessToken(User user);
    string CreateRefreshToken();
}

/// <summary>
/// Writes an entry to the audit trail (audit_logs). Organization/user default to the current
/// authenticated request when not supplied — pass them explicitly for actions that happen before
/// authentication (e.g. login).
/// </summary>
public interface IAuditLogger
{
    Task LogAsync(AuditAction action, string entityType, Guid? entityId = null,
        object? details = null, Guid? organizationId = null, Guid? userId = null,
        string? ipAddress = null, CancellationToken ct = default);
}
