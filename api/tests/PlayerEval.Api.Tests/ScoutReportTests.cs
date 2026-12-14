using System.Net;
using System.Net.Http.Json;
using PlayerEval.Api.Tests.Infrastructure;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Tests;

public class ScoutReportTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClientAs("scout");

    private static ScoutReportRequest Valid(string playerId = TestData.ReceiverA) => new()
    {
        PlayerId = playerId,
        Author = "  Area Scout  ",
        ReportDate = new DateOnly(2026, 12, 1),
        OverallGrade = 60,
        Projection = "Starter",
        Summary = "Wins early in the route. Strong hands through contact.",
        Traits = [new("Route Running", 65), new("Hands", 60), new("Release", 55)],
    };

    private async Task<ScoutReportDto> Create(ScoutReportRequest request)
    {
        var response = await _client.PostAsJsonAsync("/api/scout-reports", request);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return await response.ReadAs<ScoutReportDto>();
    }

    [Fact]
    public async Task Create_returns_201_with_location_and_normalized_fields()
    {
        var response = await _client.PostAsJsonAsync("/api/scout-reports", Valid());
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var report = await response.ReadAs<ScoutReportDto>();
        Assert.EndsWith($"/api/scout-reports/{report.ScoutReportId}", response.Headers.Location!.ToString());
        Assert.Equal("Test Scout", report.Author); // always the signed-in user, never the request body
        Assert.Equal("WR", report.PositionGroup);
        Assert.Equal("Avery Flanker", report.PlayerName);
        // Traits come back in catalog order, not request order.
        Assert.Equal(new[] { "Release", "Route Running", "Hands" }, report.Traits.Select(t => t.Trait));
        Assert.Equal(ApiFactory.Now.UtcDateTime, report.CreatedAtUtc);
    }

    [Fact]
    public async Task A_scout_east_of_utc_can_file_on_their_own_today()
    {
        // The test clock is 15:00 UTC on Dec 13, which is already Dec 14 in Sydney or Tokyo.
        var r = Valid();
        r.ReportDate = new DateOnly(2026, 12, 14);
        var report = await Create(r);
        Assert.Equal(new DateOnly(2026, 12, 14), report.ReportDate);
    }

    [Fact]
    public async Task Created_report_is_listed_for_the_player_and_on_the_profile()
    {
        var request = Valid(TestData.Passer);
        request.Traits = [new("Accuracy", 60), new("Processing", 55)];
        var created = await Create(request);
        var list = await (await _client.GetAsync($"/api/players/{TestData.Passer}/scout-reports")).ReadAs<List<ScoutReportDto>>();
        Assert.Contains(list, r => r.ScoutReportId == created.ScoutReportId);
        var profile = await (await _client.GetAsync($"/api/players/{TestData.Passer}")).ReadAs<PlayerProfileDto>();
        Assert.Contains(profile.ScoutReports, r => r.ScoutReportId == created.ScoutReportId);
    }

    [Fact]
    public async Task Update_replaces_grades_and_traits()
    {
        var created = await Create(Valid());
        var update = Valid();
        update.OverallGrade = 70;
        update.Projection = "Pro Bowl";
        update.Traits = [new("separation", 70)];
        var response = await _client.PutAsJsonAsync($"/api/scout-reports/{created.ScoutReportId}", update);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var updated = await response.ReadAs<ScoutReportDto>();
        Assert.Equal(70, updated.OverallGrade);
        Assert.Equal("Pro Bowl", updated.Projection);
        Assert.Equal("Separation", Assert.Single(updated.Traits).Trait); // stored in catalog spelling
    }

    [Fact]
    public async Task Delete_removes_the_report()
    {
        var created = await Create(Valid());
        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync($"/api/scout-reports/{created.ScoutReportId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync($"/api/scout-reports/{created.ScoutReportId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.DeleteAsync($"/api/scout-reports/{created.ScoutReportId}")).StatusCode);
    }

    public static TheoryData<string, Action<ScoutReportRequest>> InvalidBodies => new()
    {
        { "overallGrade", r => r.OverallGrade = 63 },
        { "overallGrade", r => r.OverallGrade = 85 },
        { "overallGrade", r => r.OverallGrade = 15 },
        { "overallGrade", r => r.OverallGrade = null },
        { "reportDate", r => r.ReportDate = new DateOnly(2026, 12, 15) },
        { "reportDate", r => r.ReportDate = null },
        { "projection", r => r.Projection = "Hall of Fame" },
        { "summary", r => r.Summary = new string('x', 4001) },
        { "traits", r => r.Traits = [] },
        { "traits", r => r.Traits = [new("Arm Strength", 60)] },
        { "traits", r => r.Traits = [new("Hands", 60), new("HANDS", 55)] },
        { "traits", r => r.Traits = [new("Hands", 62)] },
        { "playerId", r => r.PlayerId = "00-9999999" },
        { "playerId", r => r.PlayerId = null },
    };

    [Theory]
    [MemberData(nameof(InvalidBodies))]
    public async Task Invalid_bodies_return_400_with_the_offending_field(string field, Action<ScoutReportRequest> breakIt)
    {
        var request = Valid();
        breakIt(request);
        var response = await _client.PostAsJsonAsync("/api/scout-reports", request);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains(field, (await response.ValidationErrors()).Keys);
    }

    [Fact]
    public async Task Report_cannot_be_moved_to_another_player()
    {
        var created = await Create(Valid());
        var update = Valid(TestData.ReceiverB);
        var response = await _client.PutAsJsonAsync($"/api/scout-reports/{created.ScoutReportId}", update);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("playerId", (await response.ValidationErrors()).Keys);
    }

    [Fact]
    public async Task Updating_a_missing_report_is_404()
    {
        var response = await _client.PutAsJsonAsync("/api/scout-reports/987654", Valid());
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Malformed_json_is_400()
    {
        var response = await _client.PostAsync("/api/scout-reports",
            new StringContent("{\"overallGrade\": \"sixty\"", System.Text.Encoding.UTF8, "application/json"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Config_lists_traits_for_every_group()
    {
        var config = await (await _client.GetAsync("/api/scout-reports/config")).ReadAs<ScoutingConfigDto>();
        Assert.Equal(20, config.MinGrade);
        Assert.Contains("Pass Protection", config.TraitsByGroup["RB"]);
        Assert.Equal(9, config.TraitsByGroup.Count);
    }
}
