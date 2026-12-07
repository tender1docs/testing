using Workdesk.Domain.Common;

namespace Workdesk.Domain.Entities;

/// <summary>
/// One schedule-master entry (a payment, a receipt or a follow-up task). The whole business shape —
/// category, firm, due day, meta answers, etc. — lives as a JSON document in <see cref="DataJson"/>,
/// because it is genuinely document-shaped (per-category meta keys) and the server never queries into
/// it: all the money logic runs in the browser, exactly as in the original single-file app. Scoped to
/// an organization so the accounts team shares one schedule.
/// ponytail: jsonb document, not 40 typed columns — add a typed column only if the DB ever needs to filter on one.
/// </summary>
public class WorkdeskItem : AuditableEntity
{
    public Guid OrganizationId { get; set; }
    public string DataJson { get; set; } = "{}";   // jsonb
}
