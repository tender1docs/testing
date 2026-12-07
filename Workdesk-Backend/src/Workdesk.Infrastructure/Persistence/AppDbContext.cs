using Microsoft.EntityFrameworkCore;
using Workdesk.Application.Common.Interfaces;
using Workdesk.Domain.Entities;

namespace Workdesk.Infrastructure.Persistence;

public class AppDbContext : DbContext, IAppDbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<Organization> Organizations => Set<Organization>();
    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<WorkdeskItem> WorkdeskItems => Set<WorkdeskItem>();
    public DbSet<WorkdeskLog> WorkdeskLogs => Set<WorkdeskLog>();
    public DbSet<WorkdeskSetting> WorkdeskSettings => Set<WorkdeskSetting>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        builder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
        base.OnModelCreating(builder);
    }
}
