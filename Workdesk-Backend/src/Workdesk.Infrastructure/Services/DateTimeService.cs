using Workdesk.Application.Common.Interfaces;

namespace Workdesk.Infrastructure.Services;

public class DateTimeService : IDateTime
{
    public DateTimeOffset UtcNow => DateTimeOffset.UtcNow;
}
