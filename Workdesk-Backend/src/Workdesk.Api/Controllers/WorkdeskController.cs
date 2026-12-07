using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Mvc;
using Workdesk.Application.Features.Audit;
using Workdesk.Application.Features.Workdesk;

namespace Workdesk.Api.Controllers;

/// <summary>
/// The payment desk's data: one GET to load the whole schedule + register + settings, then thin CRUD
/// for schedule entries (items), register entries (logs) and the settings document. All the money logic
/// runs in the browser; this controller just stores and lists the JSON documents, scoped to the caller's
/// organization. Writes are allowed for Admin/Uploader (enforced in the handlers); Viewer/Approver read.
/// </summary>
[Route("api/workdesk")]
public class WorkdeskController : ApiControllerBase
{
    public record DocBody(JsonNode? Data);
    /// <summary>Settings save carries the concurrency version the client last loaded (xmin) so a stale
    /// save is rejected with 409 instead of clobbering another editor.</summary>
    public record SettingsBody(JsonNode? Data, string? Version);

    /// <summary>Load the entire desk in one shot (items, logs, settings).</summary>
    [HttpGet("data")]
    public async Task<ActionResult<WorkdeskDataDto>> Data(CancellationToken ct)
        => Ok(await Mediator.Send(new GetWorkdeskDataQuery(), ct));

    // ---- Schedule entries (items) ----
    [HttpPost("items")]
    public async Task<ActionResult<WorkdeskDocDto>> CreateItem([FromBody] DocBody body, CancellationToken ct)
        => Ok(await Mediator.Send(new UpsertWorkdeskItemCommand(null, body.Data), ct));

    [HttpPut("items/{id:guid}")]
    public async Task<ActionResult<WorkdeskDocDto>> UpdateItem(Guid id, [FromBody] DocBody body, CancellationToken ct)
        => Ok(await Mediator.Send(new UpsertWorkdeskItemCommand(id, body.Data), ct));

    [HttpDelete("items/{id:guid}")]
    public async Task<IActionResult> DeleteItem(Guid id, CancellationToken ct)
    {
        await Mediator.Send(new DeleteWorkdeskItemCommand(id), ct);
        return NoContent();
    }

    // ---- Register entries (logs) ----
    [HttpPost("logs")]
    public async Task<ActionResult<WorkdeskDocDto>> CreateLog([FromBody] DocBody body, CancellationToken ct)
        => Ok(await Mediator.Send(new UpsertWorkdeskLogCommand(null, body.Data), ct));

    [HttpPut("logs/{id:guid}")]
    public async Task<ActionResult<WorkdeskDocDto>> UpdateLog(Guid id, [FromBody] DocBody body, CancellationToken ct)
        => Ok(await Mediator.Send(new UpsertWorkdeskLogCommand(id, body.Data), ct));

    [HttpDelete("logs/{id:guid}")]
    public async Task<IActionResult> DeleteLog(Guid id, CancellationToken ct)
    {
        await Mediator.Send(new DeleteWorkdeskLogCommand(id), ct);
        return NoContent();
    }

    // ---- Settings (single document) ----
    [HttpPut("settings")]
    public async Task<ActionResult<SettingsResultDto>> PutSettings([FromBody] SettingsBody body, CancellationToken ct)
        => Ok(await Mediator.Send(new PutWorkdeskSettingsCommand(body.Data, body.Version), ct));

    // ---- Audit trail (Admin-only) ----
    [HttpGet("audit")]
    public async Task<ActionResult<IReadOnlyList<AuditLogEntryDto>>> Audit(
        [FromQuery] int take = 200, [FromQuery] string? entityType = null, CancellationToken ct = default)
        => Ok(await Mediator.Send(new GetAuditLogQuery(take, entityType), ct));
}
