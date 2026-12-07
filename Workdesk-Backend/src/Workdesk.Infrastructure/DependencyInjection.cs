using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using Workdesk.Application.Common.Interfaces;
using Workdesk.Infrastructure.Identity;
using Workdesk.Infrastructure.Persistence;
using Workdesk.Infrastructure.Services;

namespace Workdesk.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services, IConfiguration config)
    {
        // ---- Persistence -------------------------------------------------
        services.AddScoped<AuditableEntityInterceptor>();

        var connectionString = config.GetConnectionString("Default")
            ?? throw new InvalidOperationException("ConnectionStrings:Default is not configured.");

        services.AddDbContext<AppDbContext>((sp, options) =>
        {
            options.UseNpgsql(connectionString, npgsql =>
                npgsql.MigrationsAssembly(typeof(AppDbContext).Assembly.FullName));
            options.AddInterceptors(sp.GetRequiredService<AuditableEntityInterceptor>());
        });

        services.AddScoped<IAppDbContext>(sp => sp.GetRequiredService<AppDbContext>());

        // ---- Identity / cross-cutting services ---------------------------
        services.AddHttpContextAccessor();
        services.AddHttpClient();

        services.AddScoped<ICurrentUser, CurrentUser>();
        services.AddSingleton<IDateTime, DateTimeService>();
        services.AddScoped<IJwtTokenService, JwtTokenService>();
        services.AddScoped<IAuditLogger, AuditLogger>();

        // ---- MyHE SSO (the only way in) ----------------------------------
        services.AddMemoryCache();
        services.AddScoped<Workdesk.Application.Features.Auth.IMyHeSsoBroker, MyHeSsoBroker>();

        // ---- Startup seeder ----------------------------------------------
        services.AddScoped<DbSeeder>();

        // ---- AuthN (JWT bearer, HS256 — Workdesk's own session tokens) ---
        var jwt = config.GetSection("Jwt");
        var secret = jwt["Secret"];
        if (string.IsNullOrWhiteSpace(secret))
            throw new InvalidOperationException("Jwt:Secret is not configured.");

        services.AddAuthentication(options =>
        {
            options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
            options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
        })
        .AddJwtBearer(options =>
        {
            options.MapInboundClaims = false;
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = !string.IsNullOrWhiteSpace(jwt["Issuer"]),
                ValidIssuer = jwt["Issuer"],
                ValidateAudience = !string.IsNullOrWhiteSpace(jwt["Audience"]),
                ValidAudience = jwt["Audience"],
                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,
                ValidAlgorithms = new[] { "HS256" },
                IssuerSigningKey = new SymmetricSecurityKey(
                    System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(secret))),
                ClockSkew = TimeSpan.FromMinutes(1),
                RoleClaimType = System.Security.Claims.ClaimTypes.Role,
                NameClaimType = System.Security.Claims.ClaimTypes.Name,
            };
            options.Events = new JwtBearerEvents
            {
                // Re-check the live user on every request so a deactivated/deleted user's still-valid access
                // token stops working immediately, and a role changed in MyHE takes effect on the next request.
                OnTokenValidated = async ctx =>
                {
                    if (!Guid.TryParse(ctx.Principal?.FindFirst("sub")?.Value, out var userId))
                    {
                        ctx.Fail("Invalid token subject.");
                        return;
                    }
                    var db = ctx.HttpContext.RequestServices.GetRequiredService<IAppDbContext>();
                    var row = await db.Users.Where(u => u.Id == userId)
                        .Select(u => new { u.IsActive, u.Role })
                        .FirstOrDefaultAsync(ctx.HttpContext.RequestAborted);
                    if (row is null || !row.IsActive)
                    {
                        ctx.Fail("Account is disabled or no longer exists.");
                        return;
                    }
                    var identity = (System.Security.Claims.ClaimsIdentity)ctx.Principal!.Identity!;
                    var tokenRole = identity.FindFirst(System.Security.Claims.ClaimTypes.Role);
                    var liveRole = row.Role.ToString();
                    if (tokenRole?.Value != liveRole)
                    {
                        if (tokenRole is not null) identity.TryRemoveClaim(tokenRole);
                        identity.AddClaim(new System.Security.Claims.Claim(System.Security.Claims.ClaimTypes.Role, liveRole));
                    }
                },
            };
        });

        services.AddAuthorization();

        return services;
    }
}
