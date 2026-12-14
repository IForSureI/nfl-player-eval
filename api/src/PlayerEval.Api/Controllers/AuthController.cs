using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using PlayerEval.Api.Auth;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Controllers;

[ApiController]
[Route("api/auth")]
[Produces("application/json")]
public class AuthController(IUserService users, TokenService tokens) : ControllerBase
{
    /// <summary>Exchange a username and password for a bearer token. Rate limited per client address.</summary>
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("login")]
    [ProducesResponseType<LoginResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<LoginResponse>> Login([FromBody] LoginRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Username) || string.IsNullOrEmpty(request.Password)
            || request.Username.Length > 50 || request.Password.Length > 128)
            return Problem(statusCode: 401, title: "Sign-in failed", detail: "Username or password is incorrect.");
        var user = await users.AuthenticateAsync(request.Username, request.Password, ct);
        return user is null
            ? Problem(statusCode: 401, title: "Sign-in failed", detail: "Username or password is incorrect.")
            : Ok(tokens.Issue(user));
    }

    /// <summary>The signed-in user.</summary>
    [HttpGet("me")]
    public async Task<ActionResult<UserDto>> Me(CancellationToken ct)
    {
        var user = await users.GetAsync(User.ToActor().UserId, ct);
        return user is null ? Unauthorized() : Ok(user);
    }
}
