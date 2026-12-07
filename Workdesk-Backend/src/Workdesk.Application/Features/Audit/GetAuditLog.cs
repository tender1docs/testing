using System.Text.Json.Nodes;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Workdesk.Application.Common.Exceptions;
using Workdesk.Application.Common.Interfaces;

namespace Workdesk.Application.Features.Audit;

/// <summary>One audit-trail row, with the actor's name resolved and the before/after details parsed back
/// to JSON for the Admin audit view.</summary>
public record AuditLogEntryDto(Guid Id, string Action, string EntityType, Guid? EntityId,
    Guid? UserId, string? UserName, DateTimeOffset At, JsonNode? Details);

/// <summary>Admin-only: the most recent audit entries for the caller's organization, newest first.
/// Optionally filtered to one entity type (e.g. "WorkdeskLog").</summary>
public record GetAuditLogQuery(int Take = 200, string? EntityType = null) : IRequest<IReadOnlyList<AuditLogEntryDto>>;

public class GetAuditLogHandler : IRequestHandler<GetAuditLogQuery, IReadOnlyList<AuditLogEntryDto>>
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _current;
    public GetAuditLogHandler(IAppDbContext db, ICurrentUser current) => (_db, _current) = (db, current);

    public async Task<IReadOnlyList<AuditLogEntryDto>> Handle(GetAuditLogQuery q, CancellationToken ct)
    {
        if (_current.Role != "Admin")
            throw new ForbiddenAccessException("Only an Admin may view the audit trail.");
        var org = _current.OrganizationId ?? throw new ForbiddenAccessException("No organization context.");
        var take = Math.Clamp(q.Take, 1, 1000);

        var rows = await _db.AuditLogs.AsNoTracking()
            .Where(a => a.OrganizationId == org && (q.EntityType == null || a.EntityType == q.EntityType))
            .OrderByDescending(a => a.CreatedAt).Take(take)
            .Select(a => new { a.Id, a.Action, a.EntityType, a.EntityId, a.UserId, a.DetailsJson, a.CreatedAt })
            .ToListAsync(ct);

        var userIds = rows.Where(r => r.UserId != null).Select(r => r.UserId!.Value).Distinct().ToList();
        var names = await _db.Users.IgnoreQueryFilters()
            .Where(u => userIds.Contains(u.Id))
            .Select(u => new { u.Id, u.FullName }).ToDictionaryAsync(u => u.Id, u => u.FullName, ct);

        return rows.Select(a => new AuditLogEntryDto(
            a.Id, a.Action.ToString(), a.EntityType, a.EntityId, a.UserId,
            a.UserId != null && names.TryGetValue(a.UserId.Value, out var n) ? n : null,
            a.CreatedAt,
            a.DetailsJson is null ? null : JsonNode.Parse(a.DetailsJson))).ToList();
    }
}
