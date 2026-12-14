namespace PlayerEval.Core.Entities;

/// <summary>A player keyed by the nflverse gsis_id.</summary>
public class Player
{
    public string PlayerId { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public string? FirstName { get; set; }
    public string? LastName { get; set; }
    public string? Position { get; set; }
    public string? PositionGroup { get; set; }
    public string? LatestTeam { get; set; }
    public string? Status { get; set; }
    public DateOnly? BirthDate { get; set; }
    public short? HeightIn { get; set; }
    public short? WeightLb { get; set; }
    public string? College { get; set; }
    public short? RookieSeason { get; set; }
    public short? YearsOfExperience { get; set; }
    public short? DraftYear { get; set; }
    public byte? DraftRound { get; set; }
    public short? DraftPick { get; set; }
    public string? DraftTeam { get; set; }
    public string? PfrId { get; set; }
    public int? OtcId { get; set; }
    public string? HeadshotUrl { get; set; }

    public List<PlayerSeason> Seasons { get; set; } = [];
    public List<PlayerWeek> Weeks { get; set; } = [];
    public List<Contract> Contracts { get; set; } = [];
    public List<ScoutReport> ScoutReports { get; set; } = [];
}

/// <summary>One regular-season week of usage and efficiency.</summary>
public class PlayerWeek
{
    public string PlayerId { get; set; } = "";
    public short Season { get; set; }
    public byte Week { get; set; }
    public string? Team { get; set; }
    public string? Opponent { get; set; }
    public short? OffenseSnaps { get; set; }
    public decimal? OffensePct { get; set; }
    public short? DefenseSnaps { get; set; }
    public decimal? DefensePct { get; set; }
    public short? StSnaps { get; set; }
    public short Attempts { get; set; }
    public short Completions { get; set; }
    public short PassingYards { get; set; }
    public byte PassingTds { get; set; }
    public byte Interceptions { get; set; }
    public byte SacksSuffered { get; set; }
    public double? PassingEpa { get; set; }
    public short Carries { get; set; }
    public short RushingYards { get; set; }
    public byte RushingTds { get; set; }
    public double? RushingEpa { get; set; }
    public short Targets { get; set; }
    public short Receptions { get; set; }
    public short ReceivingYards { get; set; }
    public byte ReceivingTds { get; set; }
    public short ReceivingAirYards { get; set; }
    public double? ReceivingEpa { get; set; }
    public double? TargetShare { get; set; }
    public short Tackles { get; set; }
    public decimal Sacks { get; set; }
    public short QbHits { get; set; }
    public short DefInterceptions { get; set; }
    public short PassesDefended { get; set; }
}

/// <summary>Regular-season totals. Built by the ETL from PlayerWeek rows.</summary>
public class PlayerSeason
{
    public string PlayerId { get; set; } = "";
    public Player? Player { get; set; }
    public short Season { get; set; }
    public string? Team { get; set; }
    public byte Games { get; set; }
    public int OffenseSnaps { get; set; }
    public decimal? OffensePctAvg { get; set; }
    public int DefenseSnaps { get; set; }
    public int StSnaps { get; set; }
    public int Attempts { get; set; }
    public int Completions { get; set; }
    public int PassingYards { get; set; }
    public int PassingTds { get; set; }
    public int Interceptions { get; set; }
    public int SacksSuffered { get; set; }
    public double? PassingEpa { get; set; }
    public int Carries { get; set; }
    public int RushingYards { get; set; }
    public int RushingTds { get; set; }
    public double? RushingEpa { get; set; }
    public int Targets { get; set; }
    public int Receptions { get; set; }
    public int ReceivingYards { get; set; }
    public int ReceivingTds { get; set; }
    public int ReceivingAirYards { get; set; }
    public double? ReceivingEpa { get; set; }
    public double? TargetShareAvg { get; set; }
    public int Tackles { get; set; }
    public decimal Sacks { get; set; }
    public int QbHits { get; set; }
    public int DefInterceptions { get; set; }
    public int PassesDefended { get; set; }
}

/// <summary>A contract from the nflverse contracts release (OverTheCap). Money in millions of USD.</summary>
public class Contract
{
    public int ContractId { get; set; }
    public string PlayerId { get; set; } = "";
    public string Team { get; set; } = "";
    public short YearSigned { get; set; }
    public byte? Years { get; set; }
    public decimal? ValueMusd { get; set; }
    public decimal? ApyMusd { get; set; }
    public decimal? GuaranteedMusd { get; set; }
    public decimal? ApyCapPct { get; set; }
    public bool IsActive { get; set; }
}

public class ScoutReport
{
    public int ScoutReportId { get; set; }
    public string PlayerId { get; set; } = "";
    public Player? Player { get; set; }
    public string Author { get; set; } = "";
    public int? AuthorUserId { get; set; }
    public DateOnly ReportDate { get; set; }
    public string PositionGroup { get; set; } = "";
    public byte OverallGrade { get; set; }
    public string Projection { get; set; } = "";
    public string? Summary { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
    public List<ScoutReportTrait> Traits { get; set; } = [];
}

public class ScoutReportTrait
{
    public int ScoutReportId { get; set; }
    public string Trait { get; set; } = "";
    public byte Grade { get; set; }
}

public class DataLoad
{
    public int DataLoadId { get; set; }
    public string SourceName { get; set; } = "";
    public string SourceUrl { get; set; } = "";
    public DateTime PulledAtUtc { get; set; }
    public int RowsRead { get; set; }
    public int RowsLoaded { get; set; }
    public int RowsRejected { get; set; }
    public string? Notes { get; set; }
}

public class AppUser
{
    public int UserId { get; set; }
    public string Username { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public string Role { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAtUtc { get; set; }
    public DateTime? LastLoginUtc { get; set; }
}

public class ProjectionRun
{
    public int ProjectionRunId { get; set; }
    public string ModelName { get; set; } = "";
    public short TargetSeason { get; set; }
    public string TrainPairs { get; set; } = "";
    public string ValidationPair { get; set; } = "";
    public string? Notes { get; set; }
    /// <summary>SHA-256 written by the ETL so an unchanged re-run does not create a duplicate run.</summary>
    public string? Fingerprint { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public bool IsActive { get; set; }
    public List<ProjectionMetric> Metrics { get; set; } = [];
}

/// <summary>Validation errors of one metric in one run, next to the naive last-season baseline.</summary>
public class ProjectionMetric
{
    public int ProjectionRunId { get; set; }
    public string Metric { get; set; } = "";
    public int NTrain { get; set; }
    public int NValidation { get; set; }
    public double ModelMae { get; set; }
    public double BaselineMae { get; set; }
    public double BandLow { get; set; }
    public double BandHigh { get; set; }
    public double BandCoverage { get; set; }
}

public class PlayerProjection
{
    public int ProjectionRunId { get; set; }
    public string PlayerId { get; set; } = "";
    public Player? Player { get; set; }
    public string Metric { get; set; } = "";
    public short Season { get; set; }
    public string PositionGroup { get; set; } = "";
    public double Projected { get; set; }
    public double BandLow { get; set; }
    public double BandHigh { get; set; }
    public double LastSeasonValue { get; set; }
    public int LastSeasonVolume { get; set; }
}

/// <summary>A draft or free-agent preference board.</summary>
public class Board
{
    public int BoardId { get; set; }
    public string Name { get; set; } = "";
    public string BoardType { get; set; } = "";
    public short Season { get; set; }
    public int CreatedByUserId { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
    public List<BoardTier> Tiers { get; set; } = [];
    public List<BoardEntry> Entries { get; set; } = [];
}

public class BoardTier
{
    public int TierId { get; set; }
    public int BoardId { get; set; }
    public string Name { get; set; } = "";
    public int SortOrder { get; set; }
}

public class BoardEntry
{
    public int EntryId { get; set; }
    public int BoardId { get; set; }
    public int TierId { get; set; }
    public string PlayerId { get; set; } = "";
    public Player? Player { get; set; }
    public int TierRank { get; set; }
    public string? Note { get; set; }
    public int AddedByUserId { get; set; }
    public DateTime AddedAtUtc { get; set; }
}

public class BoardEntryHistory
{
    public int HistoryId { get; set; }
    public int BoardId { get; set; }
    public string PlayerId { get; set; } = "";
    public Player? Player { get; set; }
    public string Action { get; set; } = "";
    public int? FromRank { get; set; }
    public int? ToRank { get; set; }
    public string? FromTier { get; set; }
    public string? ToTier { get; set; }
    public int ChangedByUserId { get; set; }
    public AppUser? ChangedBy { get; set; }
    public DateTime ChangedAtUtc { get; set; }
}
