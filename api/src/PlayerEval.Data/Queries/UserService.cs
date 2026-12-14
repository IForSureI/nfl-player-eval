using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Auth;
using PlayerEval.Core.Dtos;
using PlayerEval.Core.Entities;

namespace PlayerEval.Data.Queries;

/// <summary>
/// Users and passwords. Hashing uses ASP.NET Core Identity's PasswordHasher (PBKDF2 with a per-user salt).
/// </summary>
public partial class UserService(PlayerEvalDbContext db, IPasswordHasher<AppUser> hasher, TimeProvider clock) : IUserService
{
    public const int MinPasswordLength = 12;

    // Verified when the username does not exist, so a miss costs about the same time as a wrong password.
    private static readonly string DummyHash = new PasswordHasher<AppUser>().HashPassword(new AppUser(), "not-a-real-password-0000");

    public async Task<UserDto?> AuthenticateAsync(string username, string password, CancellationToken ct)
    {
        var name = username.Trim().ToLowerInvariant();
        var user = await db.Users.FirstOrDefaultAsync(u => u.Username == name, ct);
        if (user is null)
        {
            hasher.VerifyHashedPassword(new AppUser(), DummyHash, password);
            return null;
        }
        var result = hasher.VerifyHashedPassword(user, user.PasswordHash, password);
        if (result == PasswordVerificationResult.Failed || !user.IsActive) return null;
        if (result == PasswordVerificationResult.SuccessRehashNeeded) user.PasswordHash = hasher.HashPassword(user, password);
        user.LastLoginUtc = clock.GetUtcNow().UtcDateTime;
        await db.SaveChangesAsync(ct);
        return ToDto(user);
    }

    public async Task<UserDto?> GetAsync(int userId, CancellationToken ct)
    {
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.UserId == userId, ct);
        return user is null ? null : ToDto(user);
    }

    public async Task<IReadOnlyList<UserDto>> ListAsync(CancellationToken ct) =>
        (await db.Users.AsNoTracking().OrderBy(u => u.Username).ToListAsync(ct)).Select(ToDto).ToList();

    public async Task<WriteResult<UserDto>> CreateAsync(CreateUserRequest r, CancellationToken ct)
    {
        var errors = new Dictionary<string, string[]>();
        var username = r.Username?.Trim().ToLowerInvariant() ?? "";
        if (!UsernamePattern().IsMatch(username))
            errors["username"] = ["Username must be 3 to 50 characters: lowercase letters, digits, dot, dash or underscore."];
        else if (await db.Users.AnyAsync(u => u.Username == username, ct))
            errors["username"] = ["That username is taken."];
        CheckDisplayName(r.DisplayName, errors);
        CheckRole(r.Role, errors);
        CheckPassword(r.Password, errors);
        if (errors.Count > 0) return WriteResult<UserDto>.Invalid(errors);

        var user = new AppUser
        {
            Username = username, DisplayName = r.DisplayName!.Trim(), Role = r.Role!, IsActive = true,
            CreatedAtUtc = clock.GetUtcNow().UtcDateTime,
        };
        user.PasswordHash = hasher.HashPassword(user, r.Password!);
        db.Users.Add(user);
        await db.SaveChangesAsync(ct);
        return WriteResult<UserDto>.Ok(ToDto(user));
    }

    public async Task<WriteResult<UserDto>> UpdateAsync(int userId, UpdateUserRequest r, Actor actor, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.UserId == userId, ct);
        if (user is null) return WriteResult<UserDto>.Missing();

        var errors = new Dictionary<string, string[]>();
        if (r.DisplayName is not null) CheckDisplayName(r.DisplayName, errors);
        if (r.Role is not null) CheckRole(r.Role, errors);
        if (r.Password is not null) CheckPassword(r.Password, errors);
        // An Admin cannot lock themselves out by demoting or deactivating their own account.
        if (userId == actor.UserId && ((r.Role is not null && r.Role != Roles.Admin) || r.IsActive == false))
            errors["role"] = ["You cannot remove your own Admin access."];
        if (errors.Count > 0) return WriteResult<UserDto>.Invalid(errors);

        if (r.DisplayName is not null) user.DisplayName = r.DisplayName.Trim();
        if (r.Role is not null) user.Role = r.Role;
        if (r.IsActive is not null) user.IsActive = r.IsActive.Value;
        if (r.Password is not null) user.PasswordHash = hasher.HashPassword(user, r.Password);
        await db.SaveChangesAsync(ct);
        return WriteResult<UserDto>.Ok(ToDto(user));
    }

    public async Task<bool> EnsureAsync(string username, string displayName, string role, string password, CancellationToken ct)
    {
        if (await db.Users.AnyAsync(u => u.Username == username, ct)) return false;
        var result = await CreateAsync(new CreateUserRequest { Username = username, DisplayName = displayName, Role = role, Password = password }, ct);
        if (result.Errors is not null)
            throw new InvalidOperationException($"Seed user '{username}' is invalid: {string.Join(" ", result.Errors.SelectMany(e => e.Value))}");
        return true;
    }

    private static void CheckDisplayName(string? name, Dictionary<string, string[]> errors)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length > 100)
            errors["displayName"] = ["Display name is required and must be 100 characters or fewer."];
    }

    private static void CheckRole(string? role, Dictionary<string, string[]> errors)
    {
        if (role is null || !Roles.All.Contains(role))
            errors["role"] = [$"Role must be one of: {string.Join(", ", Roles.All)}."];
    }

    private static void CheckPassword(string? password, Dictionary<string, string[]> errors)
    {
        if (password is null || password.Length < MinPasswordLength || password.Length > 128)
            errors["password"] = [$"Password must be {MinPasswordLength} to 128 characters."];
    }

    private static UserDto ToDto(AppUser u) => new(
        u.UserId, u.Username, u.DisplayName, u.Role, u.IsActive,
        DateTime.SpecifyKind(u.CreatedAtUtc, DateTimeKind.Utc),
        u.LastLoginUtc is null ? null : DateTime.SpecifyKind(u.LastLoginUtc.Value, DateTimeKind.Utc));

    [GeneratedRegex("^[a-z0-9._-]{3,50}$")]
    private static partial Regex UsernamePattern();
}
