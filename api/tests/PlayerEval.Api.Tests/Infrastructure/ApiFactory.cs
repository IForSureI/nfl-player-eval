using System.Net.Http.Headers;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using PlayerEval.Api.Auth;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Entities;
using PlayerEval.Data;

namespace PlayerEval.Api.Tests.Infrastructure;

public sealed class FixedClock(DateTimeOffset now) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => now;
}

/// <summary>Hosts the real API in memory against a seeded test database.</summary>
public class ApiFactory : WebApplicationFactory<Program>
{
    public static readonly DateTimeOffset Now = new(2026, 12, 13, 15, 0, 0, TimeSpan.Zero);
    /// <summary>Test-only signing key. Real keys come from the environment.</summary>
    public const string TestSigningKey = "test-signing-key-for-xunit-only-0123456789abcdef";
    private readonly TestDatabase _database = new();

    protected virtual int LoginAttemptsPerMinute => 1000;
    protected virtual bool GuestEnabled => false;

    public ApiFactory()
    {
        using var db = CreateDbContext();
        TestData.Seed(db, new PasswordHasher<AppUser>());
    }

    public PlayerEvalDbContext CreateDbContext() =>
        new(_database.Configure(new DbContextOptionsBuilder<PlayerEvalDbContext>()).Options);

    /// <summary>An HttpClient signed in as one of the seeded users (see TestData.Users).</summary>
    public HttpClient CreateClientAs(string username)
    {
        var client = CreateClient();
        using var scope = Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserService>();
        var user = users.ListAsync(CancellationToken.None).GetAwaiter().GetResult().Single(u => u.Username == username);
        var token = scope.ServiceProvider.GetRequiredService<TokenService>().Issue(user).Token;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("Jwt:SigningKey", TestSigningKey);
        builder.UseSetting("Auth:LoginAttemptsPerMinute", LoginAttemptsPerMinute.ToString());
        builder.UseSetting("Guest:Enabled", GuestEnabled.ToString());
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<DbContextOptions<PlayerEvalDbContext>>();
            // EF Core 9+ also keeps the app's provider setup here; drop it so only the test provider is registered.
            services.RemoveAll<Microsoft.EntityFrameworkCore.Infrastructure.IDbContextOptionsConfiguration<PlayerEvalDbContext>>();
            services.AddDbContext<PlayerEvalDbContext>(o => _database.Configure(o));
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(new FixedClock(Now));
        });
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing) _database.Dispose();
    }
}

/// <summary>Same API with a low login limit, to test the rate limiter.</summary>
public sealed class RateLimitedApiFactory : ApiFactory
{
    protected override int LoginAttemptsPerMinute => 3;
}
