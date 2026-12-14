using System.Security.Claims;
using PlayerEval.Core.Auth;

namespace PlayerEval.Api.Auth;

public static class ClaimsPrincipalExtensions
{
    /// <summary>The signed-in user. Only called on endpoints that already require authentication.</summary>
    public static Actor ToActor(this ClaimsPrincipal user) => new(
        int.Parse(user.FindFirstValue(TokenService.UserIdClaim) ?? throw new InvalidOperationException("No user id claim")),
        user.FindFirstValue(TokenService.UsernameClaim) ?? "",
        user.FindFirstValue(TokenService.NameClaim) ?? "",
        user.FindFirstValue(TokenService.RoleClaim) ?? "");
}
