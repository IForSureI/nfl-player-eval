using System.Net;
using PlayerEval.Api.Tests.Infrastructure;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Tests;

public class ProjectionTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _coach = factory.CreateClientAs("coach");

    [Fact]
    public async Task Player_projections_come_from_the_active_run_with_band_and_baseline()
    {
        var p = await (await _coach.GetAsync($"/api/players/{TestData.ReceiverA}/projections")).ReadAs<PlayerProjectionsDto>();
        Assert.Equal("ridge-v1", p.Run!.ModelName);
        Assert.Equal(new[] { "target_share", "epa_per_play" }, p.Projections.Select(x => x.Metric));
        var share = p.Projections[0];
        Assert.Equal(0.21, share.Projected, 6);
        Assert.Equal(0.20, share.LastSeasonValue, 6);
        Assert.True(share.BandLow < share.Projected && share.Projected < share.BandHigh);
        Assert.True(share.Validation.BeatsBaseline);
        Assert.Equal(0.028, share.Validation.ModelMae, 6);
    }

    [Fact]
    public async Task A_metric_that_loses_to_the_baseline_says_so()
    {
        var p = await (await _coach.GetAsync($"/api/players/{TestData.Back}/projections")).ReadAs<PlayerProjectionsDto>();
        var carry = p.Projections.Single(x => x.Metric == "carry_share");
        Assert.False(carry.Validation.BeatsBaseline);
        Assert.True(carry.Validation.ModelMae > carry.Validation.BaselineMae);
    }

    [Fact]
    public async Task Player_without_projections_gets_an_empty_list()
    {
        var p = await (await _coach.GetAsync($"/api/players/{TestData.Passer}/projections")).ReadAs<PlayerProjectionsDto>();
        Assert.NotNull(p.Run);
        Assert.Empty(p.Projections);
    }

    [Fact]
    public async Task Board_ranks_by_projection_and_filters_by_position()
    {
        var all = await (await _coach.GetAsync("/api/projections?metric=target_share")).ReadAs<ProjectionBoardDto>();
        Assert.Equal(new[] { TestData.ReceiverB, TestData.ReceiverA, TestData.Back }, all.Rows.Select(r => r.PlayerId));
        Assert.Equal((short)2026, all.Season);
        var wr = await (await _coach.GetAsync("/api/projections?metric=target_share&position=rb")).ReadAs<ProjectionBoardDto>();
        Assert.Equal(TestData.Back, Assert.Single(wr.Rows).PlayerId);
    }

    [Theory]
    [InlineData("/api/projections?metric=yards", HttpStatusCode.NotFound)]
    [InlineData("/api/projections?metric=DROP%20TABLE", HttpStatusCode.BadRequest)]
    [InlineData("/api/projections", HttpStatusCode.BadRequest)]
    [InlineData("/api/projections?metric=target_share&limit=0", HttpStatusCode.BadRequest)]
    public async Task Bad_board_requests(string url, HttpStatusCode expected) =>
        Assert.Equal(expected, (await _coach.GetAsync(url)).StatusCode);

    [Fact]
    public async Task Activating_another_run_switches_what_players_see()
    {
        var analyst = factory.CreateClientAs("analyst");
        var runs = await (await analyst.GetAsync("/api/projections/runs")).ReadAs<List<ProjectionRunDto>>();
        Assert.Single(runs, r => r.IsActive);
        var current = runs.Single(r => r.IsActive).ProjectionRunId;
        var other = runs.Single(r => !r.IsActive).ProjectionRunId;
        try
        {
            Assert.Equal(HttpStatusCode.NoContent, (await analyst.PostAsync($"/api/projections/runs/{other}/activate", null)).StatusCode);
            var p = await (await _coach.GetAsync($"/api/players/{TestData.ReceiverA}/projections")).ReadAs<PlayerProjectionsDto>();
            Assert.Equal("ridge-v0", p.Run!.ModelName);
            Assert.Equal(0.19, Assert.Single(p.Projections).Projected, 6);
            runs = await (await analyst.GetAsync("/api/projections/runs")).ReadAs<List<ProjectionRunDto>>();
            Assert.Equal(other, Assert.Single(runs, r => r.IsActive).ProjectionRunId);
        }
        finally
        {
            await analyst.PostAsync($"/api/projections/runs/{current}/activate", null);
        }
    }

    [Fact]
    public async Task Activating_a_missing_run_is_404()
    {
        var response = await factory.CreateClientAs("analyst").PostAsync("/api/projections/runs/99999/activate", null);
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
