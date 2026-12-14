using System.Text;
using Microsoft.EntityFrameworkCore;
using PlayerEval.Core.Entities;

namespace PlayerEval.Data;

/// <summary>
/// EF Core mapping onto the schema in db/migrations. The T-SQL scripts are the source of truth
/// for SQL Server. Table and column names are snake_case to match them.
/// </summary>
public class PlayerEvalDbContext(DbContextOptions<PlayerEvalDbContext> options) : DbContext(options)
{
    public DbSet<Player> Players => Set<Player>();
    public DbSet<PlayerWeek> PlayerWeeks => Set<PlayerWeek>();
    public DbSet<PlayerSeason> PlayerSeasons => Set<PlayerSeason>();
    public DbSet<Contract> Contracts => Set<Contract>();
    public DbSet<ScoutReport> ScoutReports => Set<ScoutReport>();
    public DbSet<ScoutReportTrait> ScoutReportTraits => Set<ScoutReportTrait>();
    public DbSet<DataLoad> DataLoads => Set<DataLoad>();
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<ProjectionRun> ProjectionRuns => Set<ProjectionRun>();
    public DbSet<ProjectionMetric> ProjectionMetrics => Set<ProjectionMetric>();
    public DbSet<PlayerProjection> PlayerProjections => Set<PlayerProjection>();
    public DbSet<Board> Boards => Set<Board>();
    public DbSet<BoardTier> BoardTiers => Set<BoardTier>();
    public DbSet<BoardEntry> BoardEntries => Set<BoardEntry>();
    public DbSet<BoardEntryHistory> BoardHistory => Set<BoardEntryHistory>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Player>(e =>
        {
            e.ToTable("player");
            e.HasKey(x => x.PlayerId);
            e.Property(x => x.PlayerId).HasMaxLength(10).IsUnicode(false);
            e.Property(x => x.DisplayName).HasMaxLength(100);
            e.Property(x => x.College).HasMaxLength(200);
            e.HasMany(x => x.Seasons).WithOne(x => x.Player).HasForeignKey(x => x.PlayerId);
            e.HasMany(x => x.Weeks).WithOne().HasForeignKey(x => x.PlayerId);
            e.HasMany(x => x.Contracts).WithOne().HasForeignKey(x => x.PlayerId);
            e.HasMany(x => x.ScoutReports).WithOne(x => x.Player).HasForeignKey(x => x.PlayerId);
        });

        b.Entity<PlayerWeek>(e =>
        {
            e.ToTable("player_week");
            e.HasKey(x => new { x.PlayerId, x.Season, x.Week });
            e.Property(x => x.OffensePct).HasPrecision(5, 4);
            e.Property(x => x.DefensePct).HasPrecision(5, 4);
            e.Property(x => x.Sacks).HasPrecision(4, 1);
        });

        b.Entity<PlayerSeason>(e =>
        {
            e.ToTable("player_season");
            e.HasKey(x => new { x.PlayerId, x.Season });
            e.Property(x => x.OffensePctAvg).HasPrecision(5, 4);
            e.Property(x => x.Sacks).HasPrecision(5, 1);
        });

        b.Entity<Contract>(e =>
        {
            e.ToTable("contract");
            e.HasKey(x => x.ContractId);
            e.Property(x => x.Team).HasMaxLength(40);
            e.Property(x => x.ValueMusd).HasPrecision(9, 3);
            e.Property(x => x.ApyMusd).HasPrecision(9, 3);
            e.Property(x => x.GuaranteedMusd).HasPrecision(9, 3);
            e.Property(x => x.ApyCapPct).HasPrecision(6, 4);
        });

        b.Entity<ScoutReport>(e =>
        {
            e.ToTable("scout_report");
            e.HasKey(x => x.ScoutReportId);
            e.Property(x => x.Author).HasMaxLength(100);
            e.Property(x => x.PositionGroup).HasMaxLength(5).IsUnicode(false);
            e.Property(x => x.Projection).HasMaxLength(20).IsUnicode(false);
            e.Property(x => x.Summary).HasMaxLength(4000);
            e.HasMany(x => x.Traits).WithOne().HasForeignKey(x => x.ScoutReportId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.AuthorUserId).OnDelete(DeleteBehavior.NoAction);
        });

        b.Entity<ScoutReportTrait>(e =>
        {
            e.ToTable("scout_report_trait");
            e.HasKey(x => new { x.ScoutReportId, x.Trait });
            e.Property(x => x.Trait).HasMaxLength(40).IsUnicode(false);
        });

        b.Entity<AppUser>(e =>
        {
            e.ToTable("app_user");
            e.HasKey(x => x.UserId);
            e.HasIndex(x => x.Username).IsUnique();
            e.Property(x => x.Username).HasMaxLength(50).IsUnicode(false);
            e.Property(x => x.DisplayName).HasMaxLength(100);
            e.Property(x => x.PasswordHash).HasMaxLength(400).IsUnicode(false);
            e.Property(x => x.Role).HasMaxLength(10).IsUnicode(false);
        });

        b.Entity<ProjectionRun>(e =>
        {
            e.ToTable("projection_run");
            e.HasKey(x => x.ProjectionRunId);
            e.HasIndex(x => x.IsActive).IsUnique().HasFilter("is_active = 1");
            e.Property(x => x.Fingerprint).HasMaxLength(64).IsUnicode(false).IsFixedLength();
            e.HasMany(x => x.Metrics).WithOne().HasForeignKey(x => x.ProjectionRunId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ProjectionMetric>(e =>
        {
            e.ToTable("projection_metric");
            e.HasKey(x => new { x.ProjectionRunId, x.Metric });
        });

        b.Entity<PlayerProjection>(e =>
        {
            e.ToTable("player_projection");
            e.HasKey(x => new { x.ProjectionRunId, x.PlayerId, x.Metric });
            e.HasOne(x => x.Player).WithMany().HasForeignKey(x => x.PlayerId);
            e.HasOne<ProjectionRun>().WithMany().HasForeignKey(x => x.ProjectionRunId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Board>(e =>
        {
            e.ToTable("board");
            e.HasKey(x => x.BoardId);
            e.Property(x => x.Name).HasMaxLength(100);
            e.Property(x => x.BoardType).HasMaxLength(12).IsUnicode(false);
            e.HasIndex(x => new { x.Name, x.Season }).IsUnique();
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.CreatedByUserId).OnDelete(DeleteBehavior.NoAction);
            e.HasMany(x => x.Tiers).WithOne().HasForeignKey(x => x.BoardId).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(x => x.Entries).WithOne().HasForeignKey(x => x.BoardId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<BoardTier>(e =>
        {
            e.ToTable("board_tier");
            e.HasKey(x => x.TierId);
            e.Property(x => x.Name).HasMaxLength(50);
        });

        b.Entity<BoardEntry>(e =>
        {
            e.ToTable("board_entry");
            e.HasKey(x => x.EntryId);
            e.HasIndex(x => new { x.BoardId, x.PlayerId }).IsUnique();
            e.Property(x => x.Note).HasMaxLength(500);
            e.HasOne(x => x.Player).WithMany().HasForeignKey(x => x.PlayerId);
            e.HasOne<BoardTier>().WithMany().HasForeignKey(x => x.TierId).OnDelete(DeleteBehavior.NoAction);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.AddedByUserId).OnDelete(DeleteBehavior.NoAction);
        });

        b.Entity<BoardEntryHistory>(e =>
        {
            e.ToTable("board_entry_history");
            e.HasKey(x => x.HistoryId);
            e.Property(x => x.Action).HasMaxLength(10).IsUnicode(false);
            e.Property(x => x.FromTier).HasMaxLength(50);
            e.Property(x => x.ToTier).HasMaxLength(50);
            e.HasOne(x => x.Player).WithMany().HasForeignKey(x => x.PlayerId);
            e.HasOne(x => x.ChangedBy).WithMany().HasForeignKey(x => x.ChangedByUserId).OnDelete(DeleteBehavior.NoAction);
            e.HasOne<Board>().WithMany().HasForeignKey(x => x.BoardId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<DataLoad>(e =>
        {
            e.ToTable("data_load");
            e.HasKey(x => x.DataLoadId);
        });

        // PlayerId -> player_id, OffensePctAvg -> offense_pct_avg, and so on.
        foreach (var entity in b.Model.GetEntityTypes())
            foreach (var property in entity.GetProperties())
                property.SetColumnName(ToSnakeCase(property.Name));
    }

    public static string ToSnakeCase(string name)
    {
        var sb = new StringBuilder(name.Length + 8);
        for (var i = 0; i < name.Length; i++)
        {
            var c = name[i];
            if (char.IsUpper(c) && i > 0) sb.Append('_');
            sb.Append(char.ToLowerInvariant(c));
        }
        return sb.ToString();
    }
}
