using PlayerEval.Core.Dtos;

namespace PlayerEval.Core.Abstractions;

public interface IPlayerQueries
{
    Task<PagedResult<PlayerSummaryDto>> SearchAsync(PlayerSearchQuery query, CancellationToken ct);
    Task<PlayerProfileDto?> GetProfileAsync(string playerId, CancellationToken ct);
    Task<FiltersDto> GetFiltersAsync(CancellationToken ct);
    Task<IReadOnlyList<DataLoadDto>> GetLatestDataLoadsAsync(CancellationToken ct);
}

public interface ILeaderboardQueries
{
    /// <summary>Returns null when the position is not supported.</summary>
    Task<LeaderboardDto?> GetAsync(string position, short? season, string? sort, int? minVolume, int limit, CancellationToken ct);
}

/// <summary>Outcome of a write: success value, not found, or field validation errors.</summary>
public record WriteResult<T>(T? Value, bool NotFound, IReadOnlyDictionary<string, string[]>? Errors)
{
    public static WriteResult<T> Ok(T value) => new(value, false, null);
    public static WriteResult<T> Missing() => new(default, true, null);
    public static WriteResult<T> Invalid(IReadOnlyDictionary<string, string[]> errors) => new(default, false, errors);
}

public interface IScoutReportService
{
    Task<IReadOnlyList<ScoutReportDto>> ListForPlayerAsync(string playerId, CancellationToken ct);
    Task<ScoutReportDto?> GetAsync(int id, CancellationToken ct);
    Task<WriteResult<ScoutReportDto>> CreateAsync(ScoutReportRequest request, CancellationToken ct);
    Task<WriteResult<ScoutReportDto>> UpdateAsync(int id, ScoutReportRequest request, CancellationToken ct);
    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
