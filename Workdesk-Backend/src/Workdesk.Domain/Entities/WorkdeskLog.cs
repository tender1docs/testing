using Workdesk.Domain.Common;

namespace Workdesk.Domain.Entities;

/// <summary>
/// One register entry — a payment made, a receipt received, a task completion or a one-off daily note.
/// Document-shaped, same reasoning as <see cref="WorkdeskItem"/>: the browser owns the logic, the server
/// just stores and lists the JSON, scoped to the organization.
/// </summary>
public class WorkdeskLog : AuditableEntity
{
    public Guid OrganizationId { get; set; }
    public string DataJson { get; set; } = "{}";   // jsonb
}
