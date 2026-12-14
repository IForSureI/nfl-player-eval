using System.Net;
using System.Net.Http.Json;
using PlayerEval.Api.Tests.Infrastructure;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Tests;

/// <summary>
/// Every policy, allowed and forbidden, for every role. "anon" means no token.
/// Each case runs a real request through the API and checks the status code.
/// </summary>
public class AuthorizationTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private HttpClient As(string who) => who == "anon" ? factory.CreateClient() : factory.CreateClientAs(who);

    private static ScoutReportRequest Report() => new()
    {
        PlayerId = TestData.ReceiverA, ReportDate = new DateOnly(2026, 12, 1), OverallGrade = 50,
        Projection = "Rotational", Traits = [new("Hands", 50)],
    };

    // Read policy: every signed-in role can read. Anonymous cannot.
    [Theory]
    [InlineData("coach", HttpStatusCode.OK)]
    [InlineData("scout", HttpStatusCode.OK)]
    [InlineData("analyst", HttpStatusCode.OK)]
    [InlineData("admin", HttpStatusCode.OK)]
    [InlineData("anon", HttpStatusCode.Unauthorized)]
    public async Task Read_policy(string who, HttpStatusCode expected)
    {
        var client = As(who);
        foreach (var url in new[] { "/api/players", $"/api/players/{TestData.Back}", "/api/leaderboards/WR", "/api/scout-reports/config", "/api/meta/filters" })
            Assert.Equal(expected, (await client.GetAsync(url)).StatusCode);
    }

    // WriteScoutReports policy: Scout and Admin create. Analyst and Coach cannot.
    [Theory]
    [InlineData("scout", HttpStatusCode.Created)]
    [InlineData("admin", HttpStatusCode.Created)]
    [InlineData("analyst", HttpStatusCode.Forbidden)]
    [InlineData("coach", HttpStatusCode.Forbidden)]
    [InlineData("anon", HttpStatusCode.Unauthorized)]
    public async Task Create_scout_report_policy(string who, HttpStatusCode expected) =>
        Assert.Equal(expected, (await As(who).PostAsJsonAsync("/api/scout-reports", Report())).StatusCode);

    // Ownership: a Scout edits and deletes only their own reports. Admin can edit any.
    [Theory]
    [InlineData("scout", HttpStatusCode.OK)]
    [InlineData("admin", HttpStatusCode.OK)]
    [InlineData("scout2", HttpStatusCode.Forbidden)]
    [InlineData("analyst", HttpStatusCode.Forbidden)]
    [InlineData("coach", HttpStatusCode.Forbidden)]
    [InlineData("anon", HttpStatusCode.Unauthorized)]
    public async Task Update_scout_report_policy(string who, HttpStatusCode expected)
    {
        var created = await (await As("scout").PostAsJsonAsync("/api/scout-reports", Report())).ReadAs<ScoutReportDto>();
        var update = Report();
        update.OverallGrade = 55;
        Assert.Equal(expected, (await As(who).PutAsJsonAsync($"/api/scout-reports/{created.ScoutReportId}", update)).StatusCode);
    }

    [Theory]
    [InlineData("scout", HttpStatusCode.NoContent)]
    [InlineData("admin", HttpStatusCode.NoContent)]
    [InlineData("scout2", HttpStatusCode.Forbidden)]
    [InlineData("coach", HttpStatusCode.Forbidden)]
    [InlineData("anon", HttpStatusCode.Unauthorized)]
    public async Task Delete_scout_report_policy(string who, HttpStatusCode expected)
    {
        var created = await (await As("scout").PostAsJsonAsync("/api/scout-reports", Report())).ReadAs<ScoutReportDto>();
        Assert.Equal(expected, (await As(who).DeleteAsync($"/api/scout-reports/{created.ScoutReportId}")).StatusCode);
    }

    [Fact]
    public async Task Admin_edit_keeps_the_original_author()
    {
        var created = await (await As("scout").PostAsJsonAsync("/api/scout-reports", Report())).ReadAs<ScoutReportDto>();
        var updated = await (await As("admin").PutAsJsonAsync($"/api/scout-reports/{created.ScoutReportId}", Report())).ReadAs<ScoutReportDto>();
        Assert.Equal("Test Scout", updated.Author);
        Assert.Equal(created.AuthorUserId, updated.AuthorUserId);
    }

    // ManageProjections policy: Analyst and Admin activate runs. Everyone signed in can read them.
    [Theory]
    [InlineData("analyst", HttpStatusCode.NoContent)]
    [InlineData("admin", HttpStatusCode.NoContent)]
    [InlineData("scout", HttpStatusCode.Forbidden)]
    [InlineData("coach", HttpStatusCode.Forbidden)]
    [InlineData("anon", HttpStatusCode.Unauthorized)]
    public async Task Manage_projections_policy(string who, HttpStatusCode expected)
    {
        var runs = await (await As("coach").GetAsync("/api/projections/runs")).ReadAs<List<ProjectionRunDto>>();
        var active = runs.Single(r => r.IsActive).ProjectionRunId;
        Assert.Equal(expected, (await As(who).PostAsync($"/api/projections/runs/{active}/activate", null)).StatusCode);
        var read = await As(who).GetAsync($"/api/players/{TestData.ReceiverA}/projections");
        Assert.Equal(who == "anon" ? HttpStatusCode.Unauthorized : HttpStatusCode.OK, read.StatusCode);
    }

    // ManageUsers policy: Admin only.
    [Theory]
    [InlineData("admin", HttpStatusCode.OK)]
    [InlineData("scout", HttpStatusCode.Forbidden)]
    [InlineData("analyst", HttpStatusCode.Forbidden)]
    [InlineData("coach", HttpStatusCode.Forbidden)]
    [InlineData("anon", HttpStatusCode.Unauthorized)]
    public async Task Manage_users_policy(string who, HttpStatusCode expected)
    {
        var client = As(who);
        Assert.Equal(expected, (await client.GetAsync("/api/users")).StatusCode);
        var create = await client.PostAsJsonAsync("/api/users", new CreateUserRequest
        {
            Username = $"new.{who}", DisplayName = "New User", Role = "Coach", Password = "a-long-enough-password",
        });
        Assert.Equal(expected == HttpStatusCode.OK ? HttpStatusCode.Created : expected, create.StatusCode);
    }
}
