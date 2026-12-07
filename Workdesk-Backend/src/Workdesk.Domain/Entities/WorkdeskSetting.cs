using Workdesk.Domain.Common;

namespace Workdesk.Domain.Entities;

/// <summary>
/// The single settings document per organization (holidays, 2nd/4th-Saturday rule, variable-bill
/// buffer %, annual-payment lead days). One row per org, upserted in place.
/// </summary>
public class WorkdeskSetting : AuditableEntity
{
    public Guid OrganizationId { get; set; }
    public string DataJson { get; set; } = "{}";   // jsonb
}
