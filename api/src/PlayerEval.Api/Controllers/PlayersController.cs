using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PlayerEval.Core.Auth;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Controllers;

[ApiController]
[Route("api/players")]
[Produces("application/json")]
[Authorize(Policy = Policies.Read)]
public class PlayersController(IPlayerQueries players, IScoutReportService reports, IProjectionQueries projections, IPercentileQueries percentiles) : ControllerBase
{
    /// <summary>Search players by name, position (group or exact position) and current team.</summary>
    [HttpGet]
    public async Task<ActionResult<PagedResult<PlayerSummaryDto>>> Search(
        [FromQuery, StringLength(60)] string? q,
        [FromQuery, RegularExpression("^[A-Za-z]{1,4}$")] string? position,
        [FromQuery, RegularExpression("^[A-Za-z]{2,3}$")] string? team,
        [FromQuery, Range(1, 10_000)] int page = 1,
        [FromQuery, Range(1, 100)] int pageSize = 25,
        CancellationToken ct = default) =>
        Ok(await players.SearchAsync(new PlayerSearchQuery(q, position, team, page, pageSize), ct));

    /// <summary>Bio, last three regular seasons, weekly usage for the latest season, contracts and scout reports.</summary>
    [HttpGet("{playerId}")]
    [ProducesResponseType<PlayerProfileDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PlayerProfileDto>> Get([RegularExpression(Ids.GsisPattern)] string playerId, CancellationToken ct)
    {
        var profile = await players.GetProfileAsync(playerId, ct);
        return profile is null ? NotFound() : Ok(profile);
    }

    /// <summary>All scout reports for a player, newest first.</summary>
    [HttpGet("{playerId}/scout-reports")]
    public async Task<ActionResult<IReadOnlyList<ScoutReportDto>>> ScoutReports([RegularExpression(Ids.GsisPattern)] string playerId, CancellationToken ct) =>
        Ok(await reports.ListForPlayerAsync(playerId, ct));

    /// <summary>
    /// Next-season projections for a player from the active model run, with the 80% error band and the
    /// model's validation error next to the naive last-season baseline.
    /// </summary>
    [HttpGet("{playerId}/projections")]
    public async Task<ActionResult<PlayerProjectionsDto>> Projections([RegularExpression(Ids.GsisPattern)] string playerId, CancellationToken ct) =>
        Ok(await projections.GetForPlayerAsync(playerId, ct));

    /// <summary>
    /// Percentile ranks among the player's position group for one season (default: his latest), and the
    /// five closest seasons by other players. QB, RB, WR and TE only.
    /// </summary>
    [HttpGet("{playerId}/percentiles")]
    [ProducesResponseType<PlayerPercentilesDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PlayerPercentilesDto>> Percentiles(
        [RegularExpression(Ids.GsisPattern)] string playerId, [FromQuery, Range(1999, 2100)] short? season, CancellationToken ct)
    {
        var result = await percentiles.GetAsync(playerId, season, ct);
        return result is null ? NotFound() : Ok(result);
    }
}

internal static class Ids
{
    /// <summary>nflverse gsis_id, for example 00-0036442.</summary>
    public const string GsisPattern = @"^\d{2}-\d{7}$";
}
