namespace PlayerEval.Core.Auth;

/// <summary>The four football operations roles. A user has exactly one.</summary>
public static class Roles
{
    public const string Scout = "Scout";
    public const string Analyst = "Analyst";
    public const string Coach = "Coach";
    public const string Admin = "Admin";

    public static readonly IReadOnlyList<string> All = [Scout, Analyst, Coach, Admin];
}

/// <summary>Authorization policy names used on controllers.</summary>
public static class Policies
{
    /// <summary>Any signed-in user. Coaches get this and nothing else.</summary>
    public const string Read = "Read";
    /// <summary>Scouts write their own reports. Admins can edit any report.</summary>
    public const string WriteScoutReports = "WriteScoutReports";
    /// <summary>Analysts manage projection runs.</summary>
    public const string ManageProjections = "ManageProjections";
    /// <summary>Scouts and Admins edit draft and free-agent boards.</summary>
    public const string EditBoards = "EditBoards";
    /// <summary>Admins manage users.</summary>
    public const string ManageUsers = "ManageUsers";

    public static readonly IReadOnlyDictionary<string, string[]> RolesFor = new Dictionary<string, string[]>
    {
        [Read] = [Roles.Scout, Roles.Analyst, Roles.Coach, Roles.Admin],
        [WriteScoutReports] = [Roles.Scout, Roles.Admin],
        [ManageProjections] = [Roles.Analyst, Roles.Admin],
        [EditBoards] = [Roles.Scout, Roles.Admin],
        [ManageUsers] = [Roles.Admin],
    };
}

/// <summary>The signed-in user making a request, taken from validated token claims.</summary>
public record Actor(int UserId, string Username, string DisplayName, string Role)
{
    public bool IsAdmin => Role == Roles.Admin;
}
