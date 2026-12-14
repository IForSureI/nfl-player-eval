using Microsoft.EntityFrameworkCore;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Dtos;
using PlayerEval.Core.Entities;

namespace PlayerEval.Data.Queries;

/// <summary>
/// Percentile ranks within a position group and the closest seasons by other players. The pool for a
/// season is every player at the position board's minimum volume, prorated by weeks played when the
/// season is still in progress. Comparable seasons come from every loaded season's pool.
/// </summary>
public class PercentileQueries(PlayerEvalDbContext db) : IPercentileQueries
{
    public const int ComparableCount = 5;

    public sealed record Metric(string Key, string Label, Func<PlayerSeason, double?> Value, bool LowerIsBetter = false, bool Neutral = false);

    private static double? Ratio(double num, int den) => den == 0 ? null : num / den;

    private static readonly Metric SnapShare = new("snap_share", "Snap share", s => (double?)s.OffensePctAvg);

    private static readonly Metric[] Receiver =
    [
        new("targets", "Targets", s => s.Targets),
        new("target_share", "Target share", s => s.TargetShareAvg),
        new("epa_per_target", "EPA per target", s => s.ReceivingEpa is double e ? Ratio(e, s.Targets) : null),
        new("yards_per_target", "Yards per target", s => Ratio(s.ReceivingYards, s.Targets)),
        new("catch_rate", "Catch rate", s => Ratio(s.Receptions, s.Targets)),
        new("adot", "Depth of target", s => Ratio(s.ReceivingAirYards, s.Targets), Neutral: true),
        SnapShare,
    ];

    /// <summary>Metrics per group. Volume comes first, then efficiency, then role.</summary>
    public static readonly IReadOnlyDictionary<string, Metric[]> Metrics = new Dictionary<string, Metric[]>
    {
        ["QB"] =
        [
            new("dropbacks", "Dropbacks", s => s.Attempts + s.SacksSuffered),
            new("epa_per_dropback", "EPA per dropback", s => s.PassingEpa is double e ? Ratio(e, s.Attempts + s.SacksSuffered) : null),
            new("completion_pct", "Completion rate", s => Ratio(s.Completions, s.Attempts)),
            new("yards_per_attempt", "Yards per attempt", s => Ratio(s.PassingYards, s.Attempts)),
            new("td_rate", "Touchdown rate", s => Ratio(s.PassingTds, s.Attempts)),
            new("int_rate", "Interception rate", s => Ratio(s.Interceptions, s.Attempts), LowerIsBetter: true),
            new("sack_rate", "Sack rate", s => Ratio(s.SacksSuffered, s.Attempts + s.SacksSuffered), LowerIsBetter: true),
        ],
        ["RB"] =
        [
            new("carries", "Carries", s => s.Carries),
            new("epa_per_carry", "EPA per carry", s => s.RushingEpa is double e ? Ratio(e, s.Carries) : null),
            new("yards_per_carry", "Yards per carry", s => Ratio(s.RushingYards, s.Carries)),
            new("targets", "Targets", s => s.Targets),
            new("rec_epa_per_target", "EPA per target", s => s.ReceivingEpa is double e ? Ratio(e, s.Targets) : null),
            SnapShare,
        ],
        ["WR"] = Receiver,
        ["TE"] = Receiver,
    };

    /// <summary>Share of the pool below the value, counting ties as half. Flipped when lower is better.</summary>
    public static int? Percentile(IReadOnlyList<double> pool, double? value, bool lowerIsBetter)
    {
        if (value is not double v || pool.Count == 0) return null;
        var below = pool.Count(x => x < v);
        var equal = pool.Count(x => x == v);
        var pct = (below + 0.5 * equal) / pool.Count * 100;
        return (int)Math.Round(lowerIsBetter ? 100 - pct : pct, MidpointRounding.AwayFromZero);
    }

    public async Task<PlayerPercentilesDto?> GetAsync(string playerId, short? season, CancellationToken ct)
    {
        var player = await db.Players.AsNoTracking().FirstOrDefaultAsync(p => p.PlayerId == playerId, ct);
        var group = player?.PositionGroup?.ToUpperInvariant();
        if (group is null || !Metrics.TryGetValue(group, out var metrics)
            || !LeaderboardQueries.TryVolume(group, out var volumeLabel, out var defaultMin, out var volume))
            return null;

        var playerSeasons = await db.PlayerSeasons.AsNoTracking().Where(s => s.PlayerId == playerId)
            .Select(s => s.Season).OrderByDescending(s => s).ToListAsync(ct);
        var target = season ?? (playerSeasons.Count > 0 ? playerSeasons[0] : (short?)null);
        if (target is not short seasonKey || !playerSeasons.Contains(seasonKey)) return null;

        var all = await db.PlayerSeasons.AsNoTracking()
            .Where(s => s.Player!.PositionGroup == group)
            .Select(s => new { Line = s, Name = s.Player!.DisplayName })
            .ToListAsync(ct);

        // A season in progress uses the same minimum scaled by the weeks played so far.
        var lastWeeks = await db.PlayerWeeks.AsNoTracking().GroupBy(w => w.Season)
            .Select(g => new { Season = g.Key, Week = g.Max(w => (int)w.Week) }).ToListAsync(ct);
        int MinFor(short s)
        {
            var full = PlayerQueries.RegularSeasonWeeks(s);
            var week = lastWeeks.FirstOrDefault(x => x.Season == s)?.Week ?? full;
            return week >= full ? defaultMin : (int)Math.Round(defaultMin * (double)week / full);
        }

        var qualified = all.Where(r => volume(r.Line) >= MinFor(r.Line.Season) && volume(r.Line) > 0).ToList();
        var pool = qualified.Where(r => r.Line.Season == seasonKey).Select(r => r.Line).ToList();
        var mine = all.Single(r => r.Line.PlayerId == playerId && r.Line.Season == seasonKey).Line;
        var min = MinFor(seasonKey);

        var results = metrics.Select(m =>
        {
            var values = pool.Select(m.Value).OfType<double>().ToList();
            var v = m.Value(mine);
            return new PercentileDto(m.Key, m.Label, v, Percentile(values, v, m.LowerIsBetter), m.LowerIsBetter, m.Neutral);
        }).ToList();

        return new PlayerPercentilesDto(playerId, seasonKey, group, volumeLabel, min, pool.Count,
            volume(mine) >= min && volume(mine) > 0, playerSeasons, results,
            Comparables(metrics, mine, qualified.Where(r => r.Line.PlayerId != playerId).Select(r => (r.Line, r.Name)).ToList()));
    }

    /// <summary>
    /// Nearest seasons by Euclidean distance on z-scores. Each metric is standardized over every qualified
    /// season in the group, so volume and efficiency count the same.
    /// </summary>
    public static IReadOnlyList<ComparableSeasonDto> Comparables(Metric[] metrics, PlayerSeason mine, List<(PlayerSeason Line, string Name)> others)
    {
        if (others.Count == 0) return [];
        var stats = metrics.Select(m =>
        {
            var v = others.Select(o => m.Value(o.Line)).OfType<double>().Append(m.Value(mine) ?? double.NaN).Where(x => !double.IsNaN(x)).ToList();
            var mean = v.Average();
            var sd = Math.Sqrt(v.Sum(x => (x - mean) * (x - mean)) / Math.Max(v.Count - 1, 1));
            return (Mean: mean, Sd: sd > 0 ? sd : 1);
        }).ToArray();

        double? Z(int i, PlayerSeason s) => metrics[i].Value(s) is double v ? (v - stats[i].Mean) / stats[i].Sd : null;
        var me = metrics.Select((_, i) => Z(i, mine)).ToArray();

        return others
            .Select(o =>
            {
                double sum = 0;
                var used = 0;
                for (var i = 0; i < metrics.Length; i++)
                {
                    if (me[i] is not double a || Z(i, o.Line) is not double b) continue;
                    sum += (a - b) * (a - b);
                    used++;
                }
                return (o, Distance: used == 0 ? double.MaxValue : Math.Sqrt(sum / used));
            })
            .OrderBy(x => x.Distance).ThenBy(x => x.o.Name)
            .Take(ComparableCount)
            .Select(x => new ComparableSeasonDto(x.o.Line.PlayerId, x.o.Name, x.o.Line.Season, x.o.Line.Team,
                Math.Round(x.Distance, 3), metrics.ToDictionary(m => m.Key, m => m.Value(x.o.Line))))
            .ToList();
    }
}
