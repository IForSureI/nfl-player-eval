using Microsoft.EntityFrameworkCore;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Dtos;
using PlayerEval.Core.Entities;
using PlayerEval.Core.Scouting;

namespace PlayerEval.Data.Queries;

public class PlayerQueries(PlayerEvalDbContext db, TimeProvider clock) : IPlayerQueries
{
    public const int MaxPageSize = 100;
    private DateOnly Today => DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);

    public async Task<PagedResult<PlayerSummaryDto>> SearchAsync(PlayerSearchQuery query, CancellationToken ct)
    {
        var page = Math.Max(1, query.Page);
        var size = Math.Clamp(query.PageSize, 1, MaxPageSize);
        IQueryable<Player> players = db.Players.AsNoTracking();

        var q = query.Q?.Trim();
        string? prefix = null;
        if (!string.IsNullOrEmpty(q))
        {
            // User text only ever reaches SQL as a LIKE parameter, with wildcards escaped.
            var escaped = EscapeLike(q);
            var contains = $"%{escaped}%";
            prefix = $"{escaped}%";
            players = players.Where(p => EF.Functions.Like(p.DisplayName, contains, "\\"));
        }
        if (!string.IsNullOrWhiteSpace(query.Position))
        {
            var pos = query.Position.Trim().ToUpperInvariant();
            players = players.Where(p => p.PositionGroup == pos || p.Position == pos);
        }
        if (!string.IsNullOrWhiteSpace(query.Team))
        {
            var team = query.Team.Trim().ToUpperInvariant();
            players = players.Where(p => p.LatestTeam == team);
        }

        var total = await players.CountAsync(ct);
        var rows = await players
            .Select(p => new
            {
                p.PlayerId, p.DisplayName, p.Position, p.PositionGroup, p.LatestTeam, p.College, p.BirthDate, p.Status,
                LastSeason = p.Seasons.Max(s => (short?)s.Season),
                Snaps = p.Seasons.Sum(s => s.OffenseSnaps + s.DefenseSnaps),
                PrefixMatch = prefix != null && EF.Functions.Like(p.DisplayName, prefix, "\\"),
            })
            .OrderByDescending(p => p.PrefixMatch)
            .ThenByDescending(p => p.LastSeason)
            .ThenByDescending(p => p.Snaps)
            .ThenBy(p => p.DisplayName)
            .Skip((page - 1) * size)
            .Take(size)
            .ToListAsync(ct);

        var items = rows.Select(p => new PlayerSummaryDto(
            p.PlayerId, p.DisplayName, p.Position, p.PositionGroup, p.LatestTeam, p.College,
            AgeOn(p.BirthDate, Today), p.Status, p.LastSeason)).ToList();
        return new PagedResult<PlayerSummaryDto>(items, total, page, size);
    }

    public async Task<PlayerProfileDto?> GetProfileAsync(string playerId, CancellationToken ct)
    {
        var p = await db.Players.AsNoTracking().FirstOrDefaultAsync(x => x.PlayerId == playerId, ct);
        if (p is null) return null;

        var seasons = await db.PlayerSeasons.AsNoTracking()
            .Where(s => s.PlayerId == playerId)
            .OrderByDescending(s => s.Season).Take(3).ToListAsync(ct);

        short? weeklySeason = seasons.Count > 0 ? seasons[0].Season : null;
        var weeks = weeklySeason is null
            ? []
            : await db.PlayerWeeks.AsNoTracking()
                .Where(w => w.PlayerId == playerId && w.Season == weeklySeason)
                .OrderBy(w => w.Week).ToListAsync(ct);

        var contracts = (await db.Contracts.AsNoTracking()
                .Where(c => c.PlayerId == playerId).ToListAsync(ct))
            .OrderByDescending(c => c.YearSigned).ThenByDescending(c => c.ValueMusd)
            .Select(ToDto).ToList();

        var reports = await db.ScoutReports.AsNoTracking()
            .Where(r => r.PlayerId == playerId)
            .OrderByDescending(r => r.ReportDate).ThenByDescending(r => r.ScoutReportId)
            .Select(r => new ScoutReportSummaryDto(r.ScoutReportId, r.Author, r.ReportDate, r.OverallGrade, r.Projection))
            .ToListAsync(ct);

        return new PlayerProfileDto(
            p.PlayerId, p.DisplayName, p.Position, p.PositionGroup, ScoutingScale.GroupFor(p.PositionGroup),
            p.LatestTeam, p.Status, p.BirthDate, AgeOn(p.BirthDate, Today), p.HeightIn, p.WeightLb, p.College,
            p.RookieSeason, p.YearsOfExperience, new DraftDto(p.DraftYear, p.DraftRound, p.DraftPick, p.DraftTeam),
            p.HeadshotUrl,
            seasons.Select(ToSeasonLine).ToList(),
            weeklySeason,
            weeks.Select(ToWeekPoint).ToList(),
            contracts.FirstOrDefault(c => c.IsActive),
            contracts,
            reports);
    }

    public async Task<FiltersDto> GetFiltersAsync(CancellationToken ct)
    {
        var teams = await db.Players.AsNoTracking().Where(p => p.LatestTeam != null)
            .Select(p => p.LatestTeam!).Distinct().OrderBy(t => t).ToListAsync(ct);
        var groups = await db.Players.AsNoTracking().Where(p => p.PositionGroup != null)
            .Select(p => p.PositionGroup!).Distinct().OrderBy(g => g).ToListAsync(ct);
        var seasons = await db.PlayerSeasons.AsNoTracking()
            .Select(s => s.Season).Distinct().OrderByDescending(s => s).ToListAsync(ct);
        short? inProgress = null;
        int? throughWeek = null;
        if (seasons.Count > 0)
        {
            var latest = seasons[0];
            var lastWeek = await db.PlayerWeeks.AsNoTracking().Where(w => w.Season == latest)
                .MaxAsync(w => (int?)w.Week, ct);
            if (lastWeek is int week && week < RegularSeasonWeeks(latest))
            {
                inProgress = latest;
                throughWeek = week;
            }
        }
        return new FiltersDto(teams, groups, seasons, inProgress, throughWeek);
    }

    public async Task<IReadOnlyList<DataLoadDto>> GetLatestDataLoadsAsync(CancellationToken ct)
    {
        var all = await db.DataLoads.AsNoTracking().ToListAsync(ct);
        return all.GroupBy(d => d.SourceName)
            .Select(g => g.OrderByDescending(d => d.DataLoadId).First())
            .OrderBy(d => d.DataLoadId)
            .Select(d => new DataLoadDto(d.SourceName, d.SourceUrl, d.PulledAtUtc, d.RowsRead, d.RowsLoaded, d.RowsRejected, d.Notes))
            .ToList();
    }

    /// <summary>The regular season has 18 weeks since 2021 and had 17 from 1990 to 2020.</summary>
    public static int RegularSeasonWeeks(short season) => season >= 2021 ? 18 : 17;

    public static int? AgeOn(DateOnly? birth, DateOnly today)
    {
        if (birth is null) return null;
        var age = today.Year - birth.Value.Year;
        if (birth.Value > today.AddYears(-age)) age--;
        return age;
    }

    internal static string EscapeLike(string s) =>
        s.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_").Replace("[", "\\[");

    internal static double? Per(double? total, int n) => total is null || n == 0 ? null : total / n;

    public static SeasonLineDto ToSeasonLine(PlayerSeason s) => new(
        s.Season, s.Team, s.Games, s.OffenseSnaps, s.OffensePctAvg,
        s.Attempts, s.Completions, s.PassingYards, s.PassingTds, s.Interceptions, s.SacksSuffered,
        s.PassingEpa, Per(s.PassingEpa, s.Attempts + s.SacksSuffered),
        s.Carries, s.RushingYards, s.RushingTds, s.RushingEpa, Per(s.RushingEpa, s.Carries),
        s.Targets, s.Receptions, s.ReceivingYards, s.ReceivingTds, s.TargetShareAvg,
        s.ReceivingEpa, Per(s.ReceivingEpa, s.Targets), s.Targets == 0 ? null : (double)s.ReceivingAirYards / s.Targets,
        s.DefenseSnaps, s.Tackles, s.Sacks, s.DefInterceptions, s.PassesDefended);

    private static WeekPointDto ToWeekPoint(PlayerWeek w)
    {
        double? epa = w.PassingEpa is null && w.RushingEpa is null && w.ReceivingEpa is null
            ? null
            : (w.PassingEpa ?? 0) + (w.RushingEpa ?? 0) + (w.ReceivingEpa ?? 0);
        return new WeekPointDto(w.Week, w.Opponent, w.OffenseSnaps, w.OffensePct, w.Targets, w.Carries, w.Attempts, epa);
    }

    private static ContractDto ToDto(Contract c) =>
        new(c.Team, c.YearSigned, c.Years, c.ValueMusd, c.ApyMusd, c.GuaranteedMusd, c.ApyCapPct, c.IsActive);
}
