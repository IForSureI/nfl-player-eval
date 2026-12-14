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
public class AuthController(IUserService users, TokenService tokens, LoginThrottle throttle) : ControllerBase
{
    /// <summary>Exchange a username and password for a bearer token. Rate limited per client address, and a username locks for a while after repeated failures.</summary>
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("login")]
    [ProducesResponseType<LoginResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<LoginResponse>> Login([FromBody] LoginRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Username) || string.IsNullOrEmpty(request.Password)
            || request.Username.Length > 50 || request.Password.Length > 128)
            return Problem(statusCode: 401, title: "Sign-in failed", detail: "Username or password is incorrect.");
        var name = request.Username.Trim();
        if (throttle.MinutesLocked(name) is int minutes)
            return Problem(statusCode: 429, title: "Too many attempts",
                detail: $"Too many failed sign-ins for this username. Try again in {minutes} minute{(minutes == 1 ? "" : "s")}.");
        var user = await users.AuthenticateAsync(request.Username, request.Password, ct);
        if (user is null)
        {
            throttle.Failed(name);
            return Problem(statusCode: 401, title: "Sign-in failed", detail: "Username or password is incorrect.");
        }
        throttle.Succeeded(name);
        return Ok(tokens.Issue(user));
    }

    /// <summary>The signed-in user.</summary>
    [HttpGet("me")]
    public async Task<ActionResult<UserDto>> Me(CancellationToken ct)
    {
        var user = await users.GetAsync(User.ToActor().UserId, ct);
        return user is null ? Unauthorized() : Ok(user);
    }
}
