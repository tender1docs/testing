using Microsoft.AspNetCore.Mvc;
using Workdesk.Application.Common.Interfaces;
using Workdesk.Api.Services;

namespace Workdesk.Api.Controllers;

/// <summary>
/// Contact Master bridge. Suggest-as-you-type reads the daily in-memory cache (<see cref="ContactCache"/>),
/// falling back to a live MyHE call before the first sync. Admin can see sync status and force a refresh.
/// The sync key never reaches the browser — it lives only in this process's config
/// (env MyHe__ContactSyncKey, minted via MyHE Admin → Apps → paydesk → Enable sync).
/// </summary>
[Route("api/contacts")]
public class ContactsController : ApiControllerBase
{
    private readonly ContactCache _cache;
    private readonly ICurrentUser _me;
    public ContactsController(ContactCache cache, ICurrentUser me) => (_cache, _me) = (cache, me);

    /// <summary>Autocomplete — cached results, or an empty list if nothing matches / MyHE is
    /// unreachable. Never an error the picker has to handle specially.</summary>
    [HttpGet("suggest")]
    public async Task<IActionResult> Suggest([FromQuery] string? q, [FromQuery] int max = 10, CancellationToken ct = default)
        => Ok(await _cache.SuggestAsync(q ?? "", max, ct));

    /// <summary>Sync status for the Admin panel.</summary>
    [HttpGet("sync/status")]
    public IActionResult Status() => Ok(new
    {
        configured = _cache.Configured,
        count = _cache.Count,
        syncing = _cache.Syncing,
        lastSynced = _cache.LastSynced,
        lastError = _cache.LastError,
    });

    /// <summary>Admin-only "Sync now". Waits for the pull so the returned status is fresh.</summary>
    [HttpPost("sync")]
    public async Task<IActionResult> SyncNow(CancellationToken ct)
    {
        if (_me.Role != "Admin") return Forbid();
        await _cache.SyncAsync(ct);
        return Status();
    }
}
