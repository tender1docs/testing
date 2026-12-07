using MediatR;
using Microsoft.EntityFrameworkCore;
using Workdesk.Application.Common.Exceptions;
using Workdesk.Application.Common.Interfaces;

namespace Workdesk.Application.Features.Auth;

public record GetCurrentUserQuery : IRequest<UserDto>;

public class GetCurrentUserHandler : IRequestHandler<GetCurrentUserQuery, UserDto>
{
    private readonly IAppDbContext _db;
    private readonly ICurrentUser _current;
    public GetCurrentUserHandler(IAppDbContext db, ICurrentUser current) => (_db, _current) = (db, current);

    public async Task<UserDto> Handle(GetCurrentUserQuery q, CancellationToken ct)
    {
        var user = await _db.Users.Include(u => u.Organization)
            .FirstOrDefaultAsync(u => u.Id == _current.UserId, ct)
            ?? throw new NotFoundException("User", _current.UserId ?? Guid.Empty);

        return UserDto.From(user, user.Organization.Name, user.Organization.DemoMode);
    }
}
