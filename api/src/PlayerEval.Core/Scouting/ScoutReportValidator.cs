using PlayerEval.Core.Dtos;

namespace PlayerEval.Core.Scouting;

/// <summary>
/// Validates a scout report body. Returns field -> messages, the shape ASP.NET Core
/// uses for ValidationProblemDetails. Empty dictionary means valid.
/// </summary>
public static class ScoutReportValidator
{
    public const int AuthorMax = 100;
    public const int SummaryMax = 4000;
    public static readonly DateOnly EarliestReportDate = new(2000, 1, 1);

    public static Dictionary<string, string[]> Validate(ScoutReportRequest r, string scoutingGroup, DateOnly today)
    {
        var errors = new Dictionary<string, List<string>>();
        void Add(string field, string message)
        {
            if (!errors.TryGetValue(field, out var list)) errors[field] = list = [];
            list.Add(message);
        }

        var author = r.Author?.Trim();
        if (string.IsNullOrEmpty(author)) Add("author", "Author is required.");
        else if (author.Length > AuthorMax) Add("author", $"Author must be {AuthorMax} characters or fewer.");

        if (r.ReportDate is null) Add("reportDate", "Report date is required.");
        else if (r.ReportDate > today) Add("reportDate", "Report date cannot be in the future.");
        else if (r.ReportDate < EarliestReportDate) Add("reportDate", "Report date is too far in the past.");

        if (r.OverallGrade is null) Add("overallGrade", "Overall grade is required.");
        else if (!ScoutingScale.IsValidGrade(r.OverallGrade.Value))
            Add("overallGrade", "Overall grade must be 20 to 80 in steps of 5.");

        if (string.IsNullOrWhiteSpace(r.Projection)) Add("projection", "Projection is required.");
        else if (!ScoutingScale.Projections.Contains(r.Projection))
            Add("projection", $"Projection must be one of: {string.Join(", ", ScoutingScale.Projections)}.");

        if (r.Summary is { Length: > SummaryMax }) Add("summary", $"Summary must be {SummaryMax} characters or fewer.");

        var allowed = ScoutingScale.TraitsByGroup[scoutingGroup];
        var traits = r.Traits ?? [];
        if (traits.Count == 0) Add("traits", "Grade at least one trait.");
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var t in traits)
        {
            if (string.IsNullOrWhiteSpace(t.Trait)) { Add("traits", "Trait name is required."); continue; }
            if (!allowed.Any(a => string.Equals(a, t.Trait, StringComparison.OrdinalIgnoreCase)))
                Add("traits", $"'{t.Trait}' is not a {scoutingGroup} trait. Allowed: {string.Join(", ", allowed)}.");
            else if (!seen.Add(t.Trait))
                Add("traits", $"'{t.Trait}' is graded more than once.");
            if (!ScoutingScale.IsValidGrade(t.Grade))
                Add("traits", $"Grade for '{t.Trait}' must be 20 to 80 in steps of 5.");
        }

        return errors.ToDictionary(e => e.Key, e => e.Value.ToArray());
    }
}
