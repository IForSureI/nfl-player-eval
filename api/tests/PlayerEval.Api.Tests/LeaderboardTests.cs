using System.Net;
using System.Net.Http.Json;
using PlayerEval.Api.Tests.Infrastructure;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Tests;

public class LeaderboardTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClientAs("scout");

    private async Task<LeaderboardDto> Board(string path) =>
        await (await _client.GetAsync($"/api/leaderboards/{path}")).ReadAs<LeaderboardDto>();

    [Fact]
    public async Task Wr_board_ranks_by_epa_per_target_and_applies_the_default_floor()
    {
        var board = await Board("WR?season=2025");
        Assert.Equal(50, board.MinVolume);
        Assert.Equal(new[] { TestData.ReceiverA, TestData.ReceiverB }, board.Rows.Select(r => r.PlayerId));
        Assert.Equal(0.5, board.Rows[0].EpaPerPlay!.Value, 6);
        Assert.Equal(new[] { 1, 2 }, board.Rows.Select(r => r.Rank));
    }

    [Fact]
    public async Task Lowering_the_floor_lets_the_low_volume_receiver_lead_on_efficiency()
    {
        var board = await Board("WR?season=2025&minVolume=10");
        Assert.Equal(TestData.ReceiverC, board.Rows[0].PlayerId); // 15 EPA on 20 targets = 0.75
    }

    [Fact]
    public async Task Sort_by_volume_reorders()
    {
        var board = await Board("WR?season=2025&sort=volume");
        Assert.Equal(TestData.ReceiverB, board.Rows[0].PlayerId);
    }

    [Fact]
    public async Task Qb_board_uses_dropbacks_including_sacks()
    {
        var row = Assert.Single((await Board("QB")).Rows);
        Assert.Equal(580, row.Volume);
        Assert.Equal(87.0 / 580, row.EpaPerPlay!.Value, 6);
        Assert.Equal(360.0 / 550, row.Extra["Cmp%"]!.Value, 6);
    }

    [Fact]
    public async Task Board_shows_the_latest_scout_grade()
    {
        var create = await _client.PostAsJsonAsync("/api/scout-reports", new ScoutReportRequest
        {
            PlayerId = TestData.ReceiverB, Author = "Board Test", ReportDate = new DateOnly(2026, 11, 1),
            OverallGrade = 55, Projection = "Starter", Traits = [new("Release", 55)],
        });
        create.EnsureSuccessStatusCode();
        var row = (await Board("WR?season=2025")).Rows.Single(r => r.PlayerId == TestData.ReceiverB);
        Assert.Equal(55, row.LatestScoutGrade);
    }

    [Fact]
    public async Task Unsupported_position_is_404_and_bad_sort_is_400()
    {
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync("/api/leaderboards/K")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.GetAsync("/api/leaderboards/WR?sort=name;drop")).StatusCode);
    }
}
