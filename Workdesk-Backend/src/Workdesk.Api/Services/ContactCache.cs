using System.Text.Json;

namespace Workdesk.Api.Services;

/// <summary>
/// In-memory daily cache of MyHE's Contact Master. The daily refresher (below) pulls the full party
/// list once a day; suggest-as-you-type then filters the cache locally instead of hitting MyHE on
/// every keystroke. Before the first sync completes (or if a sync fails) the cache is empty and
/// suggest falls back to a single live proxy call, so autocomplete keeps working. Admin can force a
/// refresh from the PayDesk Admin page ("Sync now"). The sync key never leaves this process.
/// </summary>
public sealed class ContactCache
{
    private readonly IHttpClientFactory _httpFactory;
    private readonly IConfiguration _config;
    private volatile IReadOnlyList<ContactRow> _rows = Array.Empty<ContactRow>();
    private int _syncing; // 0/1 guard so two triggers don't overlap

    public ContactCache(IHttpClientFactory httpFactory, IConfiguration config)
        => (_httpFactory, _config) = (httpFactory, config);

    public DateTimeOffset? LastSynced { get; private set; }
    public string? LastError { get; private set; }
    public bool Syncing => _syncing == 1;
    public int Count => _rows.Count;
    public bool Configured => !string.IsNullOrEmpty(_config.GetSection("MyHe")["ContactSyncKey"]);

    /// <summary>Autocomplete. Uses the cache when populated; otherwise one live proxy call so
    /// typing still works before the first daily sync lands.</summary>
    public async Task<IReadOnlyList<ContactRow>> SuggestAsync(string q, int max, CancellationToken ct)
    {
        var rows = _rows;
        // Blank query → the whole cached list (ordered, capped), so the party picker can be
        // populated once and shown as a solid dropdown rather than flickering per keystroke.
        if (string.IsNullOrWhiteSpace(q))
            return rows.Count == 0
                ? Array.Empty<ContactRow>()
                : rows.OrderBy(r => r.Name, StringComparer.OrdinalIgnoreCase).Take(max).ToList();
        if (rows.Count == 0)
            return await FetchAsync(q, max, ct) ?? Array.Empty<ContactRow>();

        var s = q.Trim().ToLowerInvariant();
        return rows.Where(r => Match(r, s)).Take(max).ToList();
    }

    private static bool Match(ContactRow r, string s) =>
        (r.Name?.ToLowerInvariant().Contains(s) ?? false)
        || (r.OwnerName?.ToLowerInvariant().Contains(s) ?? false)
        || (r.Phone1?.Contains(s) ?? false)
        || (r.Email?.ToLowerInvariant().Contains(s) ?? false)
        || (r.Gstin?.ToLowerInvariant().Contains(s) ?? false);

    /// <summary>Pull the whole Contact Master into memory. Safe to call concurrently — overlapping
    /// calls no-op. Records LastSynced/LastError either way.</summary>
    public async Task SyncAsync(CancellationToken ct)
    {
        if (Interlocked.Exchange(ref _syncing, 1) == 1) return;
        try
        {
            var all = await FetchAsync(q: null, max: 5000, ct);
            if (all is not null)
            {
                _rows = all;
                LastSynced = DateTimeOffset.UtcNow;
                LastError = null;
            }
        }
        finally { Interlocked.Exchange(ref _syncing, 0); }
    }

    /// <summary>One call to MyHE's integration suggest. Returns null (and sets LastError) on any
    /// failure so callers can distinguish "no results" from "couldn't reach MyHE".</summary>
    private async Task<IReadOnlyList<ContactRow>?> FetchAsync(string? q, int max, CancellationToken ct)
    {
        var m = _config.GetSection("MyHe");
        var key = m["ContactSyncKey"];
        if (string.IsNullOrEmpty(key)) { LastError = "Sync key not configured"; return null; }

        try
        {
            var baseUrl = new Uri(m["TokenEndpoint"]!).GetLeftPart(UriPartial.Authority);
            var http = _httpFactory.CreateClient();
            http.DefaultRequestHeaders.Add("X-MyHe-Sync-Key", key);
            var url = $"{baseUrl}/api/integrations/contacts/suggest?q={Uri.EscapeDataString(q ?? "")}&max={max}";
            var resp = await http.GetAsync(url, ct);
            if (!resp.IsSuccessStatusCode) { LastError = $"MyHE returned {(int)resp.StatusCode}"; return null; }
            var json = await resp.Content.ReadAsStringAsync(ct);
            return JsonSerializer.Deserialize<List<ContactRow>>(json,
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true }) ?? new List<ContactRow>();
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LastError = ex.Message;
            return null;
        }
    }
}

public record ContactRow(string? Name, string? OwnerName, string? Phone1, string? Email, string? Gstin);

/// <summary>Syncs the cache ~10s after start, then once a day.</summary>
public sealed class ContactCacheRefresher : BackgroundService
{
    private readonly ContactCache _cache;
    public ContactCacheRefresher(ContactCache cache) => _cache = cache;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try { await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken); } catch { return; }
        while (!stoppingToken.IsCancellationRequested)
        {
            await _cache.SyncAsync(stoppingToken);
            try { await Task.Delay(TimeSpan.FromHours(24), stoppingToken); }
            catch { break; }
        }
    }
}
