using PlayerEval.Core.Dtos;
using PlayerEval.Core.Scouting;

namespace PlayerEval.Api.Tests;

public class ValidatorTests
{
    private static readonly DateOnly Today = new(2026, 12, 13);

    [Theory]
    [InlineData(20, true)]
    [InlineData(50, true)]
    [InlineData(80, true)]
    [InlineData(45, true)]
    [InlineData(19, false)]
    [InlineData(81, false)]
    [InlineData(52, false)]
    [InlineData(0, false)]
    public void Grade_scale_is_20_to_80_in_steps_of_5(int grade, bool valid) =>
        Assert.Equal(valid, ScoutingScale.IsValidGrade(grade));

    [Theory]
    [InlineData("WR", "WR")]
    [InlineData("db", "DB")]
    [InlineData("SPEC", "SPEC")]
    [InlineData(null, "SPEC")]
    [InlineData("XX", "SPEC")]
    public void Position_groups_map_to_trait_groups(string? group, string expected) =>
        Assert.Equal(expected, ScoutingScale.GroupFor(group));

    [Fact]
    public void A_complete_report_has_no_errors()
    {
        var r = new ScoutReportRequest
        {
            Author = "Scout", ReportDate = Today, OverallGrade = 55, Projection = "Rotational",
            Traits = [new("Anchor", 60), new("pass set", 50)],
        };
        Assert.Empty(ScoutReportValidator.Validate(r, "OL", Today));
    }

    [Fact]
    public void Every_problem_is_reported_at_once()
    {
        var errors = ScoutReportValidator.Validate(new ScoutReportRequest(), "QB", Today);
        Assert.Equal(new[] { "author", "overallGrade", "projection", "reportDate", "traits" }, errors.Keys.Order());
    }
}
