using Microsoft.AspNetCore.Identity;
using PlayerEval.Core.Auth;
using PlayerEval.Core.Entities;
using PlayerEval.Data;

namespace PlayerEval.Api.Tests.Infrastructure;

/// <summary>
/// Small fictional data set with known answers. Real nflverse data is checked by the ETL reconciliation,
/// not here, so these tests stay fast and deterministic.
/// </summary>
public static class TestData
{
    public const string ReceiverA = "00-0000001"; // high volume, high efficiency WR
    public const string ReceiverB = "00-0000002"; // high volume, lower efficiency WR
    public const string ReceiverC = "00-0000003"; // low volume WR, below the default 50-target floor
    public const string Back = "00-0000004";      // RB with four seasons and contracts
    public const string Passer = "00-0000005";    // QB
    public const string Underscore = "00-0000006"; // name contains a LIKE wildcard character

    /// <summary>Fictional test accounts. The password is a test fixture, not a deployment secret.</summary>
    public const string Password = "correct-horse-battery-staple";
    public static readonly (string Username, string DisplayName, string Role, bool Active)[] Users =
    [
        ("admin", "Test Admin", Roles.Admin, true),
        ("scout", "Test Scout", Roles.Scout, true),
        ("scout2", "Second Scout", Roles.Scout, true),
        ("analyst", "Test Analyst", Roles.Analyst, true),
        ("coach", "Test Coach", Roles.Coach, true),
        ("retired", "Retired Scout", Roles.Scout, false),
    ];

    public static void Seed(PlayerEvalDbContext db, IPasswordHasher<AppUser> hasher)
    {
        foreach (var (username, name, role, active) in Users)
        {
            var user = new AppUser { Username = username, DisplayName = name, Role = role, IsActive = active, CreatedAtUtc = new DateTime(2026, 1, 1) };
            user.PasswordHash = hasher.HashPassword(user, Password);
            db.Users.Add(user);
        }

        db.Players.AddRange(
            P(ReceiverA, "Avery Flanker", "WR", "IND", new DateOnly(2000, 6, 1)),
            P(ReceiverB, "Blake Slot", "WR", "HOU", new DateOnly(1998, 12, 14)),
            P(ReceiverC, "Casey Reserve", "WR", "IND", null),
            P(Back, "Dana Runner", "RB", "IND", new DateOnly(1999, 1, 19)),
            P(Passer, "Eli Passer", "QB", "TEN", new DateOnly(1996, 3, 3)),
            P(Underscore, "Frankie O_Neil", "TE", "JAX", new DateOnly(2001, 1, 1)));

        db.PlayerSeasons.AddRange(
            Wr(ReceiverA, 2025, "IND", targets: 120, epa: 60.0, airYards: 1200, yards: 1300),
            Wr(ReceiverB, 2025, "HOU", targets: 140, epa: 28.0, airYards: 1400, yards: 1200),
            Wr(ReceiverC, 2025, "IND", targets: 20, epa: 15.0, airYards: 150, yards: 250),
            Rb(Back, 2022, carries: 190, epa: -5.0),
            Rb(Back, 2023, carries: 200, epa: 2.0),
            Rb(Back, 2024, carries: 250, epa: 10.0),
            Rb(Back, 2025, carries: 300, epa: 21.0),
            new PlayerSeason
            {
                PlayerId = Passer, Season = 2025, Team = "TEN", Games = 17, OffenseSnaps = 1050, OffensePctAvg = 1.0m,
                Attempts = 550, Completions = 360, PassingYards = 4000, PassingTds = 28, Interceptions = 9,
                SacksSuffered = 30, PassingEpa = 87.0,
            });

        for (byte w = 1; w <= 3; w++)
            db.PlayerWeeks.Add(new PlayerWeek
            {
                PlayerId = Back, Season = 2025, Week = w, Team = "IND", Opponent = "HOU",
                OffenseSnaps = (short)(50 + w), OffensePct = 0.75m, Carries = (short)(15 + w), Targets = 2,
                RushingEpa = w - 1.5, ReceivingEpa = 0.5,
            });
        db.PlayerWeeks.Add(new PlayerWeek { PlayerId = Back, Season = 2024, Week = 1, Team = "IND", Carries = 10 });

        db.Contracts.AddRange(
            new Contract { PlayerId = Back, Team = "Colts", YearSigned = 2023, Years = 3, ValueMusd = 42m, ApyMusd = 14m, GuaranteedMusd = 19.348m, ApyCapPct = 0.062m, IsActive = false },
            new Contract { PlayerId = Back, Team = "Colts", YearSigned = 2026, Years = 2, ValueMusd = 44m, ApyMusd = 22m, GuaranteedMusd = 23m, ApyCapPct = 0.073m, IsActive = true });

        // Two projection runs. Run 1 is active. Carry share deliberately does not beat its baseline.
        db.ProjectionRuns.AddRange(
            new ProjectionRun
            {
                ModelName = "ridge-v1", Fingerprint = new string('a', 64), TargetSeason = 2026, TrainPairs = "2023->2024", ValidationPair = "2024->2025",
                CreatedAtUtc = new DateTime(2026, 12, 1), IsActive = true,
                Metrics =
                [
                    new ProjectionMetric { Metric = "target_share", NTrain = 300, NValidation = 290, ModelMae = 0.028, BaselineMae = 0.030, BandLow = -0.05, BandHigh = 0.04, BandCoverage = 0.8 },
                    new ProjectionMetric { Metric = "carry_share", NTrain = 90, NValidation = 85, ModelMae = 0.091, BaselineMae = 0.088, BandLow = -0.13, BandHigh = 0.13, BandCoverage = 0.79 },
                    new ProjectionMetric { Metric = "epa_per_play", NTrain = 170, NValidation = 160, ModelMae = 0.11, BaselineMae = 0.14, BandLow = -0.18, BandHigh = 0.15, BandCoverage = 0.79 },
                ],
            },
            new ProjectionRun
            {
                ModelName = "ridge-v0", Fingerprint = new string('b', 64), TargetSeason = 2026, TrainPairs = "2023->2024", ValidationPair = "2024->2025",
                CreatedAtUtc = new DateTime(2026, 11, 1), IsActive = false,
                Metrics = [new ProjectionMetric { Metric = "target_share", NTrain = 300, NValidation = 290, ModelMae = 0.031, BaselineMae = 0.030, BandLow = -0.06, BandHigh = 0.05, BandCoverage = 0.8 }],
            });
        db.SaveChanges();
        var activeRun = db.ProjectionRuns.Single(r => r.IsActive).ProjectionRunId;
        var old = db.ProjectionRuns.Single(r => !r.IsActive).ProjectionRunId;
        db.PlayerProjections.AddRange(
            Proj(activeRun, ReceiverA, "target_share", "WR", 0.21, 0.20),
            Proj(activeRun, ReceiverB, "target_share", "WR", 0.24, 0.23),
            Proj(activeRun, Back, "target_share", "RB", 0.07, 0.07),
            Proj(activeRun, ReceiverA, "epa_per_play", "WR", 0.42, 0.50),
            Proj(activeRun, Back, "carry_share", "RB", 0.55, 0.60),
            Proj(old, ReceiverA, "target_share", "WR", 0.19, 0.20));

        db.DataLoads.Add(new DataLoad
        {
            SourceName = "players", SourceUrl = "https://example.test/players.csv",
            PulledAtUtc = new DateTime(2026, 12, 14, 0, 0, 0, DateTimeKind.Utc), RowsRead = 6, RowsLoaded = 6,
        });
        db.SaveChanges();
    }

    private static PlayerProjection Proj(int run, string id, string metric, string group, double projected, double last) => new()
    {
        ProjectionRunId = run, PlayerId = id, Metric = metric, Season = 2026, PositionGroup = group, Projected = projected,
        BandLow = projected - 0.05, BandHigh = projected + 0.04, LastSeasonValue = last, LastSeasonVolume = 100,
    };

    private static Player P(string id, string name, string group, string team, DateOnly? birth) => new()
    {
        PlayerId = id, DisplayName = name, Position = group, PositionGroup = group, LatestTeam = team,
        Status = "ACT", BirthDate = birth, College = "Test State", DraftYear = 2020, DraftRound = 2, DraftPick = 41, DraftTeam = team,
    };

    private static PlayerSeason Wr(string id, short season, string team, int targets, double epa, int airYards, int yards) => new()
    {
        PlayerId = id, Season = season, Team = team, Games = 17, OffenseSnaps = targets * 7, OffensePctAvg = 0.8m,
        Targets = targets, Receptions = targets * 2 / 3, ReceivingYards = yards, ReceivingAirYards = airYards,
        ReceivingEpa = epa, TargetShareAvg = targets / 600.0,
    };

    private static PlayerSeason Rb(string id, short season, int carries, double epa) => new()
    {
        PlayerId = id, Season = season, Team = "IND", Games = 17, OffenseSnaps = 800, OffensePctAvg = 0.7m,
        Carries = carries, RushingYards = carries * 5, RushingEpa = epa, Targets = 40, ReceivingEpa = 4.0,
    };
}
