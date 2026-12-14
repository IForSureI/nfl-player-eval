namespace PlayerEval.Core.Dtos;

public record BoardSummaryDto(
    int BoardId, string Name, string BoardType, short Season, int EntryCount, string CreatedBy, DateTime UpdatedAtUtc);

public record BoardTierDto(int TierId, string Name, int SortOrder);

/// <summary>Roll-up of every scout report on the player: average and latest overall grade.</summary>
public record GradeRollupDto(int ReportCount, double? AverageOverall, int? LatestOverall, DateOnly? LatestReportDate);

public record BoardEntryDto(
    int EntryId, int TierId, int Rank, int TierRank, string PlayerId, string DisplayName, string? Position,
    string? Team, int? Age, string? Note, GradeRollupDto Grades, decimal? CurrentApyMusd);

public record BoardDto(
    int BoardId, string Name, string BoardType, short Season, string CreatedBy, int CreatedByUserId, DateTime UpdatedAtUtc,
    IReadOnlyList<BoardTierDto> Tiers, IReadOnlyList<BoardEntryDto> Entries);

public record BoardHistoryDto(
    int HistoryId, string PlayerId, string PlayerName, string Action, int? FromRank, int? ToRank,
    string? FromTier, string? ToTier, string ChangedBy, DateTime ChangedAtUtc);

public class CreateBoardRequest
{
    public string? Name { get; set; }
    public string? BoardType { get; set; }
    public short? Season { get; set; }
    /// <summary>Optional tier names in order. Defaults depend on the board type.</summary>
    public List<string>? Tiers { get; set; }
}

public class AddTierRequest
{
    public string? Name { get; set; }
}

public class AddEntryRequest
{
    public string? PlayerId { get; set; }
    public int? TierId { get; set; }
    public string? Note { get; set; }
}

/// <summary>Move an entry to a tier, at a 1-based position inside that tier. Positions past the end append.</summary>
public class MoveEntryRequest
{
    public int? TierId { get; set; }
    public int? TierRank { get; set; }
}
