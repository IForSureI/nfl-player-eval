using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Auth;

namespace PlayerEval.Api.Auth;

/// <summary>
/// Creates one demo user per role at startup, but only for roles whose password is set in the
/// environment (SEED_ADMIN_PASSWORD, SEED_SCOUT_PASSWORD, SEED_ANALYST_PASSWORD, SEED_COACH_PASSWORD).
/// Existing users are never changed. No password lives in the repo.
/// </summary>
public static class DemoUserSeeder
{
    public static readonly IReadOnlyList<(string Username, string DisplayName, string Role, string EnvVar)> Users =
    [
        ("admin", "Demo Admin", Roles.Admin, "SEED_ADMIN_PASSWORD"),
        ("scout", "Demo Scout", Roles.Scout, "SEED_SCOUT_PASSWORD"),
        ("analyst", "Demo Analyst", Roles.Analyst, "SEED_ANALYST_PASSWORD"),
        ("coach", "Demo Coach", Roles.Coach, "SEED_COACH_PASSWORD"),
    ];

    public static async Task SeedAsync(IServiceProvider services, IConfiguration config, ILogger logger)
    {
        using var scope = services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserService>();
        foreach (var (username, displayName, role, envVar) in Users)
        {
            var password = config[envVar];
            if (string.IsNullOrEmpty(password)) continue;
            if (await users.EnsureAsync(username, displayName, role, password, CancellationToken.None))
                logger.LogInformation("Seeded demo user {Username} ({Role})", username, role);
        }
    }
}
