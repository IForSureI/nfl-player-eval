using Microsoft.EntityFrameworkCore;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Auth;
using PlayerEval.Core.Dtos;
using PlayerEval.Core.Entities;
using PlayerEval.Core.Scouting;

namespace PlayerEval.Data.Queries;

public class ScoutReportService(PlayerEvalDbContext db, TimeProvider clock) : IScoutReportService
{
    /// <summary>
    /// The latest calendar date anywhere on earth (UTC+14). A scout's "today" is never rejected as
    /// a future date, whatever their time zone.
    /// </summary>
    private DateOnly Today => DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime.AddHours(14));

    public async Task<IReadOnlyList<ScoutReportDto>> ListForPlayerAsync(string playerId, CancellationToken ct) =>
        (await Reports().Where(r => r.PlayerId == playerId).ToListAsync(ct))
            .OrderByDescending(r => r.ReportDate).ThenByDescending(r => r.ScoutReportId)
            .Select(ToDto).ToList();

    public async Task<ScoutReportDto?> GetAsync(int id, CancellationToken ct)
    {
        var r = await Reports().FirstOrDefaultAsync(x => x.ScoutReportId == id, ct);
        return r is null ? null : ToDto(r);
    }

    public async Task<WriteResult<ScoutReportDto>> CreateAsync(ScoutReportRequest request, Actor actor, CancellationToken ct)
    {
        request.Author = actor.DisplayName;
        var playerId = request.PlayerId?.Trim();
        var player = string.IsNullOrEmpty(playerId)
            ? null
            : await db.Players.AsNoTracking().FirstOrDefaultAsync(p => p.PlayerId == playerId, ct);
        if (player is null)
            return WriteResult<ScoutReportDto>.Invalid(new Dictionary<string, string[]>
            {
                ["playerId"] = [string.IsNullOrEmpty(playerId) ? "Player is required." : "Unknown player."],
            });

        var group = ScoutingScale.GroupFor(player.PositionGroup);
        var errors = ScoutReportValidator.Validate(request, group, Today);
        if (errors.Count > 0) return WriteResult<ScoutReportDto>.Invalid(errors);

        var now = clock.GetUtcNow().UtcDateTime;
        var report = new ScoutReport
        {
            PlayerId = player.PlayerId, PositionGroup = group, CreatedAtUtc = now, AuthorUserId = actor.UserId,
        };
        Apply(report, request, group, now);
        db.ScoutReports.Add(report);
        await db.SaveChangesAsync(ct);
        return WriteResult<ScoutReportDto>.Ok((await GetAsync(report.ScoutReportId, ct))!);
    }

    public async Task<WriteResult<ScoutReportDto>> UpdateAsync(int id, ScoutReportRequest request, Actor actor, CancellationToken ct)
    {
        var report = await db.ScoutReports.Include(r => r.Traits).FirstOrDefaultAsync(r => r.ScoutReportId == id, ct);
        if (report is null) return WriteResult<ScoutReportDto>.Missing();
        if (!CanChange(report, actor)) return WriteResult<ScoutReportDto>.Denied();
        // An Admin editing someone else's report keeps the original author.
        request.Author = report.AuthorUserId == actor.UserId ? actor.DisplayName : report.Author;

        if (request.PlayerId is not null && request.PlayerId.Trim() != report.PlayerId)
            return WriteResult<ScoutReportDto>.Invalid(new Dictionary<string, string[]>
            {
                ["playerId"] = ["A report cannot be moved to a different player."],
            });

        var errors = ScoutReportValidator.Validate(request, report.PositionGroup, Today);
        if (errors.Count > 0) return WriteResult<ScoutReportDto>.Invalid(errors);

        Apply(report, request, report.PositionGroup, clock.GetUtcNow().UtcDateTime);
        await db.SaveChangesAsync(ct);
        return WriteResult<ScoutReportDto>.Ok((await GetAsync(id, ct))!);
    }

    public async Task<WriteResult<bool>> DeleteAsync(int id, Actor actor, CancellationToken ct)
    {
        var report = await db.ScoutReports.FirstOrDefaultAsync(r => r.ScoutReportId == id, ct);
        if (report is null) return WriteResult<bool>.Missing();
        if (!CanChange(report, actor)) return WriteResult<bool>.Denied();
        db.ScoutReports.Remove(report);
        await db.SaveChangesAsync(ct);
        return WriteResult<bool>.Ok(true);
    }

    /// <summary>Scouts change only their own reports. Admins can change any report.</summary>
    public static bool CanChange(ScoutReport report, Actor actor) =>
        actor.IsAdmin || (actor.Role == Roles.Scout && report.AuthorUserId == actor.UserId);

    private IQueryable<ScoutReport> Reports() =>
        db.ScoutReports.AsNoTracking().Include(r => r.Traits).Include(r => r.Player);

    /// <summary>Copies validated fields. Trait names are stored in the catalog's spelling.</summary>
    private static void Apply(ScoutReport report, ScoutReportRequest r, string group, DateTime now)
    {
        var catalog = ScoutingScale.TraitsByGroup[group];
        report.Author = r.Author!.Trim();
        report.ReportDate = r.ReportDate!.Value;
        report.OverallGrade = (byte)r.OverallGrade!.Value;
        report.Projection = r.Projection!;
        report.Summary = string.IsNullOrWhiteSpace(r.Summary) ? null : r.Summary.Trim();
        report.UpdatedAtUtc = now;
        report.Traits.Clear();
        foreach (var t in r.Traits!)
        {
            var name = catalog.First(c => string.Equals(c, t.Trait, StringComparison.OrdinalIgnoreCase));
            report.Traits.Add(new ScoutReportTrait { Trait = name, Grade = (byte)t.Grade });
        }
    }

    private static ScoutReportDto ToDto(ScoutReport r)
    {
        var order = ScoutingScale.TraitsByGroup[r.PositionGroup];
        return new ScoutReportDto(
            r.ScoutReportId, r.PlayerId, r.Player?.DisplayName ?? r.PlayerId, r.Author, r.AuthorUserId, r.ReportDate, r.PositionGroup,
            r.OverallGrade, r.Projection, r.Summary,
            r.Traits.OrderBy(t => IndexOf(order, t.Trait)).Select(t => new TraitGradeDto(t.Trait, t.Grade)).ToList(),
            DateTime.SpecifyKind(r.CreatedAtUtc, DateTimeKind.Utc), DateTime.SpecifyKind(r.UpdatedAtUtc, DateTimeKind.Utc));
    }

    private static int IndexOf(IReadOnlyList<string> list, string value)
    {
        for (var i = 0; i < list.Count; i++)
            if (list[i] == value) return i;
        return int.MaxValue;
    }
}
