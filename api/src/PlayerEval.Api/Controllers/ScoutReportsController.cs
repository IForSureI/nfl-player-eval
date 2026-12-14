using Microsoft.AspNetCore.Mvc;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Dtos;
using PlayerEval.Core.Scouting;

namespace PlayerEval.Api.Controllers;

[ApiController]
[Route("api/scout-reports")]
[Produces("application/json")]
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
    [ProducesResponseType<ScoutReportDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<ScoutReportDto>> Create([FromBody] ScoutReportRequest request, CancellationToken ct)
    {
        var result = await reports.CreateAsync(request, ct);
        if (result.Errors is not null) return Invalid(result.Errors);
        return CreatedAtAction(nameof(Get), new { id = result.Value!.ScoutReportId }, result.Value);
    }

    [HttpPut("{id:int}")]
    [ProducesResponseType<ScoutReportDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ScoutReportDto>> Update(int id, [FromBody] ScoutReportRequest request, CancellationToken ct)
    {
        var result = await reports.UpdateAsync(id, request, ct);
        if (result.NotFound) return NotFound();
        if (result.Errors is not null) return Invalid(result.Errors);
        return Ok(result.Value);
    }

    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct) =>
        await reports.DeleteAsync(id, ct) ? NoContent() : NotFound();

    private ActionResult Invalid(IReadOnlyDictionary<string, string[]> errors) =>
        ValidationProblem(new ValidationProblemDetails(errors.ToDictionary(e => e.Key, e => e.Value)));
}
