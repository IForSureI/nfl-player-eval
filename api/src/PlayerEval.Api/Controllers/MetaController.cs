using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PlayerEval.Core.Auth;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Controllers;

[ApiController]
[Route("api/meta")]
[Produces("application/json")]
[Authorize(Policy = Policies.Read)]
public class MetaController(IPlayerQueries players) : ControllerBase
{
    /// <summary>Teams, position groups and seasons present in the database.</summary>
    [HttpGet("filters")]
    public async Task<ActionResult<FiltersDto>> Filters(CancellationToken ct) => Ok(await players.GetFiltersAsync(ct));

    /// <summary>Latest ETL load per source: URL, pull time and row counts.</summary>
    [HttpGet("data-loads")]
    public async Task<ActionResult<IReadOnlyList<DataLoadDto>>> DataLoads(CancellationToken ct) =>
        Ok(await players.GetLatestDataLoadsAsync(ct));
}
