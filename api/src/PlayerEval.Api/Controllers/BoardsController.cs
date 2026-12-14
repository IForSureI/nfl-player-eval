using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PlayerEval.Api.Auth;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Auth;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Controllers;

/// <summary>Draft and free-agent preference boards. Everyone signed in can read. Scouts and Admins edit.</summary>
[ApiController]
[Route("api/boards")]
[Produces("application/json")]
[Authorize(Policy = Policies.Read)]
public class BoardsController(IBoardService boards, ILogger<BoardsController> logger) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<BoardSummaryDto>>> List(CancellationToken ct) => Ok(await boards.ListAsync(ct));

    /// <summary>Tiers and ranked entries, each with the scout grade roll-up and current contract APY.</summary>
    [HttpGet("{id:int}")]
    public async Task<ActionResult<BoardDto>> Get(int id, CancellationToken ct)
    {
        var board = await boards.GetAsync(id, ct);
        return board is null ? NotFound() : Ok(board);
    }

    /// <summary>Every add, move and remove on the board, newest first.</summary>
    [HttpGet("{id:int}/history")]
    public async Task<ActionResult<IReadOnlyList<BoardHistoryDto>>> History(int id, CancellationToken ct)
    {
        var history = await boards.HistoryAsync(id, ct);
        return history is null ? NotFound() : Ok(history);
    }

    [HttpPost]
    [Authorize(Policy = Policies.EditBoards)]
    [ProducesResponseType<BoardDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<BoardDto>> Create([FromBody] CreateBoardRequest request, CancellationToken ct)
    {
        var result = await boards.CreateAsync(request, User.ToActor(), ct);
        if (result.Errors is not null) return this.Invalid(result.Errors);
        return CreatedAtAction(nameof(Get), new { id = result.Value!.BoardId }, result.Value);
    }

    [HttpPost("{id:int}/tiers")]
    [Authorize(Policy = Policies.EditBoards)]
    public Task<ActionResult<BoardDto>> AddTier(int id, [FromBody] AddTierRequest request, CancellationToken ct) =>
        Respond(boards.AddTierAsync(id, request, User.ToActor(), ct));

    [HttpPost("{id:int}/entries")]
    [Authorize(Policy = Policies.EditBoards)]
    public Task<ActionResult<BoardDto>> AddEntry(int id, [FromBody] AddEntryRequest request, CancellationToken ct) =>
        Respond(boards.AddEntryAsync(id, request, User.ToActor(), ct));

    /// <summary>Move an entry to a tier and a 1-based position inside it. Logged to the board history.</summary>
    [HttpPost("{id:int}/entries/{entryId:int}/move")]
    [Authorize(Policy = Policies.EditBoards)]
    public Task<ActionResult<BoardDto>> Move(int id, int entryId, [FromBody] MoveEntryRequest request, CancellationToken ct) =>
        Respond(boards.MoveEntryAsync(id, entryId, request, User.ToActor(), ct));

    [HttpDelete("{id:int}/entries/{entryId:int}")]
    [Authorize(Policy = Policies.EditBoards)]
    public Task<ActionResult<BoardDto>> RemoveEntry(int id, int entryId, CancellationToken ct) =>
        Respond(boards.RemoveEntryAsync(id, entryId, User.ToActor(), ct));

    /// <summary>Delete a board with its tiers, entries and history. Only its creator or an Admin may.</summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = Policies.EditBoards)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var result = await boards.DeleteAsync(id, User.ToActor(), ct);
        if (result.NotFound) return NotFound();
        if (result.Forbidden) return Forbid();
        logger.LogInformation("Board {BoardId} deleted by {Username}", id, User.ToActor().Username);
        return NoContent();
    }

    private async Task<ActionResult<BoardDto>> Respond(Task<WriteResult<BoardDto>> work)
    {
        var result = await work;
        if (result.NotFound) return NotFound();
        if (result.Errors is not null) return this.Invalid(result.Errors);
        return Ok(result.Value);
    }
}
