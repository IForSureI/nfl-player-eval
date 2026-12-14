namespace PlayerEval.Core.Dtos;

public record PagedResult<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize);

public record PlayerSummaryDto(
    string PlayerId, string DisplayName, string? Position, string? PositionGroup,
    string? Team, string? College, int? Age, string? Status, short? LastSeason);

public record PlayerSearchQuery(string? Q, string? Position, string? Team, int Page = 1, int PageSize = 25);

public record DraftDto(short? Year, byte? Round, short? Pick, string? Team);

public record ContractDto(
    string Team, short YearSigned, byte? Years, decimal? ValueMusd, decimal? ApyMusd,
    decimal? GuaranteedMusd, decimal? ApyCapPct, bool IsActive);

public record SeasonLineDto(
    short Season, string? Team, int Games, int OffenseSnaps, decimal? OffenseSnapShare,
    int Attempts, int Completions, int PassingYards, int PassingTds, int Interceptions, int SacksSuffered,
    double? PassingEpa, double? EpaPerDropback,
    int Carries, int RushingYards, int RushingTds, double? RushingEpa, double? EpaPerCarry,
    int Targets, int Receptions, int ReceivingYards, int ReceivingTds, double? TargetShare,
    double? ReceivingEpa, double? EpaPerTarget, double? Adot,
    int DefenseSnaps, int Tackles, decimal Sacks, int DefInterceptions, int PassesDefended);

public record WeekPointDto(
    byte Week, string? Opponent, short? OffenseSnaps, decimal? OffenseSnapShare,
    short Targets, short Carries, short Attempts, double? TotalEpa);

public record ScoutReportSummaryDto(int ScoutReportId, string Author, DateOnly ReportDate, int OverallGrade, string Projection);

public record PlayerProfileDto(
    string PlayerId, string DisplayName, string? Position, string? PositionGroup, string ScoutingGroup,
    string? Team, string? Status, DateOnly? BirthDate, int? Age, short? HeightIn, short? WeightLb,
    string? College, short? RookieSeason, short? YearsOfExperience, DraftDto Draft, string? HeadshotUrl,
    IReadOnlyList<SeasonLineDto> Seasons, short? WeeklySeason, IReadOnlyList<WeekPointDto> Weekly,
    ContractDto? CurrentContract, IReadOnlyList<ContractDto> ContractHistory,
    IReadOnlyList<ScoutReportSummaryDto> ScoutReports);

public record LeaderboardRowDto(
    int Rank, string PlayerId, string DisplayName, string? Team, int Games, int OffenseSnaps,
    decimal? OffenseSnapShare, int Volume, double? EpaPerPlay, double? TotalEpa,
    IReadOnlyDictionary<string, double?> Extra, int? LatestScoutGrade);

public record LeaderboardDto(
    string Position, short Season, string Sort, string VolumeLabel, int MinVolume,
    IReadOnlyList<string> ExtraColumns, IReadOnlyList<LeaderboardRowDto> Rows);

public record TraitGradeDto(string Trait, int Grade);

public record ScoutReportDto(
    int ScoutReportId, string PlayerId, string PlayerName, string Author, int? AuthorUserId, DateOnly ReportDate,
    string PositionGroup, int OverallGrade, string Projection, string? Summary,
    IReadOnlyList<TraitGradeDto> Traits, DateTime CreatedAtUtc, DateTime UpdatedAtUtc);

/// <summary>
/// Body for creating or updating a scout report. Checked by ScoutReportValidator.
/// The author is always the signed-in user. Any author sent by the client is ignored.
/// </summary>
public class ScoutReportRequest
{
    public string? PlayerId { get; set; }
    public string? Author { get; set; }
    public DateOnly? ReportDate { get; set; }
    public int? OverallGrade { get; set; }
    public string? Projection { get; set; }
    public string? Summary { get; set; }
    public List<TraitGradeDto>? Traits { get; set; }
}

public record ScoutingConfigDto(
    int MinGrade, int MaxGrade, int Step, IReadOnlyList<string> Projections,
    IReadOnlyDictionary<string, IReadOnlyList<string>> TraitsByGroup);

public record DataLoadDto(string SourceName, string SourceUrl, DateTime PulledAtUtc, int RowsRead, int RowsLoaded, int RowsRejected, string? Notes);

/// <summary>
/// Filter values. When the latest loaded season has fewer weeks than a full regular season,
/// InProgressSeason names it and ThroughWeek is its latest loaded week. Both are null otherwise.
/// </summary>
public record FiltersDto(
    IReadOnlyList<string> Teams, IReadOnlyList<string> PositionGroups, IReadOnlyList<short> Seasons,
    short? InProgressSeason, int? ThroughWeek);
