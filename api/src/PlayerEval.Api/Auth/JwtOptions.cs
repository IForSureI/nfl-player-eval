namespace PlayerEval.Api.Auth;

/// <summary>Bound from the Jwt section. SigningKey comes from the environment (Jwt__SigningKey), never from a file in the repo.</summary>
public class JwtOptions
{
    public const int MinKeyLength = 32;
    public string Issuer { get; set; } = "player-eval";
    public string Audience { get; set; } = "player-eval";
    public string SigningKey { get; set; } = "";
    public int LifetimeMinutes { get; set; } = 480;
}
