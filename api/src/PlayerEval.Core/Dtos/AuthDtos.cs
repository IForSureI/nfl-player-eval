namespace PlayerEval.Core.Dtos;

public record LoginRequest(string? Username, string? Password);

public record UserDto(int UserId, string Username, string DisplayName, string Role, bool IsActive, DateTime CreatedAtUtc, DateTime? LastLoginUtc);

public record LoginResponse(string Token, DateTime ExpiresAtUtc, UserDto User);

public class CreateUserRequest
{
    public string? Username { get; set; }
    public string? DisplayName { get; set; }
    public string? Role { get; set; }
    public string? Password { get; set; }
}

/// <summary>Partial update. Null fields are left as they are.</summary>
public class UpdateUserRequest
{
    public string? DisplayName { get; set; }
    public string? Role { get; set; }
    public bool? IsActive { get; set; }
    public string? Password { get; set; }
}
