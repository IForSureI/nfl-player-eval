using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PlayerEval.Api.Auth;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Auth;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Controllers;

[ApiController]
[Route("api/users")]
[Produces("application/json")]
[Authorize(Policy = Policies.ManageUsers)]
public class UsersController(IUserService users) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<UserDto>>> List(CancellationToken ct) => Ok(await users.ListAsync(ct));

    [HttpPost]
    [ProducesResponseType<UserDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<UserDto>> Create([FromBody] CreateUserRequest request, CancellationToken ct)
    {
        var result = await users.CreateAsync(request, ct);
        if (result.Errors is not null) return this.Invalid(result.Errors);
        return Created($"/api/users/{result.Value!.UserId}", result.Value);
    }

    /// <summary>Change display name, role, active flag or password. Deactivated users cannot sign in and their tokens stop working.</summary>
    [HttpPut("{id:int}")]
    public async Task<ActionResult<UserDto>> Update(int id, [FromBody] UpdateUserRequest request, CancellationToken ct)
    {
        var result = await users.UpdateAsync(id, request, User.ToActor(), ct);
        if (result.NotFound) return NotFound();
        if (result.Errors is not null) return this.Invalid(result.Errors);
        return Ok(result.Value);
    }
}
