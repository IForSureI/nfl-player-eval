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
public class AuthController(IUserService users, TokenService tokens, LoginThrottle throttle, IConfiguration config) : ControllerBase
{
    /// <summary>Username of the read-only account the guest sign-in uses. It is the demo Coach, which can read everything and change nothing.</summary>
    public const string GuestUsername = "coach";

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

    /// <summary>
    /// Read-only guest access for a public deployment. Off unless Guest:Enabled is true. It signs the visitor in
    /// as the demo Coach, a role that can read every page and change nothing. No password is shared.
    /// </summary>
    [HttpPost("guest")]
    [AllowAnonymous]
    [EnableRateLimiting("login")]
    [ProducesResponseType<LoginResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<LoginResponse>> Guest(CancellationToken ct)
    {
        if (!config.GetValue("Guest:Enabled", false))
            return Problem(statusCode: 404, title: "Not available", detail: "Guest access is not turned on for this server.");
        var guest = (await users.ListAsync(ct)).SingleOrDefault(u => u.Username == GuestUsername);
        if (guest is null || !guest.IsActive || guest.Role != PlayerEval.Core.Auth.Roles.Coach)
            return Problem(statusCode: 404, title: "Not available", detail: "Guest access is not set up on this server.");
        return Ok(tokens.Issue(guest));
    }

    /// <summary>The signed-in user.</summary>
    [HttpGet("me")]
    public async Task<ActionResult<UserDto>> Me(CancellationToken ct)
    {
        var user = await users.GetAsync(User.ToActor().UserId, ct);
        return user is null ? Unauthorized() : Ok(user);
    }
}
