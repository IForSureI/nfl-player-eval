using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Auth;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Controllers;

[ApiController]
[Route("api/teams")]
[Produces("application/json")]
[Authorize(Policy = Policies.Read)]
public class TeamsController(ITeamQueries teams) : ControllerBase
{
    /// <summary>Every team with a regular-season line in the season, with its players' current-contract APY.</summary>
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<TeamSummaryDto>>> List([FromQuery, Range(1999, 2100)] short? season, CancellationToken ct) =>
        Ok(await teams.ListAsync(season, ct));

    /// <summary>One team's season by position group: each player's line, age and active contract.</summary>
    [HttpGet("{team}")]
    [ProducesResponseType<TeamRosterDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<TeamRosterDto>> Get(
        [RegularExpression("^[A-Za-z]{2,3}$")] string team, [FromQuery, Range(1999, 2100)] short? season, CancellationToken ct)
    {
        var roster = await teams.GetAsync(team, season, ct);
        return roster is null ? NotFound() : Ok(roster);
    }
}
