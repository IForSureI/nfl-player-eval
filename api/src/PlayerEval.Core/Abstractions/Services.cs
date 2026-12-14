using PlayerEval.Core.Auth;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Core.Abstractions;

public interface IPlayerQueries
{
    Task<PagedResult<PlayerSummaryDto>> SearchAsync(PlayerSearchQuery query, CancellationToken ct);
    Task<PlayerProfileDto?> GetProfileAsync(string playerId, CancellationToken ct);
    Task<FiltersDto> GetFiltersAsync(CancellationToken ct);
    Task<IReadOnlyList<DataLoadDto>> GetLatestDataLoadsAsync(CancellationToken ct);
}

public interface ITeamQueries
{
    /// <summary>Every team with a line in the season (default: the latest loaded season).</summary>
    Task<IReadOnlyList<TeamSummaryDto>> ListAsync(short? season, CancellationToken ct);
    /// <summary>Returns null when the team has no players in that season.</summary>
    Task<TeamRosterDto?> GetAsync(string team, short? season, CancellationToken ct);
}

public interface IPercentileQueries
{
    /// <summary>
    /// Percentiles and the closest seasons for one player. Null when the player is missing, has no line in
    /// the season, or plays a group without a position board (only QB, RB, WR and TE have one).
    /// </summary>
    Task<PlayerPercentilesDto?> GetAsync(string playerId, short? season, CancellationToken ct);
}

public interface ILeaderboardQueries
{
    /// <summary>Returns null when the position is not supported.</summary>
    Task<LeaderboardDto?> GetAsync(string position, short? season, string? sort, int? minVolume, int limit, CancellationToken ct);
}

/// <summary>Outcome of a write: success value, not found, forbidden, or field validation errors.</summary>
public record WriteResult<T>(T? Value, bool NotFound, IReadOnlyDictionary<string, string[]>? Errors, bool Forbidden = false)
{
    public static WriteResult<T> Ok(T value) => new(value, false, null);
    public static WriteResult<T> Missing() => new(default, true, null);
    public static WriteResult<T> Denied() => new(default, false, null, true);
    public static WriteResult<T> Invalid(IReadOnlyDictionary<string, string[]> errors) => new(default, false, errors);
    public static WriteResult<T> Invalid(string field, string message) =>
        new(default, false, new Dictionary<string, string[]> { [field] = [message] });
}

public interface IScoutReportService
{
    Task<IReadOnlyList<ScoutReportDto>> ListForPlayerAsync(string playerId, CancellationToken ct);
    Task<ScoutReportDto?> GetAsync(int id, CancellationToken ct);
    Task<WriteResult<ScoutReportDto>> CreateAsync(ScoutReportRequest request, Actor actor, CancellationToken ct);
    Task<WriteResult<ScoutReportDto>> UpdateAsync(int id, ScoutReportRequest request, Actor actor, CancellationToken ct);
    Task<WriteResult<bool>> DeleteAsync(int id, Actor actor, CancellationToken ct);
}

public interface IUserService
{
    /// <summary>Checks a username and password. Returns null for any failure, without saying which part was wrong.</summary>
    Task<UserDto?> AuthenticateAsync(string username, string password, CancellationToken ct);
    Task<UserDto?> GetAsync(int userId, CancellationToken ct);
    Task<IReadOnlyList<UserDto>> ListAsync(CancellationToken ct);
    Task<WriteResult<UserDto>> CreateAsync(CreateUserRequest request, CancellationToken ct);
    Task<WriteResult<UserDto>> UpdateAsync(int userId, UpdateUserRequest request, Actor actor, CancellationToken ct);
    /// <summary>Creates the user if the username is free. Used by the environment-driven demo seed.</summary>
    Task<bool> EnsureAsync(string username, string displayName, string role, string password, CancellationToken ct);
}

public interface IProjectionQueries
{
    Task<IReadOnlyList<ProjectionRunDto>> ListRunsAsync(CancellationToken ct);
    /// <summary>Makes one run the active run. Returns false if the run does not exist.</summary>
    Task<bool> ActivateAsync(int runId, CancellationToken ct);
    Task<PlayerProjectionsDto> GetForPlayerAsync(string playerId, CancellationToken ct);
    /// <summary>Null when there is no active run or the metric is unknown.</summary>
    Task<ProjectionBoardDto?> GetBoardAsync(string metric, string? position, int limit, CancellationToken ct);
}

public interface IBoardService
{
    Task<IReadOnlyList<BoardSummaryDto>> ListAsync(CancellationToken ct);
    Task<BoardDto?> GetAsync(int boardId, CancellationToken ct);
    Task<IReadOnlyList<BoardHistoryDto>?> HistoryAsync(int boardId, CancellationToken ct);
    Task<WriteResult<BoardDto>> CreateAsync(CreateBoardRequest request, Actor actor, CancellationToken ct);
    Task<WriteResult<BoardDto>> AddTierAsync(int boardId, AddTierRequest request, Actor actor, CancellationToken ct);
    Task<WriteResult<BoardDto>> AddEntryAsync(int boardId, AddEntryRequest request, Actor actor, CancellationToken ct);
    Task<WriteResult<BoardDto>> MoveEntryAsync(int boardId, int entryId, MoveEntryRequest request, Actor actor, CancellationToken ct);
    Task<WriteResult<BoardDto>> RemoveEntryAsync(int boardId, int entryId, Actor actor, CancellationToken ct);
    /// <summary>Only the board's creator or an Admin may delete it.</summary>
    Task<WriteResult<bool>> DeleteAsync(int boardId, Actor actor, CancellationToken ct);
}
