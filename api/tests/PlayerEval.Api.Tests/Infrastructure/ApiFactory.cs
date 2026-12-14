using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using PlayerEval.Data;

namespace PlayerEval.Api.Tests.Infrastructure;

public sealed class FixedClock(DateTimeOffset now) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => now;
}

/// <summary>Hosts the real API in memory against a seeded test database.</summary>
public sealed class ApiFactory : WebApplicationFactory<Program>
{
    public static readonly DateTimeOffset Now = new(2026, 12, 13, 15, 0, 0, TimeSpan.Zero);
    private readonly TestDatabase _database = new();

    public ApiFactory()
    {
        using var db = CreateDbContext();
        TestData.Seed(db);
    }

    public PlayerEvalDbContext CreateDbContext() =>
        new(_database.Configure(new DbContextOptionsBuilder<PlayerEvalDbContext>()).Options);

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<DbContextOptions<PlayerEvalDbContext>>();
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
