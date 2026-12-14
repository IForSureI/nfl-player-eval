using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Auth;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Controllers;

[ApiController]
[Route("api/projections")]
[Produces("application/json")]
[Authorize(Policy = Policies.Read)]
public class ProjectionsController(IProjectionQueries projections) : ControllerBase
{
    /// <summary>Model runs, newest first, each with validation error and the baseline's error per metric.</summary>
    [HttpGet("runs")]
    public async Task<ActionResult<IReadOnlyList<ProjectionRunDto>>> Runs(CancellationToken ct) =>
        Ok(await projections.ListRunsAsync(ct));

    /// <summary>Make a run the one the app shows. Analysts and Admins only.</summary>
    [HttpPost("runs/{id:int}/activate")]
    [Authorize(Policy = Policies.ManageProjections)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Activate(int id, CancellationToken ct) =>
        await projections.ActivateAsync(id, ct) ? NoContent() : NotFound();

    /// <summary>Projected leaders for one metric from the active run. Metrics: target_share, carry_share, epa_per_play.</summary>
    [HttpGet]
    [ProducesResponseType<ProjectionBoardDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ProjectionBoardDto>> Board(
        [FromQuery, Required, RegularExpression("^[a-z_]{1,20}$")] string metric,
        [FromQuery, RegularExpression("^[A-Za-z]{2}$")] string? position,
        [FromQuery, Range(1, 200)] int limit = 50,
        CancellationToken ct = default)
    {
        var board = await projections.GetBoardAsync(metric, position, limit, ct);
        return board is null
            ? Problem(statusCode: 404, title: "No projections", detail: "Unknown metric or no active projection run.")
            : Ok(board);
    }
}
