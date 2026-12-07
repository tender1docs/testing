using Workdesk.Domain.Common;

namespace Workdesk.Domain.Entities;

public class Organization : AuditableEntity
{
    public string Name { get; set; } = default!;
    public string Slug { get; set; } = default!;
    public bool DemoMode { get; set; } = false;

    public ICollection<User> Users { get; set; } = new List<User>();
}
