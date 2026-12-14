using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Auth;

public class TokenService(IOptions<JwtOptions> options, TimeProvider clock)
{
    public const string UserIdClaim = "sub";
    public const string UsernameClaim = "preferred_username";
    public const string NameClaim = "name";
    public const string RoleClaim = "role";

    public LoginResponse Issue(UserDto user)
    {
        var o = options.Value;
        var now = clock.GetUtcNow().UtcDateTime;
        var expires = now.AddMinutes(o.LifetimeMinutes);
        var token = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Issuer = o.Issuer,
            Audience = o.Audience,
            IssuedAt = now,
            NotBefore = now,
            Expires = expires,
            Subject = new ClaimsIdentity(
            [
                new Claim(UserIdClaim, user.UserId.ToString()),
                new Claim(UsernameClaim, user.Username),
                new Claim(NameClaim, user.DisplayName),
                new Claim(RoleClaim, user.Role),
            ]),
            SigningCredentials = new SigningCredentials(Key(o), SecurityAlgorithms.HmacSha256),
        });
        return new LoginResponse(token, expires, user);
    }

    public static SymmetricSecurityKey Key(JwtOptions o) => new(Encoding.UTF8.GetBytes(o.SigningKey));
}
