using Microsoft.EntityFrameworkCore;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Dtos;
using PlayerEval.Core.Scouting;

namespace PlayerEval.Data.Queries;

/// <summary>
/// Team views built from player_season: a player belongs to a team's season when his season line carries
/// that team. Money is each player's active contract from the OverTheCap data, whoever signed it.
/// </summary>
public class TeamQueries(PlayerEvalDbContext db, TimeProvider clock) : ITeamQueries
{
    /// <summary>Order a front office reads a depth chart in.</summary>
    public static readonly IReadOnlyList<string> GroupOrder = ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "DB", "SPEC"];

    private DateOnly Today => DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);

    /// <summary>nflverse team codes to the nicknames OverTheCap uses for contracts.</summary>
    public static readonly IReadOnlyDictionary<string, string> Nicknames = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        ["ARI"] = "Cardinals", ["ATL"] = "Falcons", ["BAL"] = "Ravens", ["BUF"] = "Bills", ["CAR"] = "Panthers", ["CHI"] = "Bears",
        ["CIN"] = "Bengals", ["CLE"] = "Browns", ["DAL"] = "Cowboys", ["DEN"] = "Broncos", ["DET"] = "Lions", ["GB"] = "Packers",
        ["HOU"] = "Texans", ["IND"] = "Colts", ["JAX"] = "Jaguars", ["KC"] = "Chiefs", ["LA"] = "Rams", ["LAR"] = "Rams",
        ["LAC"] = "Chargers", ["LV"] = "Raiders", ["MIA"] = "Dolphins", ["MIN"] = "Vikings", ["NE"] = "Patriots", ["NO"] = "Saints",
        ["NYG"] = "Giants", ["NYJ"] = "Jets", ["PHI"] = "Eagles", ["PIT"] = "Steelers", ["SEA"] = "Seahawks", ["SF"] = "49ers",
        ["TB"] = "Buccaneers", ["TEN"] = "Titans", ["WAS"] = "Commanders",
    };

    /// <summary>
    /// True when the contract is held by this club. OverTheCap writes one club or, after a trade, the signing
    /// club then the current one ("PHI/NE"), sometimes as codes. The last part is the current holder.
    /// </summary>
    public static bool HeldBy(string? contractTeam, string teamCode)
    {
        if (string.IsNullOrWhiteSpace(contractTeam) || !Nicknames.TryGetValue(teamCode, out var nick)) return false;
        var last = contractTeam.Split('/').Last().Trim();
        return string.Equals(Nicknames.TryGetValue(last, out var n) ? n : last, nick, StringComparison.OrdinalIgnoreCase);
    }

    private async Task<short?> SeasonOrLatest(short? season, CancellationToken ct) =>
        season ?? await db.PlayerSeasons.MaxAsync(s => (short?)s.Season, ct);

    private async Task<Dictionary<string, (decimal? Apy, short? Through, string? Team)>> ActiveContracts(List<string> ids, CancellationToken ct) =>
        (await db.Contracts.AsNoTracking()
            .Where(c => c.IsActive && ids.Contains(c.PlayerId))
            .Select(c => new { c.PlayerId, c.ApyMusd, c.YearSigned, c.Years, c.Team })
            .ToListAsync(ct))
        .GroupBy(c => c.PlayerId)
        .ToDictionary(g => g.Key, g =>
        {
            var c = g.OrderByDescending(x => x.YearSigned).First();
            return (c.ApyMusd, c.Years is byte y && y > 0 ? (short?)(c.YearSigned + y - 1) : null, (string?)c.Team);
        });

    public async Task<IReadOnlyList<TeamSummaryDto>> ListAsync(short? season, CancellationToken ct)
    {
        if (await SeasonOrLatest(season, ct) is not short s) return [];
        var rows = await db.PlayerSeasons.AsNoTracking()
            .Where(x => x.Season == s && x.Team != null)
            .Select(x => new { x.Team, x.PlayerId, x.OffenseSnaps, x.DefenseSnaps, Name = x.Player!.DisplayName })
            .ToListAsync(ct);
        var money = await ActiveContracts(rows.Select(r => r.PlayerId).Distinct().ToList(), ct);
        return rows.GroupBy(r => r.Team!)
            .Select(g =>
            {
                var top = g.OrderByDescending(r => r.OffenseSnaps + r.DefenseSnaps).ThenBy(r => r.Name).First();
                return new TeamSummaryDto(g.Key, g.Count(),
                    g.Sum(r => money.TryGetValue(r.PlayerId, out var m) && HeldBy(m.Team, g.Key) ? m.Apy ?? 0 : 0), top.PlayerId, top.Name);
            })
            .OrderBy(t => t.Team).ToList();
    }

    public async Task<TeamRosterDto?> GetAsync(string team, short? season, CancellationToken ct)
    {
        var code = team.Trim().ToUpperInvariant();
        if (await SeasonOrLatest(season, ct) is not short s) return null;
        var lines = await db.PlayerSeasons.AsNoTracking()
            .Where(x => x.Season == s && x.Team == code)
            .Include(x => x.Player)
            .ToListAsync(ct);
        if (lines.Count == 0) return null;

        var seasons = await db.PlayerSeasons.AsNoTracking().Where(x => x.Team == code)
            .Select(x => x.Season).Distinct().OrderByDescending(x => x).ToListAsync(ct);
        var lastWeek = await db.PlayerWeeks.AsNoTracking().Where(w => w.Season == s).MaxAsync(w => (int?)w.Week, ct);
        int? throughWeek = lastWeek is int wk && wk < PlayerQueries.RegularSeasonWeeks(s) ? wk : null;
        var money = await ActiveContracts(lines.Select(l => l.PlayerId).ToList(), ct);

        var players = lines.Select(l =>
        {
            money.TryGetValue(l.PlayerId, out var m);
            return (Group: ScoutingScale.GroupFor(l.Player!.PositionGroup), Snaps: l.OffenseSnaps + l.DefenseSnaps, Dto: new TeamPlayerDto(
                l.PlayerId, l.Player.DisplayName, l.Player.Position, PlayerQueries.AgeOn(l.Player.BirthDate, Today),
                m.Apy, m.Through, PlayerQueries.ToSeasonLine(l), m.Team));
        }).ToList();

        var groups = players.GroupBy(p => p.Group)
            .OrderBy(g => GroupOrder.ToList().IndexOf(g.Key) is var i && i >= 0 ? i : 99)
            .Select(g => new TeamGroupDto(g.Key, g.Where(p => HeldBy(p.Dto.ContractTeam, code)).Sum(p => p.Dto.ApyMusd ?? 0),
                g.OrderByDescending(p => p.Snaps).ThenByDescending(p => p.Dto.Line.Games).ThenBy(p => p.Dto.DisplayName)
                    .Select(p => p.Dto).ToList()))
            .ToList();

        // Totals count only contracts this club holds now, so a released player's new deal elsewhere is left out.
        var held = players.Where(p => HeldBy(p.Dto.ContractTeam, code) && p.Dto.ApyMusd is not null).ToList();
        return new TeamRosterDto(code, s, throughWeek, seasons, players.Count,
            held.Sum(p => p.Dto.ApyMusd ?? 0), held.Count, groups);
    }
}
