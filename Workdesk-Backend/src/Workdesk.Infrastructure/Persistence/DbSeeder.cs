using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Workdesk.Application.Common.Interfaces;
using Workdesk.Domain.Entities;

namespace Workdesk.Infrastructure.Persistence;

/// <summary>
/// Seeds the minimum to run: the HE Group organization (users self-provision on first MyHE SSO login),
/// and — on first run only — the schedule master + settings exported once from the Excel "Monthly
/// Payment Schedule" workbook (embedded as <c>workdesk-seed.json</c>). After that the data is live and
/// editable in the app; the seed never touches an organization that already has schedule entries.
/// </summary>
public class DbSeeder
{
    private readonly AppDbContext _db;
    private readonly IDateTime _clock;
    private readonly IConfiguration _config;
    private readonly ILogger<DbSeeder> _logger;

    public DbSeeder(AppDbContext db, IDateTime clock, IConfiguration config, ILogger<DbSeeder> logger)
        => (_db, _clock, _config, _logger) = (db, clock, config, logger);

    public async Task SeedAsync(CancellationToken ct = default)
    {
        var org = await EnsureOrganizationAsync(ct);
        await SeedScheduleAsync(org, ct);
    }

    private async Task<Organization> EnsureOrganizationAsync(CancellationToken ct)
    {
        var name = _config["Seed:OrganizationName"] ?? "HE Group";
        var org = _db.Organizations.FirstOrDefault(o => o.Slug == "he-group");
        if (org is null)
        {
            org = new Organization { Name = name, Slug = "he-group", DemoMode = false, CreatedAt = _clock.UtcNow };
            _db.Organizations.Add(org);
            await _db.SaveChangesAsync(ct);
            _logger.LogInformation("Seeded organization {Org}.", org.Name);
        }
        return org;
    }

    private async Task SeedScheduleAsync(Organization org, CancellationToken ct)
    {
        if (_db.WorkdeskItems.Any(x => x.OrganizationId == org.Id)) return;   // first-run only

        var json = ReadSeedResource();
        if (json is null) { _logger.LogWarning("Workdesk seed resource not found; starting with an empty schedule."); return; }

        using var doc = JsonDocument.Parse(json);
        var now = _clock.UtcNow;
        var items = 0;
        foreach (var row in doc.RootElement.EnumerateArray())
        {
            var path = row.GetProperty("path").GetString() ?? "";
            var data = row.GetProperty("data").GetRawText();
            if (path.StartsWith("items/", StringComparison.Ordinal))
            {
                _db.WorkdeskItems.Add(new WorkdeskItem { OrganizationId = org.Id, DataJson = data, CreatedAt = now });
                items++;
            }
            else if (path == "settings/main")
            {
                _db.WorkdeskSettings.Add(new WorkdeskSetting { OrganizationId = org.Id, DataJson = data, CreatedAt = now });
            }
        }
        await _db.SaveChangesAsync(ct);
        _logger.LogInformation("Seeded {Count} schedule entries for {Org}.", items, org.Name);
    }

    private static string? ReadSeedResource()
    {
        var asm = typeof(DbSeeder).Assembly;
        var name = Array.Find(asm.GetManifestResourceNames(), n => n.EndsWith("workdesk-seed.json", StringComparison.Ordinal));
        if (name is null) return null;
        using var stream = asm.GetManifestResourceStream(name);
        if (stream is null) return null;
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }
}
