using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PlayerEval.Api.Auth;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Auth;
using PlayerEval.Core.Dtos;
using PlayerEval.Core.Scouting;

namespace PlayerEval.Api.Controllers;

[ApiController]
[Route("api/scout-reports")]
[Produces("application/json")]
[Authorize(Policy = Policies.Read)]
public class ScoutReportsController(IScoutReportService reports) : ControllerBase
{
    /// <summary>Grade scale, projections and the trait list for each position group.</summary>
    [HttpGet("config")]
    public ActionResult<ScoutingConfigDto> Config() =>
        Ok(new ScoutingConfigDto(ScoutingScale.MinGrade, ScoutingScale.MaxGrade, ScoutingScale.Step,
            ScoutingScale.Projections, ScoutingScale.TraitsByGroup));

    [HttpGet("{id:int}")]
    [ProducesResponseType<ScoutReportDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ScoutReportDto>> Get(int id, CancellationToken ct)
    {
        var report = await reports.GetAsync(id, ct);
        return report is null ? NotFound() : Ok(report);
    }

    /// <summary>Create a report. Grades are 20 to 80 in steps of 5. Traits must belong to the player's position group.</summary>
    [HttpPost]
    [Authorize(Policy = Policies.WriteScoutReports)]
    [ProducesResponseType<ScoutReportDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<ScoutReportDto>> Create([FromBody] ScoutReportRequest request, CancellationToken ct)
    {
        var result = await reports.CreateAsync(request, User.ToActor(), ct);
        if (result.Errors is not null) return this.Invalid(result.Errors);
        return CreatedAtAction(nameof(Get), new { id = result.Value!.ScoutReportId }, result.Value);
    }

    /// <summary>Scouts can update only their own reports. Admins can update any report.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = Policies.WriteScoutReports)]
    [ProducesResponseType<ScoutReportDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ScoutReportDto>> Update(int id, [FromBody] ScoutReportRequest request, CancellationToken ct)
    {
        var result = await reports.UpdateAsync(id, request, User.ToActor(), ct);
        if (result.NotFound) return NotFound();
        if (result.Forbidden) return Forbid();
        if (result.Errors is not null) return this.Invalid(result.Errors);
        return Ok(result.Value);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Policy = Policies.WriteScoutReports)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var result = await reports.DeleteAsync(id, User.ToActor(), ct);
        if (result.NotFound) return NotFound();
        return result.Forbidden ? Forbid() : NoContent();
    }
}
