using Workdesk.Domain.Entities;

namespace Workdesk.Application.Features.Auth;

public record AuthResultDto(
    string AccessToken,
    DateTimeOffset AccessTokenExpiresAt,
    string RefreshToken,
    UserDto User);

/// <summary>The client-facing user payload. The role (Admin / Uploader / Approver / Viewer) comes from
/// MyHE and is the single source of truth the frontend gates its edit controls on.</summary>
public record UserDto(Guid Id, string Email, string FullName, string Initials, string Role,
    Guid OrganizationId, string OrganizationName, bool DemoMode)
{
    public static UserDto From(User user, string organizationName, bool demoMode) =>
        new(user.Id, user.Email, user.FullName, user.Initials, user.Role.ToString(),
            user.OrganizationId, organizationName, demoMode);
}
