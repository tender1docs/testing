using System.Text.Json.Nodes;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Workdesk.Application.Common.Exceptions;
using Workdesk.Application.Common.Interfaces;
using Workdesk.Domain.Entities;
using Workdesk.Domain.Enums;

namespace Workdesk.Application.Features.Workdesk;

/// <summary>One stored document (schedule item or register log) — its id plus its opaque JSON payload.</summary>
public record WorkdeskDocDto(Guid Id, JsonNode Data);

/// <summary>Everything the desk needs in one shot: the schedule, the register and the settings. The
/// browser holds all of it in memory and runs every calculation client-side, exactly as the original
/// single-file app did against localStorage — this just makes the store shared and durable.</summary>
public record WorkdeskDataDto(
    IReadOnlyList<WorkdeskDocDto> Items,
    IReadOnlyList<WorkdeskDocDto> Logs,
    JsonNode? Settings,
    string? SettingsVersion);

internal static class WorkdeskAccess
{
    public static Guid Org(ICurrentUser c) =>
        c.OrganizationId ?? throw new ForbiddenAccessException("No organization context.");

    /// <summary>Admin and Uploader may edit the desk; Approver and Viewer are read-only.</summary>
    public static void RequireWrite(ICurrentUser c)
    {
        if (c.Role is "Admin" or "Uploader") return;
        throw new ForbiddenAccessException("You have view-only access, so changes cannot be saved.");
    }

    /// <summary>BRS bank accounts and their balances are Admin-only — stricter than the general
    /// Admin-or-Uploader settings gate, per an explicit security requirement for this slice.</summary>
    public static void RequireAdmin(ICurrentUser c)
    {
        if (c.Role == "Admin") return;
        throw new ForbiddenAccessException("Only an Admin may add or edit bank accounts or their balances.");
    }

    /// <summary>Money entries (logs) are writable by Admin, Uploader and Approver — but an Uploader's
    /// write lands PENDING (maker) and only an Admin/Approver releases it (checker). Viewer is read-only.</summary>
    public static void RequireLogWrite(ICurrentUser c)
    {
        if (c.Role is "Admin" or "Uploader" or "Approver") return;
        throw new ForbiddenAccessException("You have view-only access, so entries cannot be saved.");
    }

    /// <summary>Server-enforced maker-checker: the client never decides its own approval. An Uploader's
    /// entry is forced to status=pending (and any approval stamp stripped); an Admin/Approver write is
    /// stamped approved, with who + when. The client excludes pending money from BRS balances.</summary>
    public static void StampLogStatus(JsonNode data, ICurrentUser c)
    {
        var o = data.AsObject();
        if (c.Role is "Admin" or "Approver")
        {
            o["status"] = "approved";
            o["approvedBy"] = c.Email ?? c.Role;
            o["approvedAt"] = DateTimeOffset.UtcNow.ToString("o");
        }
        else // Uploader — RequireLogWrite has already rejected Viewer and anyone else.
        {
            o["status"] = "pending";
            o.Remove("approvedBy");
            o.Remove("approvedAt");
        }
    }

    public static JsonNode Require(JsonNode? data) =>
        data ?? throw new ValidationException(new Dictionary<string, string[]> { ["data"] = new[] { "A document body is required." } });
}

// ---- Read everything ------------------------------------------------------

public record GetWorkdeskDataQuery : IRequest<WorkdeskDataDto>;

public class GetWorkdeskDataHandler : IRequestHandler<GetWorkdeskDataQuery, WorkdeskDataDto>
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _current;
    public GetWorkdeskDataHandler(IAppDbContext db, ICurrentUser current) => (_db, _current) = (db, current);

    public async Task<WorkdeskDataDto> Handle(GetWorkdeskDataQuery q, CancellationToken ct)
    {
        var org = WorkdeskAccess.Org(_current);

        var items = await _db.WorkdeskItems.AsNoTracking().Where(x => x.OrganizationId == org)
            .Select(x => new { x.Id, x.DataJson }).ToListAsync(ct);
        var logs = await _db.WorkdeskLogs.AsNoTracking().Where(x => x.OrganizationId == org)
            .Select(x => new { x.Id, x.DataJson }).ToListAsync(ct);
        var settings = await _db.WorkdeskSettings.AsNoTracking()
            .Where(x => x.OrganizationId == org)
            .Select(x => new { x.DataJson, Version = EF.Property<uint>(x, "xmin") })
            .FirstOrDefaultAsync(ct);

        return new WorkdeskDataDto(
            items.Select(x => new WorkdeskDocDto(x.Id, Parse(x.DataJson))).ToList(),
            logs.Select(x => new WorkdeskDocDto(x.Id, Parse(x.DataJson))).ToList(),
            settings is null ? null : JsonNode.Parse(settings.DataJson),
            settings?.Version.ToString());
    }

    private static JsonNode Parse(string json) => JsonNode.Parse(json) ?? new JsonObject();
}

// ---- Items ----------------------------------------------------------------

public record UpsertWorkdeskItemCommand(Guid? Id, JsonNode? Data) : IRequest<WorkdeskDocDto>;

public class UpsertWorkdeskItemHandler : IRequestHandler<UpsertWorkdeskItemCommand, WorkdeskDocDto>
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _current;
    private readonly IAuditLogger _audit;
    public UpsertWorkdeskItemHandler(IAppDbContext db, ICurrentUser current, IAuditLogger audit)
        => (_db, _current, _audit) = (db, current, audit);

    public async Task<WorkdeskDocDto> Handle(UpsertWorkdeskItemCommand r, CancellationToken ct)
    {
        WorkdeskAccess.RequireWrite(_current);
        var org = WorkdeskAccess.Org(_current);
        var data = WorkdeskAccess.Require(r.Data);

        WorkdeskItem entity;
        JsonNode? before = null;
        AuditAction action;
        if (r.Id is { } id)
        {
            entity = await _db.WorkdeskItems.FirstOrDefaultAsync(x => x.Id == id && x.OrganizationId == org, ct)
                ?? throw new NotFoundException("Schedule entry", id);
            before = JsonNode.Parse(entity.DataJson);
            entity.DataJson = data.ToJsonString();
            action = AuditAction.Update;
        }
        else
        {
            entity = new WorkdeskItem { OrganizationId = org, DataJson = data.ToJsonString() };
            _db.WorkdeskItems.Add(entity);
            action = AuditAction.Create;
        }
        await _db.SaveChangesAsync(ct);
        await _audit.LogAsync(action, "WorkdeskItem", entity.Id, new { before, after = data }, ct: ct);
        return new WorkdeskDocDto(entity.Id, data);
    }
}

public record DeleteWorkdeskItemCommand(Guid Id) : IRequest<Unit>;

public class DeleteWorkdeskItemHandler : IRequestHandler<DeleteWorkdeskItemCommand, Unit>
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _current;
    private readonly IAuditLogger _audit;
    public DeleteWorkdeskItemHandler(IAppDbContext db, ICurrentUser current, IAuditLogger audit)
        => (_db, _current, _audit) = (db, current, audit);

    public async Task<Unit> Handle(DeleteWorkdeskItemCommand r, CancellationToken ct)
    {
        WorkdeskAccess.RequireWrite(_current);
        var org = WorkdeskAccess.Org(_current);
        var entity = await _db.WorkdeskItems.FirstOrDefaultAsync(x => x.Id == r.Id && x.OrganizationId == org, ct);
        if (entity is not null)
        {
            var before = JsonNode.Parse(entity.DataJson);
            _db.WorkdeskItems.Remove(entity);           // interceptor turns this into a soft delete
            await _db.SaveChangesAsync(ct);
            await _audit.LogAsync(AuditAction.Delete, "WorkdeskItem", entity.Id, new { before }, ct: ct);
        }
        return Unit.Value;
    }
}

// ---- Logs -----------------------------------------------------------------

public record UpsertWorkdeskLogCommand(Guid? Id, JsonNode? Data) : IRequest<WorkdeskDocDto>;

public class UpsertWorkdeskLogHandler : IRequestHandler<UpsertWorkdeskLogCommand, WorkdeskDocDto>
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _current;
    private readonly IAuditLogger _audit;
    public UpsertWorkdeskLogHandler(IAppDbContext db, ICurrentUser current, IAuditLogger audit)
        => (_db, _current, _audit) = (db, current, audit);

    public async Task<WorkdeskDocDto> Handle(UpsertWorkdeskLogCommand r, CancellationToken ct)
    {
        WorkdeskAccess.RequireLogWrite(_current);
        var org = WorkdeskAccess.Org(_current);
        var data = WorkdeskAccess.Require(r.Data);
        WorkdeskAccess.StampLogStatus(data, _current);   // maker → pending; checker → approved (server-decided)

        WorkdeskLog entity;
        JsonNode? before = null;
        AuditAction action;
        if (r.Id is { } id)
        {
            entity = await _db.WorkdeskLogs.FirstOrDefaultAsync(x => x.Id == id && x.OrganizationId == org, ct)
                ?? throw new NotFoundException("Register entry", id);
            before = JsonNode.Parse(entity.DataJson);
            entity.DataJson = data.ToJsonString();
            action = AuditAction.Update;
        }
        else
        {
            entity = new WorkdeskLog { OrganizationId = org, DataJson = data.ToJsonString() };
            _db.WorkdeskLogs.Add(entity);
            action = AuditAction.Create;
        }
        await _db.SaveChangesAsync(ct);
        await _audit.LogAsync(action, "WorkdeskLog", entity.Id, new { before, after = data }, ct: ct);
        return new WorkdeskDocDto(entity.Id, data);
    }
}

public record DeleteWorkdeskLogCommand(Guid Id) : IRequest<Unit>;

public class DeleteWorkdeskLogHandler : IRequestHandler<DeleteWorkdeskLogCommand, Unit>
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _current;
    private readonly IAuditLogger _audit;
    public DeleteWorkdeskLogHandler(IAppDbContext db, ICurrentUser current, IAuditLogger audit)
        => (_db, _current, _audit) = (db, current, audit);

    public async Task<Unit> Handle(DeleteWorkdeskLogCommand r, CancellationToken ct)
    {
        WorkdeskAccess.RequireLogWrite(_current);   // Approver/Admin may reject (delete) a pending entry
        var org = WorkdeskAccess.Org(_current);
        var entity = await _db.WorkdeskLogs.FirstOrDefaultAsync(x => x.Id == r.Id && x.OrganizationId == org, ct);
        if (entity is not null)
        {
            var before = JsonNode.Parse(entity.DataJson);
            _db.WorkdeskLogs.Remove(entity);            // interceptor turns this into a soft delete
            await _db.SaveChangesAsync(ct);
            await _audit.LogAsync(AuditAction.Delete, "WorkdeskLog", entity.Id, new { before }, ct: ct);
        }
        return Unit.Value;
    }
}

// ---- Settings (single row per org) ---------------------------------------

/// <summary>The saved settings plus the new concurrency version the caller should keep for its next save.</summary>
public record SettingsResultDto(JsonNode Data, string? Version);

public record PutWorkdeskSettingsCommand(JsonNode? Data, string? Version) : IRequest<SettingsResultDto>;

public class PutWorkdeskSettingsHandler : IRequestHandler<PutWorkdeskSettingsCommand, SettingsResultDto>
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _current;
    private readonly IAuditLogger _audit;
    public PutWorkdeskSettingsHandler(IAppDbContext db, ICurrentUser current, IAuditLogger audit)
        => (_db, _current, _audit) = (db, current, audit);

    public async Task<SettingsResultDto> Handle(PutWorkdeskSettingsCommand r, CancellationToken ct)
    {
        WorkdeskAccess.RequireWrite(_current);
        var org = WorkdeskAccess.Org(_current);
        var data = WorkdeskAccess.Require(r.Data);

        var row = await _db.WorkdeskSettings.FirstOrDefaultAsync(x => x.OrganizationId == org, ct);

        // Bank accounts are the security-sensitive slice of this otherwise-opaque blob: only an Admin
        // may add/edit an account. Statement balances (stmt) are operational data the accounts team
        // records against those accounts, so they follow the general Admin-or-Uploader write gate above.
        var previous = row is null ? null : JsonNode.Parse(row.DataJson);
        var banksChanged = previous?["banks"]?.ToJsonString() != data["banks"]?.ToJsonString();
        if (banksChanged)
            WorkdeskAccess.RequireAdmin(_current);

        if (row is null) { row = new WorkdeskSetting { OrganizationId = org }; _db.WorkdeskSettings.Add(row); }
        else if (!string.IsNullOrEmpty(r.Version) && uint.TryParse(r.Version, out var clientVersion))
            // Optimistic concurrency: tell EF the xmin the caller started from. If another editor saved
            // since, the UPDATE matches no row and EF raises DbUpdateConcurrencyException (-> 409 below).
            _db.Entry(row).Property("xmin").OriginalValue = clientVersion;

        row.DataJson = data.ToJsonString();
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException(
                "Someone else changed the bank settings while you were editing. Reload the latest and re-apply your change.");
        }

        // Audit the save. When the bank list changed (OD limits, balances, new/removed accounts) keep the
        // before/after banks so "who changed this account" is answerable; statement-only saves just record
        // that they happened (the stmt figures already carry by/notedAt inside the blob).
        await _audit.LogAsync(AuditAction.Update, "WorkdeskSettings", row.Id,
            new { banksChanged, banksBefore = banksChanged ? previous?["banks"] : null, banksAfter = banksChanged ? data["banks"] : null },
            ct: ct);

        var newVersion = _db.Entry(row).Property("xmin").CurrentValue?.ToString();
        return new SettingsResultDto(data, newVersion);
    }
}
