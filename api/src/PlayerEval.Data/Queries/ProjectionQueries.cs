using Microsoft.EntityFrameworkCore;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Dtos;
using PlayerEval.Core.Entities;

namespace PlayerEval.Data.Queries;

public class ProjectionQueries(PlayerEvalDbContext db) : IProjectionQueries
{
    public const int MaxLimit = 200;

    public static readonly IReadOnlyDictionary<string, string> Labels = new Dictionary<string, string>
    {
        ["target_share"] = "Target share",
        ["carry_share"] = "Carry share",
        ["epa_per_play"] = "EPA per play",
    };

    public async Task<IReadOnlyList<ProjectionRunDto>> ListRunsAsync(CancellationToken ct) =>
        (await db.ProjectionRuns.AsNoTracking().Include(r => r.Metrics)
            .OrderByDescending(r => r.ProjectionRunId).ToListAsync(ct))
        .Select(ToDto).ToList();

    public async Task<bool> ActivateAsync(int runId, CancellationToken ct)
    {
        if (!await db.ProjectionRuns.AnyAsync(r => r.ProjectionRunId == runId, ct)) return false;
        // Deactivate first, then activate, inside one transaction: the database allows one active run.
        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            await db.ProjectionRuns.Where(r => r.IsActive && r.ProjectionRunId != runId)
                .ExecuteUpdateAsync(u => u.SetProperty(r => r.IsActive, false), ct);
            await db.ProjectionRuns.Where(r => r.ProjectionRunId == runId)
                .ExecuteUpdateAsync(u => u.SetProperty(r => r.IsActive, true), ct);
            await tx.CommitAsync(ct);
        });
        return true;
    }

    public async Task<PlayerProjectionsDto> GetForPlayerAsync(string playerId, CancellationToken ct)
    {
        var run = await ActiveRun(ct);
        if (run is null) return new PlayerProjectionsDto(playerId, null, []);
        var rows = await db.PlayerProjections.AsNoTracking()
            .Where(p => p.ProjectionRunId == run.ProjectionRunId && p.PlayerId == playerId)
            .ToListAsync(ct);
        var metrics = run.Metrics.ToDictionary(m => m.Metric);
        var order = Labels.Keys.ToList();
        return new PlayerProjectionsDto(playerId, ToDto(run), rows
            .Where(r => metrics.ContainsKey(r.Metric))
            .OrderBy(r => order.IndexOf(r.Metric))
            .Select(r => new PlayerProjectionDto(r.Metric, Label(r.Metric), r.Season, r.Projected, r.BandLow, r.BandHigh,
                r.LastSeasonValue, r.LastSeasonVolume, ToDto(metrics[r.Metric])))
            .ToList());
    }

    public async Task<ProjectionBoardDto?> GetBoardAsync(string metric, string? position, int limit, CancellationToken ct)
    {
        if (!Labels.ContainsKey(metric)) return null;
        var run = await ActiveRun(ct);
        var validation = run?.Metrics.FirstOrDefault(m => m.Metric == metric);
        if (run is null || validation is null) return null;
        limit = Math.Clamp(limit, 1, MaxLimit);
        var pos = position?.Trim().ToUpperInvariant();

        var query = db.PlayerProjections.AsNoTracking()
            .Where(p => p.ProjectionRunId == run.ProjectionRunId && p.Metric == metric);
        if (!string.IsNullOrEmpty(pos)) query = query.Where(p => p.PositionGroup == pos);
        var rows = await query
            .Select(p => new { p.PlayerId, p.Player!.DisplayName, p.Player.LatestTeam, p.PositionGroup, p.Projected, p.BandLow, p.BandHigh, p.LastSeasonValue, p.LastSeasonVolume })
            .ToListAsync(ct);

        var ranked = rows.OrderByDescending(r => r.Projected).ThenBy(r => r.DisplayName).Take(limit)
            .Select((r, i) => new ProjectionRowDto(i + 1, r.PlayerId, r.DisplayName, r.LatestTeam, r.PositionGroup,
                r.Projected, r.BandLow, r.BandHigh, r.LastSeasonValue, r.LastSeasonVolume))
            .ToList();
        return new ProjectionBoardDto(metric, Label(metric), pos, run.TargetSeason, ToDto(validation), ranked);
    }

    private Task<ProjectionRun?> ActiveRun(CancellationToken ct) =>
        db.ProjectionRuns.AsNoTracking().Include(r => r.Metrics).FirstOrDefaultAsync(r => r.IsActive, ct);

    private static string Label(string metric) => Labels.TryGetValue(metric, out var l) ? l : metric;

    private static ProjectionMetricDto ToDto(ProjectionMetric m) => new(
        m.Metric, Label(m.Metric), m.NTrain, m.NValidation, m.ModelMae, m.BaselineMae, m.ModelMae < m.BaselineMae,
        m.BandLow, m.BandHigh, m.BandCoverage);

    private static ProjectionRunDto ToDto(ProjectionRun r) => new(
        r.ProjectionRunId, r.ModelName, r.TargetSeason, r.TrainPairs, r.ValidationPair, r.Notes,
        DateTime.SpecifyKind(r.CreatedAtUtc, DateTimeKind.Utc), r.IsActive,
        r.Metrics.OrderBy(m => Labels.Keys.ToList().IndexOf(m.Metric)).Select(ToDto).ToList());
}
