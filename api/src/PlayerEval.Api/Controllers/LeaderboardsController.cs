using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PlayerEval.Core.Auth;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Dtos;
using PlayerEval.Data.Queries;

namespace PlayerEval.Api.Controllers;

[ApiController]
[Route("api/leaderboards")]
[Produces("application/json")]
[Authorize(Policy = Policies.Read)]
public class LeaderboardsController(ILeaderboardQueries boards) : ControllerBase
{
    /// <summary>
    /// Position board for one regular season. Positions: QB, RB, WR, TE.
    /// Sort: epa_per_play (default), total_epa, volume, snap_share.
    /// </summary>
    [HttpGet("{position}")]
    [ProducesResponseType<LeaderboardDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<LeaderboardDto>> Get(
        string position,
        [FromQuery, Range(1999, 2100)] short? season,
        [FromQuery] string? sort,
        [FromQuery, Range(0, 2000)] int? minVolume,
        [FromQuery, Range(1, 200)] int limit = 50,
        CancellationToken ct = default)
    {
        if (sort is not null && !LeaderboardQueries.SortKeys.Contains(sort))
        {
            ModelState.AddModelError(nameof(sort), $"Sort must be one of: {string.Join(", ", LeaderboardQueries.SortKeys)}.");
            return ValidationProblem(ModelState);
        }
        var board = await boards.GetAsync(position, season, sort, minVolume, limit, ct);
        return board is null
            ? Problem(statusCode: 404, title: "Unsupported position", detail: $"Boards exist for: {string.Join(", ", LeaderboardQueries.Positions)}.")
            : Ok(board);
    }
}
