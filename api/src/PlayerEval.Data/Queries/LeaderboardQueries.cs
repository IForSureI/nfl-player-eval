using Microsoft.EntityFrameworkCore;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Dtos;
using PlayerEval.Core.Entities;

namespace PlayerEval.Data.Queries;

/// <summary>Position boards: usage and EPA efficiency for one regular season.</summary>
public class LeaderboardQueries(PlayerEvalDbContext db) : ILeaderboardQueries
{
    public const int MaxLimit = 200;
    public static readonly IReadOnlyList<string> SortKeys = ["epa_per_play", "total_epa", "volume", "snap_share"];

    private sealed record Definition(
        string VolumeLabel, int DefaultMin,
        Func<PlayerSeason, int> Volume,
        Func<PlayerSeason, double?> TotalEpa,
        IReadOnlyList<(string Name, Func<PlayerSeason, double?> Value)> Extras);

    private static double? Ratio(double num, int den) => den == 0 ? null : num / den;

    private static readonly (string, Func<PlayerSeason, double?>)[] ReceiverExtras =
    [
        ("Target share", s => s.TargetShareAvg),
        ("aDOT", s => Ratio(s.ReceivingAirYards, s.Targets)),
        ("Yds/target", s => Ratio(s.ReceivingYards, s.Targets)),
        ("Rec yds", s => s.ReceivingYards),
        ("Rec TD", s => s.ReceivingTds),
    ];

    private static readonly Dictionary<string, Definition> Definitions = new(StringComparer.OrdinalIgnoreCase)
    {
        ["QB"] = new("Dropbacks", 200, s => s.Attempts + s.SacksSuffered, s => s.PassingEpa,
        [
            ("Cmp%", s => Ratio(s.Completions, s.Attempts)),
            ("Yds/att", s => Ratio(s.PassingYards, s.Attempts)),
            ("Pass TD", s => s.PassingTds),
            ("INT", s => s.Interceptions),
            ("Rush EPA", s => s.RushingEpa),
        ]),
        ["RB"] = new("Carries", 100, s => s.Carries, s => s.RushingEpa,
        [
            ("Yds/carry", s => Ratio(s.RushingYards, s.Carries)),
            ("Rush TD", s => s.RushingTds),
            ("Targets", s => s.Targets),
            ("Rec EPA", s => s.ReceivingEpa),
        ]),
        ["WR"] = new("Targets", 50, s => s.Targets, s => s.ReceivingEpa, ReceiverExtras),
        ["TE"] = new("Targets", 30, s => s.Targets, s => s.ReceivingEpa, ReceiverExtras),
    };

    public static IReadOnlyCollection<string> Positions => Definitions.Keys;

    /// <summary>The board's volume rule for a group, so percentiles use the same qualifying pool.</summary>
    public static bool TryVolume(string group, out string label, out int defaultMin, out Func<PlayerSeason, int> volume)
    {
        if (Definitions.TryGetValue(group, out var def))
        {
            (label, defaultMin, volume) = (def.VolumeLabel, def.DefaultMin, def.Volume);
            return true;
        }
        (label, defaultMin, volume) = ("", 0, _ => 0);
        return false;
    }

    public async Task<LeaderboardDto?> GetAsync(string position, short? season, string? sort, int? minVolume, int limit, CancellationToken ct)
    {
        if (!Definitions.TryGetValue(position, out var def)) return null;
        var pos = position.ToUpperInvariant();
        var sortKey = sort is not null && SortKeys.Contains(sort) ? sort : "epa_per_play";
        var min = Math.Max(0, minVolume ?? def.DefaultMin);
        limit = Math.Clamp(limit, 1, MaxLimit);

        var targetSeason = season ?? await db.PlayerSeasons.MaxAsync(s => (short?)s.Season, ct) ?? 0;

        var rows = await db.PlayerSeasons.AsNoTracking()
            .Where(s => s.Season == targetSeason && s.Player!.PositionGroup == pos)
            .Select(s => new { Line = s, Name = s.Player!.DisplayName })
            .ToListAsync(ct);

        var ids = rows.Select(r => r.Line.PlayerId).ToList();
        var latestGrades = (await db.ScoutReports.AsNoTracking()
                .Where(r => ids.Contains(r.PlayerId))
                .Select(r => new { r.PlayerId, r.ReportDate, r.ScoutReportId, r.OverallGrade })
                .ToListAsync(ct))
            .GroupBy(r => r.PlayerId)
            .ToDictionary(g => g.Key, g => (int)g.OrderByDescending(r => r.ReportDate).ThenByDescending(r => r.ScoutReportId).First().OverallGrade);

        var apy = (await db.Contracts.AsNoTracking()
                .Where(c => c.IsActive && ids.Contains(c.PlayerId))
                .Select(c => new { c.PlayerId, c.ApyMusd, c.YearSigned })
                .ToListAsync(ct))
            .GroupBy(c => c.PlayerId)
            .ToDictionary(g => g.Key, g => g.OrderByDescending(c => c.YearSigned).First().ApyMusd);

        var qualified = rows
            .Select(r => new { r.Line, r.Name, Volume = def.Volume(r.Line), Total = def.TotalEpa(r.Line) })
            .Where(r => r.Volume >= min && r.Volume > 0)
            .Select(r => new
            {
                r.Line, r.Name, r.Volume, r.Total,
                PerPlay = r.Total is null ? (double?)null : r.Total / r.Volume,
            });

        var ordered = sortKey switch
        {
            "total_epa" => qualified.OrderByDescending(r => r.Total ?? double.MinValue),
            "volume" => qualified.OrderByDescending(r => r.Volume),
            "snap_share" => qualified.OrderByDescending(r => r.Line.OffensePctAvg ?? -1m),
            _ => qualified.OrderByDescending(r => r.PerPlay ?? double.MinValue),
        };

        var result = ordered.ThenBy(r => r.Name).Take(limit).Select((r, i) => new LeaderboardRowDto(
            i + 1, r.Line.PlayerId, r.Name, r.Line.Team, r.Line.Games, r.Line.OffenseSnaps, r.Line.OffensePctAvg,
            r.Volume, r.PerPlay, r.Total,
            def.Extras.ToDictionary(e => e.Name, e => e.Value(r.Line)),
            latestGrades.TryGetValue(r.Line.PlayerId, out var g) ? g : null,
            apy.GetValueOrDefault(r.Line.PlayerId))).ToList();

        return new LeaderboardDto(pos, targetSeason, sortKey, def.VolumeLabel, min, def.Extras.Select(e => e.Name).ToList(), result);
    }
}
