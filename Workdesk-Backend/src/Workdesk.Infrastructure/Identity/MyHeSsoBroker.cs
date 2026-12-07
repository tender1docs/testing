using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;
using Workdesk.Application.Features.Auth;

namespace Workdesk.Infrastructure.Identity;

/// <summary>
/// The security-critical half of MyHE SSO: exchanges the one-time code server-to-server (with
/// Workdesk' client secret), then verifies the returned assertion with MyHE's PUBLIC keys (JWKS).
///
/// ⚠ ALGORITHM-CONFUSION GUARD: pins ValidAlgorithms = RS256 and uses RSA public keys from JWKS —
/// completely separate from Workdesk' own HS256 session tokens. Never feed a MyHE assertion through
/// the HS256 verifier, and never feed an HS256 key into this one.
/// </summary>
public class MyHeSsoBroker : IMyHeSsoBroker
{
    private readonly IHttpClientFactory _httpFactory;
    private readonly IConfiguration _config;
    private readonly IMemoryCache _cache;

    public MyHeSsoBroker(IHttpClientFactory httpFactory, IConfiguration config, IMemoryCache cache)
        => (_httpFactory, _config, _cache) = (httpFactory, config, cache);

    public async Task<MyHeIdentity> ExchangeCodeAsync(string code, CancellationToken ct = default)
    {
        var m = _config.GetSection("MyHe");
        var http = _httpFactory.CreateClient();

        var resp = await http.PostAsJsonAsync(m["TokenEndpoint"], new
        {
            code,
            clientId = m["ClientId"],
            clientSecret = m["ClientSecret"],
        }, ct);
        if (!resp.IsSuccessStatusCode)
            throw new UnauthorizedAccessException("MyHE rejected the SSO code.");
        var payload = await resp.Content.ReadFromJsonAsync<TokenResponse>(cancellationToken: ct)
            ?? throw new UnauthorizedAccessException("Empty MyHE token response.");

        var keys = await GetSigningKeysAsync(m["JwksUrl"]!, ct);
        var tvp = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = m["Issuer"],
            ValidateAudience = true,
            ValidAudience = m["Audience"],
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(1),
            ValidateIssuerSigningKey = true,
            IssuerSigningKeys = keys,
            ValidAlgorithms = new[] { SecurityAlgorithms.RsaSha256 },
        };

        var handler = new JwtSecurityTokenHandler { MapInboundClaims = false };
        ClaimsPrincipal principal;
        SecurityToken validated;
        try
        {
            principal = handler.ValidateToken(payload.Assertion, tvp, out validated);
        }
        catch (SecurityTokenException ex)
        {
            throw new UnauthorizedAccessException("Invalid MyHE assertion.", ex);
        }

        var jwt = (JwtSecurityToken)validated;
        var jti = principal.FindFirstValue(JwtRegisteredClaimNames.Jti);
        if (!string.IsNullOrEmpty(jti))
        {
            var cacheKey = $"myhe-jti:{jti}";
            if (_cache.TryGetValue(cacheKey, out _))
                throw new UnauthorizedAccessException("This MyHE assertion has already been used.");
            _cache.Set(cacheKey, true, jwt.ValidTo.AddMinutes(1) - DateTime.UtcNow);
        }

        var sub = principal.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? "";
        var email = principal.FindFirstValue(JwtRegisteredClaimNames.Email);
        var name = principal.FindFirstValue("name") ?? email ?? sub;
        var role = principal.FindFirstValue("role") ?? "Viewer";
        return new MyHeIdentity(sub, email, name, role);
    }

    private async Task<IList<SecurityKey>> GetSigningKeysAsync(string jwksUrl, CancellationToken ct)
    {
        if (_cache.TryGetValue("myhe-jwks", out IList<SecurityKey>? cached) && cached is not null)
            return cached;

        var http = _httpFactory.CreateClient();
        var json = await http.GetStringAsync(jwksUrl, ct);
        var keys = new JsonWebKeySet(json).GetSigningKeys();
        _cache.Set("myhe-jwks", keys, TimeSpan.FromMinutes(10));
        return keys;
    }

    private sealed class TokenResponse
    {
        // MyHE's API serializes camelCase by default (ASP.NET Core's standard controller JSON options).
        [JsonPropertyName("assertion")] public string Assertion { get; set; } = "";
    }
}
