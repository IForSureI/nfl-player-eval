using System.Data.Common;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using PlayerEval.Data;

namespace PlayerEval.Api.Tests.Infrastructure;

/// <summary>
/// Where the tests run. If TEST_SQLSERVER holds a SQL Server connection string, each fixture creates a
/// throwaway database and applies the real db/migrations scripts, so the EF model is checked against the
/// production schema. Otherwise the tests use SQLite in memory with a schema built from the EF model.
/// </summary>
public sealed partial class TestDatabase : IDisposable
{
    public static string? SqlServerMaster =>
        Environment.GetEnvironmentVariable("TEST_SQLSERVER") is { Length: > 0 } cs && !string.IsNullOrWhiteSpace(cs) ? cs : null;
    public static string ProviderName => SqlServerMaster is null ? "SQLite (in-memory)" : "SQL Server";

    private readonly SqliteConnection? _sqlite;
    private readonly string? _sqlServerDb;

    public TestDatabase()
    {
        if (SqlServerMaster is null)
        {
            _sqlite = new SqliteConnection("DataSource=:memory:");
            _sqlite.Open();
            using var db = new PlayerEvalDbContext(Configure(new DbContextOptionsBuilder<PlayerEvalDbContext>()).Options);
            db.Database.EnsureCreated();
            return;
        }

        _sqlServerDb = $"PlayerEvalTest_{Guid.NewGuid():N}";
        using (var conn = new SqlConnection(SqlServerMaster))
        {
            conn.Open();
            Execute(conn, $"CREATE DATABASE [{_sqlServerDb}]");
        }
        using (var conn = new SqlConnection(ConnectionString))
        {
            conn.Open();
            foreach (var script in Directory.GetFiles(MigrationsDir(), "V*.sql").Order())
                foreach (var batch in GoSeparator().Split(File.ReadAllText(script)).Where(b => !string.IsNullOrWhiteSpace(b)))
                    Execute(conn, batch);
        }
    }

    private string ConnectionString =>
        new SqlConnectionStringBuilder(SqlServerMaster) { InitialCatalog = _sqlServerDb }.ConnectionString;

    public DbContextOptionsBuilder Configure(DbContextOptionsBuilder builder) =>
        _sqlite is not null ? builder.UseSqlite(_sqlite) : builder.UseSqlServer(ConnectionString);

    public DbContextOptionsBuilder<PlayerEvalDbContext> Configure(DbContextOptionsBuilder<PlayerEvalDbContext> builder)
    {
        Configure((DbContextOptionsBuilder)builder);
        return builder;
    }

    private bool _disposed;

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        _sqlite?.Dispose();
        if (_sqlServerDb is null) return;
        SqlConnection.ClearAllPools();
        using var conn = new SqlConnection(SqlServerMaster);
        conn.Open();
        Execute(conn, $"ALTER DATABASE [{_sqlServerDb}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{_sqlServerDb}]");
    }

    private static void Execute(DbConnection conn, string sql)
    {
        using var cmd = conn.CreateCommand();
        cmd.CommandText = sql;
        cmd.ExecuteNonQuery();
    }

    private static string MigrationsDir()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !Directory.Exists(Path.Combine(dir.FullName, "db", "migrations")))
            dir = dir.Parent;
        return dir is null
            ? throw new DirectoryNotFoundException("db/migrations not found above the test output folder")
            : Path.Combine(dir.FullName, "db", "migrations");
    }

    [GeneratedRegex(@"^\s*GO\s*$", RegexOptions.IgnoreCase | RegexOptions.Multiline)]
    private static partial Regex GoSeparator();
}
