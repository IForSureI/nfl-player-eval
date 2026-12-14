namespace PlayerEval.Core.Scouting;

/// <summary>
/// The 20-80 grading scale and the trait list each position group is graded on.
/// 50 is an average NFL starter trait. Grades move in steps of 5.
/// </summary>
public static class ScoutingScale
{
    public const int MinGrade = 20;
    public const int MaxGrade = 80;
    public const int Step = 5;

    public static bool IsValidGrade(int grade) =>
        grade is >= MinGrade and <= MaxGrade && grade % Step == 0;

    public static readonly IReadOnlyList<string> Projections =
        ["Pro Bowl", "Starter", "Rotational", "Backup", "Practice Squad", "Below NFL"];

    public static readonly IReadOnlyDictionary<string, IReadOnlyList<string>> TraitsByGroup =
        new Dictionary<string, IReadOnlyList<string>>(StringComparer.OrdinalIgnoreCase)
        {
            ["QB"] = ["Accuracy", "Arm Strength", "Processing", "Decision Making", "Pocket Presence", "Mobility"],
            ["RB"] = ["Vision", "Burst", "Contact Balance", "Elusiveness", "Pass Protection", "Receiving"],
            ["WR"] = ["Release", "Route Running", "Separation", "Hands", "Contested Catch", "Run After Catch"],
            ["TE"] = ["Inline Blocking", "Route Running", "Separation", "Hands", "Contested Catch", "Run After Catch"],
            ["OL"] = ["Pass Set", "Anchor", "Hand Usage", "Run Block Power", "Movement", "Awareness"],
            ["DL"] = ["Get-Off", "Hand Usage", "Bend", "Power", "Run Defense", "Motor"],
            ["LB"] = ["Instincts", "Range", "Tackling", "Coverage", "Block Shedding", "Blitz"],
            ["DB"] = ["Man Coverage", "Zone Coverage", "Ball Skills", "Speed", "Tackling", "Instincts"],
            ["SPEC"] = ["Leg Strength", "Accuracy", "Consistency", "Operation"],
        };

    /// <summary>Trait group for a player's nflverse position_group. Unknown groups fall back to SPEC.</summary>
    public static string GroupFor(string? positionGroup) =>
        positionGroup is not null && TraitsByGroup.ContainsKey(positionGroup)
            ? positionGroup.ToUpperInvariant()
            : "SPEC";
}
