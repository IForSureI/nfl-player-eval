using Microsoft.EntityFrameworkCore;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Auth;
using PlayerEval.Core.Dtos;
using PlayerEval.Core.Entities;

namespace PlayerEval.Data.Queries;

/// <summary>
/// Draft and free-agent preference boards. Entries are ordered by tier, then by position inside the tier.
/// Every add, move and remove writes a history row with who did it and the overall rank before and after.
/// </summary>
public class BoardService(PlayerEvalDbContext db, TimeProvider clock) : IBoardService
{
    public const string Draft = "draft";
    public const string FreeAgent = "free_agent";
    public const int MaxTiers = 12;
    public const int MaxEntries = 300;

    public static readonly IReadOnlyDictionary<string, string[]> DefaultTiers = new Dictionary<string, string[]>
    {
        [Draft] = ["Tier 1", "Tier 2", "Tier 3"],
        [FreeAgent] = ["Priority", "Target", "Depth"],
    };

    private DateTime Now => clock.GetUtcNow().UtcDateTime;
    private DateOnly Today => DateOnly.FromDateTime(Now);

    public async Task<IReadOnlyList<BoardSummaryDto>> ListAsync(CancellationToken ct) =>
        await db.Boards.AsNoTracking()
            .OrderByDescending(b => b.Season).ThenBy(b => b.Name)
            .Select(b => new BoardSummaryDto(
                b.BoardId, b.Name, b.BoardType, b.Season, b.Entries.Count,
                db.Users.Where(u => u.UserId == b.CreatedByUserId).Select(u => u.DisplayName).First(),
                b.UpdatedAtUtc))
            .ToListAsync(ct);

    public async Task<BoardDto?> GetAsync(int boardId, CancellationToken ct)
    {
        var board = await db.Boards.AsNoTracking()
            .Include(b => b.Tiers)
            .Include(b => b.Entries).ThenInclude(e => e.Player)
            .AsSplitQuery()
            .FirstOrDefaultAsync(b => b.BoardId == boardId, ct);
        if (board is null) return null;

        var ids = board.Entries.Select(e => e.PlayerId).ToList();
        var reports = (await db.ScoutReports.AsNoTracking()
                .Where(r => ids.Contains(r.PlayerId))
                .Select(r => new { r.PlayerId, r.OverallGrade, r.ReportDate, r.ScoutReportId })
                .ToListAsync(ct))
            .GroupBy(r => r.PlayerId)
            .ToDictionary(g => g.Key, g =>
            {
                var latest = g.OrderByDescending(r => r.ReportDate).ThenByDescending(r => r.ScoutReportId).First();
                return new GradeRollupDto(g.Count(), Math.Round(g.Average(r => (double)r.OverallGrade), 1), latest.OverallGrade, latest.ReportDate);
            });
        var contracts = (await db.Contracts.AsNoTracking()
                .Where(c => ids.Contains(c.PlayerId) && c.IsActive)
                .Select(c => new { c.PlayerId, c.YearSigned, c.ApyMusd })
                .ToListAsync(ct))
            .GroupBy(c => c.PlayerId)
            .ToDictionary(g => g.Key, g => g.OrderByDescending(c => c.YearSigned).First().ApyMusd);
        var creator = await db.Users.AsNoTracking().Where(u => u.UserId == board.CreatedByUserId).Select(u => u.DisplayName).FirstAsync(ct);
        var empty = new GradeRollupDto(0, null, null, null);

        var ordered = Ordered(board);
        return new BoardDto(
            board.BoardId, board.Name, board.BoardType, board.Season, creator, board.CreatedByUserId,
            DateTime.SpecifyKind(board.UpdatedAtUtc, DateTimeKind.Utc),
            board.Tiers.OrderBy(t => t.SortOrder).Select(t => new BoardTierDto(t.TierId, t.Name, t.SortOrder)).ToList(),
            ordered.Select((e, i) => new BoardEntryDto(
                e.EntryId, e.TierId, i + 1, e.TierRank, e.PlayerId, e.Player!.DisplayName, e.Player.Position,
                e.Player.LatestTeam, PlayerQueries.AgeOn(e.Player.BirthDate, Today), e.Note,
                reports.GetValueOrDefault(e.PlayerId, empty), contracts.GetValueOrDefault(e.PlayerId))).ToList());
    }

    public async Task<IReadOnlyList<BoardHistoryDto>?> HistoryAsync(int boardId, CancellationToken ct)
    {
        if (!await db.Boards.AnyAsync(b => b.BoardId == boardId, ct)) return null;
        return (await db.BoardHistory.AsNoTracking()
                .Where(h => h.BoardId == boardId)
                .Select(h => new
                {
                    h.HistoryId, h.PlayerId, PlayerName = h.Player!.DisplayName, h.Action, h.FromRank, h.ToRank,
                    h.FromTier, h.ToTier, ChangedBy = h.ChangedBy!.DisplayName, h.ChangedAtUtc,
                })
                .ToListAsync(ct))
            .OrderByDescending(h => h.ChangedAtUtc).ThenByDescending(h => h.HistoryId)
            .Select(h => new BoardHistoryDto(h.HistoryId, h.PlayerId, h.PlayerName, h.Action, h.FromRank, h.ToRank,
                h.FromTier, h.ToTier, h.ChangedBy, DateTime.SpecifyKind(h.ChangedAtUtc, DateTimeKind.Utc)))
            .ToList();
    }

    public async Task<WriteResult<BoardDto>> CreateAsync(CreateBoardRequest r, Actor actor, CancellationToken ct)
    {
        var errors = new Dictionary<string, string[]>();
        var name = r.Name?.Trim() ?? "";
        if (name.Length is < 1 or > 100) errors["name"] = ["Name is required and must be 100 characters or fewer."];
        if (r.BoardType is not (Draft or FreeAgent)) errors["boardType"] = ["Board type must be draft or free_agent."];
        if (r.Season is null or < 2000 or > 2100) errors["season"] = ["Season must be a year between 2000 and 2100."];
        var tiers = (r.Tiers is { Count: > 0 } ? r.Tiers : r.BoardType is not null && DefaultTiers.TryGetValue(r.BoardType, out var d) ? d.ToList() : [])
            .Select(t => t?.Trim() ?? "").ToList();
        if (tiers.Count > MaxTiers || tiers.Any(t => t.Length is < 1 or > 50))
            errors["tiers"] = [$"Up to {MaxTiers} tiers, each 1 to 50 characters."];
        else if (tiers.Distinct(StringComparer.OrdinalIgnoreCase).Count() != tiers.Count)
            errors["tiers"] = ["Tier names must be unique."];
        if (errors.Count == 0 && await db.Boards.AnyAsync(b => b.Name == name && b.Season == r.Season, ct))
            errors["name"] = ["A board with that name already exists for that season."];
        if (errors.Count > 0) return WriteResult<BoardDto>.Invalid(errors);

        var board = new Board
        {
            Name = name, BoardType = r.BoardType!, Season = r.Season!.Value, CreatedByUserId = actor.UserId,
            CreatedAtUtc = Now, UpdatedAtUtc = Now,
            Tiers = tiers.Select((t, i) => new BoardTier { Name = t, SortOrder = i + 1 }).ToList(),
        };
        db.Boards.Add(board);
        await db.SaveChangesAsync(ct);
        return WriteResult<BoardDto>.Ok((await GetAsync(board.BoardId, ct))!);
    }

    public async Task<WriteResult<BoardDto>> AddTierAsync(int boardId, AddTierRequest r, Actor actor, CancellationToken ct)
    {
        var board = await db.Boards.Include(b => b.Tiers).FirstOrDefaultAsync(b => b.BoardId == boardId, ct);
        if (board is null) return WriteResult<BoardDto>.Missing();
        var name = r.Name?.Trim() ?? "";
        if (name.Length is < 1 or > 50) return WriteResult<BoardDto>.Invalid("name", "Tier name must be 1 to 50 characters.");
        if (board.Tiers.Count >= MaxTiers) return WriteResult<BoardDto>.Invalid("name", $"A board can have at most {MaxTiers} tiers.");
        if (board.Tiers.Any(t => string.Equals(t.Name, name, StringComparison.OrdinalIgnoreCase)))
            return WriteResult<BoardDto>.Invalid("name", "Tier names must be unique.");
        board.Tiers.Add(new BoardTier { Name = name, SortOrder = board.Tiers.Count == 0 ? 1 : board.Tiers.Max(t => t.SortOrder) + 1 });
        board.UpdatedAtUtc = Now;
        await db.SaveChangesAsync(ct);
        return WriteResult<BoardDto>.Ok((await GetAsync(boardId, ct))!);
    }

    public async Task<WriteResult<BoardDto>> AddEntryAsync(int boardId, AddEntryRequest r, Actor actor, CancellationToken ct)
    {
        var board = await LoadTracked(boardId, ct);
        if (board is null) return WriteResult<BoardDto>.Missing();
        var tier = board.Tiers.FirstOrDefault(t => t.TierId == r.TierId);
        if (tier is null) return WriteResult<BoardDto>.Invalid("tierId", "Pick a tier on this board.");
        var playerId = r.PlayerId?.Trim() ?? "";
        if (!await db.Players.AnyAsync(p => p.PlayerId == playerId, ct)) return WriteResult<BoardDto>.Invalid("playerId", "Unknown player.");
        if (board.Entries.Any(e => e.PlayerId == playerId)) return WriteResult<BoardDto>.Invalid("playerId", "That player is already on this board.");
        if (board.Entries.Count >= MaxEntries) return WriteResult<BoardDto>.Invalid("playerId", $"A board can hold {MaxEntries} players.");
        if (r.Note is { Length: > 500 }) return WriteResult<BoardDto>.Invalid("note", "Note must be 500 characters or fewer.");

        var entry = new BoardEntry
        {
            BoardId = boardId, TierId = tier.TierId, PlayerId = playerId,
            TierRank = board.Entries.Where(e => e.TierId == tier.TierId).Select(e => e.TierRank).DefaultIfEmpty(0).Max() + 1,
            Note = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim(),
            AddedByUserId = actor.UserId, AddedAtUtc = Now,
        };
        board.Entries.Add(entry);
        var toRank = Ordered(board).IndexOf(entry) + 1;
        Log(boardId, playerId, "add", null, toRank, null, tier.Name, actor);
        board.UpdatedAtUtc = Now;
        await db.SaveChangesAsync(ct);
        return WriteResult<BoardDto>.Ok((await GetAsync(boardId, ct))!);
    }

    public async Task<WriteResult<BoardDto>> MoveEntryAsync(int boardId, int entryId, MoveEntryRequest r, Actor actor, CancellationToken ct)
    {
        var board = await LoadTracked(boardId, ct);
        var entry = board?.Entries.FirstOrDefault(e => e.EntryId == entryId);
        if (board is null || entry is null) return WriteResult<BoardDto>.Missing();
        var target = board.Tiers.FirstOrDefault(t => t.TierId == (r.TierId ?? entry.TierId));
        if (target is null) return WriteResult<BoardDto>.Invalid("tierId", "Pick a tier on this board.");
        if (r.TierRank is null or < 1) return WriteResult<BoardDto>.Invalid("tierRank", "Position in tier must be 1 or more.");

        var fromTier = board.Tiers.First(t => t.TierId == entry.TierId);
        var fromRank = Ordered(board).IndexOf(entry) + 1;

        // Take the entry out of its tier, insert it into the target tier, then renumber both tiers.
        var source = board.Entries.Where(e => e.TierId == entry.TierId && e != entry).OrderBy(e => e.TierRank).ToList();
        Renumber(source);
        var dest = entry.TierId == target.TierId
            ? source
            : board.Entries.Where(e => e.TierId == target.TierId).OrderBy(e => e.TierRank).ToList();
        dest.Insert(Math.Min(r.TierRank.Value - 1, dest.Count), entry);
        entry.TierId = target.TierId;
        Renumber(dest);

        var toRank = Ordered(board).IndexOf(entry) + 1;
        if (toRank != fromRank || fromTier.TierId != target.TierId)
        {
            Log(boardId, entry.PlayerId, "move", fromRank, toRank, fromTier.Name, target.Name, actor);
            board.UpdatedAtUtc = Now;
        }
        await db.SaveChangesAsync(ct);
        return WriteResult<BoardDto>.Ok((await GetAsync(boardId, ct))!);
    }

    public async Task<WriteResult<BoardDto>> RemoveEntryAsync(int boardId, int entryId, Actor actor, CancellationToken ct)
    {
        var board = await LoadTracked(boardId, ct);
        var entry = board?.Entries.FirstOrDefault(e => e.EntryId == entryId);
        if (board is null || entry is null) return WriteResult<BoardDto>.Missing();
        var fromRank = Ordered(board).IndexOf(entry) + 1;
        var tier = board.Tiers.First(t => t.TierId == entry.TierId);
        board.Entries.Remove(entry);
        db.BoardEntries.Remove(entry);
        Renumber(board.Entries.Where(e => e.TierId == tier.TierId).OrderBy(e => e.TierRank).ToList());
        Log(boardId, entry.PlayerId, "remove", fromRank, null, tier.Name, null, actor);
        board.UpdatedAtUtc = Now;
        await db.SaveChangesAsync(ct);
        return WriteResult<BoardDto>.Ok((await GetAsync(boardId, ct))!);
    }

    public async Task<WriteResult<bool>> DeleteAsync(int boardId, Actor actor, CancellationToken ct)
    {
        var board = await db.Boards.FirstOrDefaultAsync(b => b.BoardId == boardId, ct);
        if (board is null) return WriteResult<bool>.Missing();
        // Deleting removes the board's history too, so only its creator or an Admin may do it.
        if (!actor.IsAdmin && board.CreatedByUserId != actor.UserId) return WriteResult<bool>.Denied();
        db.Boards.Remove(board);
        await db.SaveChangesAsync(ct);
        return WriteResult<bool>.Ok(true);
    }

    private Task<Board?> LoadTracked(int boardId, CancellationToken ct) =>
        db.Boards.Include(b => b.Tiers).Include(b => b.Entries).AsSplitQuery().FirstOrDefaultAsync(b => b.BoardId == boardId, ct);

    /// <summary>Overall order: tier sort order, then position inside the tier.</summary>
    private static List<BoardEntry> Ordered(Board board)
    {
        var tierOrder = board.Tiers.ToDictionary(t => t.TierId, t => t.SortOrder);
        return board.Entries.OrderBy(e => tierOrder[e.TierId]).ThenBy(e => e.TierRank).ThenBy(e => e.EntryId).ToList();
    }

    private static void Renumber(List<BoardEntry> entries)
    {
        for (var i = 0; i < entries.Count; i++) entries[i].TierRank = i + 1;
    }

    private void Log(int boardId, string playerId, string action, int? fromRank, int? toRank, string? fromTier, string? toTier, Actor actor) =>
        db.BoardHistory.Add(new BoardEntryHistory
        {
            BoardId = boardId, PlayerId = playerId, Action = action, FromRank = fromRank, ToRank = toRank,
            FromTier = fromTier, ToTier = toTier, ChangedByUserId = actor.UserId, ChangedAtUtc = Now,
        });
}
