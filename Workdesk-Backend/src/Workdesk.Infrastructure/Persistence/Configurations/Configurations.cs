using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Workdesk.Domain.Entities;

namespace Workdesk.Infrastructure.Persistence.Configurations;

public class OrganizationConfig : IEntityTypeConfiguration<Organization>
{
    public void Configure(EntityTypeBuilder<Organization> b)
    {
        b.ToTable("organizations");
        b.Property(x => x.Name).HasMaxLength(200).IsRequired();
        b.HasIndex(x => x.Slug).IsUnique();
        b.HasQueryFilter(x => !x.IsDeleted);
    }
}

public class UserConfig : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> b)
    {
        b.ToTable("users");
        b.Property(x => x.Email).HasMaxLength(256).IsRequired();
        b.HasIndex(x => x.Email).IsUnique();
        b.HasIndex(x => x.GoogleId);
        b.Property(x => x.FullName).HasMaxLength(120).IsRequired();
        b.Property(x => x.Initials).HasMaxLength(4).IsRequired();
        b.HasOne(x => x.Organization).WithMany(o => o.Users)
            .HasForeignKey(x => x.OrganizationId).OnDelete(DeleteBehavior.Cascade);
        b.HasQueryFilter(x => !x.IsDeleted);
    }
}

public class RefreshTokenConfig : IEntityTypeConfiguration<RefreshToken>
{
    public void Configure(EntityTypeBuilder<RefreshToken> b)
    {
        b.ToTable("refresh_tokens");
        b.Property(x => x.Token).HasMaxLength(256).IsRequired();
        b.HasIndex(x => x.Token).IsUnique();
        b.HasOne(x => x.User).WithMany(u => u.RefreshTokens)
            .HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        b.Ignore(x => x.IsActive);
    }
}

public class AuditLogConfig : IEntityTypeConfiguration<AuditLog>
{
    public void Configure(EntityTypeBuilder<AuditLog> b)
    {
        b.ToTable("audit_logs");
        b.Property(x => x.EntityType).HasMaxLength(100).IsRequired();
        b.Property(x => x.DetailsJson).HasColumnType("jsonb");
        b.HasIndex(x => new { x.OrganizationId, x.CreatedAt });
    }
}

public class WorkdeskItemConfig : IEntityTypeConfiguration<WorkdeskItem>
{
    public void Configure(EntityTypeBuilder<WorkdeskItem> b)
    {
        b.ToTable("workdesk_items");
        b.Property(x => x.DataJson).HasColumnType("jsonb").IsRequired();
        b.HasIndex(x => x.OrganizationId);
        b.HasQueryFilter(x => !x.IsDeleted);   // soft-deleted entries drop out of every read
    }
}

public class WorkdeskLogConfig : IEntityTypeConfiguration<WorkdeskLog>
{
    public void Configure(EntityTypeBuilder<WorkdeskLog> b)
    {
        b.ToTable("workdesk_logs");
        b.Property(x => x.DataJson).HasColumnType("jsonb").IsRequired();
        b.HasIndex(x => x.OrganizationId);
        b.HasQueryFilter(x => !x.IsDeleted);   // soft-deleted entries drop out of every read
    }
}

public class WorkdeskSettingConfig : IEntityTypeConfiguration<WorkdeskSetting>
{
    public void Configure(EntityTypeBuilder<WorkdeskSetting> b)
    {
        b.ToTable("workdesk_settings");
        b.Property(x => x.DataJson).HasColumnType("jsonb").IsRequired();
        b.HasIndex(x => x.OrganizationId).IsUnique();
        // Optimistic concurrency on the one shared row (all banks + statement balances): a save that
        // started from a stale copy gets a 409 instead of silently clobbering the other editor's change.
        // Maps Postgres' xmin system column — no schema migration needed. The helper is deprecated in
        // favour of IsRowVersion(), but that generic path would make EF try to create the reserved xmin
        // column; this helper is the Npgsql-sanctioned mapping, so keep it and silence just this warning.
#pragma warning disable CS0618
        b.UseXminAsConcurrencyToken();
#pragma warning restore CS0618
    }
}
