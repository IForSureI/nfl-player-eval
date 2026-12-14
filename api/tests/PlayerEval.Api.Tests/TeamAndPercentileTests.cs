using System.Net;
using PlayerEval.Api.Tests.Infrastructure;
using PlayerEval.Core.Dtos;
using PlayerEval.Data.Queries;

namespace PlayerEval.Api.Tests;

public class TeamTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClientAs("coach");

    [Fact]
    public async Task Team_page_groups_the_season_by_position_with_contracts()
    {
        var team = await (await _client.GetAsync("/api/teams/ind?season=2025")).ReadAs<TeamRosterDto>();
        Assert.Equal("IND", team.Team);
        Assert.Equal(3, team.PlayerCount);
        Assert.Equal(3, team.ThroughWeek); // the fixture's 2025 has three weeks loaded
        Assert.Equal(new[] { "RB", "WR" }, team.Groups.Select(g => g.Group));
        var back = team.Groups[0].Players.Single();
        Assert.Equal(TestData.Back, back.PlayerId);
        Assert.Equal(22m, back.ApyMusd);
        Assert.Equal((short)2027, back.ContractThrough); // signed 2026 for 2 years
        Assert.Equal("Colts", back.ContractTeam);
        Assert.Equal(300, back.Line.Carries);
        Assert.Equal(new[] { TestData.ReceiverA, TestData.ReceiverC }, team.Groups[1].Players.Select(p => p.PlayerId)); // most snaps first
        Assert.Equal(22m, team.TotalApyMusd);
        Assert.Equal(1, team.PlayersWithContract);
        Assert.Equal(new short[] { 2025, 2024, 2023, 2022 }, team.Seasons);
    }

    [Fact]
    public async Task Team_list_counts_players_and_names_the_snap_leader()
    {
        var teams = await (await _client.GetAsync("/api/teams?season=2025")).ReadAs<List<TeamSummaryDto>>();
        Assert.Equal(new[] { "HOU", "IND", "TEN" }, teams.Select(t => t.Team));
        var ind = teams.Single(t => t.Team == "IND");
        Assert.Equal(3, ind.PlayerCount);
        Assert.Equal(22m, ind.TotalApyMusd);
        Assert.Equal("Avery Flanker", ind.TopPlayerName);
    }

    [Theory]
    [InlineData("/api/teams/JAX?season=2025")] // a team with no line that season
    [InlineData("/api/teams/ZZZ")]
    public async Task Unknown_or_empty_team_seasons_are_404(string url) =>
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync(url)).StatusCode);

    [Theory]
    [InlineData("Colts", "IND", true)]
    [InlineData("PHI/NE", "NE", true)]
    [InlineData("IND/SF", "SF", true)]
    [InlineData("IND/SF", "IND", false)]
    [InlineData("Falcons", "IND", false)]
    [InlineData(null, "IND", false)]
    public void A_contract_belongs_to_the_last_club_named(string? contractTeam, string team, bool held) =>
        Assert.Equal(held, TeamQueries.HeldBy(contractTeam, team));

    [Fact]
    public async Task A_malformed_team_code_is_400() =>
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.GetAsync("/api/teams/IND1")).StatusCode);
}

public class PercentileTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClientAs("coach");

    private async Task<PlayerPercentilesDto> Get(string id, string query = "") =>
        await (await _client.GetAsync($"/api/players/{id}/percentiles{query}")).ReadAs<PlayerPercentilesDto>();

    [Fact]
    public async Task Receiver_ranks_against_the_prorated_pool_and_gets_comparable_seasons()
    {
        var p = await Get(TestData.ReceiverA);
        Assert.Equal((short)2025, p.Season);
        Assert.Equal("WR", p.Group);
        // 2025 is three weeks in, so the 50-target floor becomes round(50 * 3 / 18) = 8 and all three receivers qualify.
        Assert.Equal(8, p.MinVolume);
        Assert.Equal(3, p.PoolSize);
        Assert.True(p.Qualified);
        var epa = p.Metrics.Single(m => m.Key == "epa_per_target");
        Assert.Equal(0.5, epa.Value!.Value, 6);
        Assert.Equal(50, epa.Percentile); // above Blake (0.20), below Casey (0.75)
        Assert.True(p.Metrics.Single(m => m.Key == "adot").Neutral);
        Assert.Equal(50, p.Metrics.Single(m => m.Key == "targets").Percentile); // 120 targets: above Casey (20), below Blake (140)
        var blake = await Get(TestData.ReceiverB);
        Assert.Equal(83, blake.Metrics.Single(m => m.Key == "targets").Percentile);
    }

    [Fact]
    public async Task Lower_is_better_metrics_are_flipped_and_a_lone_qb_sits_at_the_middle()
    {
        var p = await Get(TestData.Passer);
        Assert.Equal("QB", p.Group);
        Assert.Equal(1, p.PoolSize);
        Assert.All(p.Metrics, m => Assert.Equal(50, m.Percentile));
        Assert.True(p.Metrics.Single(m => m.Key == "int_rate").LowerIsBetter);
        Assert.Empty(p.Comparables);
    }

    [Fact]
    public async Task Comparables_never_include_the_player_himself()
    {
        var p = await Get(TestData.ReceiverA);
        Assert.Equal(new[] { TestData.ReceiverC, TestData.ReceiverB }.OrderBy(x => x), p.Comparables.Select(c => c.PlayerId).OrderBy(x => x));
        Assert.DoesNotContain(p.Comparables, c => c.PlayerId == TestData.ReceiverA);
        Assert.All(p.Comparables, c => Assert.True(c.Distance >= 0));
        var rb = await Get(TestData.Back, "?season=2024");
        Assert.Equal((short)2024, rb.Season);
        Assert.Empty(rb.Comparables); // the only other RB seasons are his own
        Assert.Equal(new short[] { 2025, 2024, 2023, 2022 }, rb.Seasons);
    }

    [Theory]
    [InlineData("00-9999999", "")]                 // no such player
    [InlineData(TestData.Underscore, "")]          // a TE with no season lines
    [InlineData(TestData.ReceiverA, "?season=2023")] // no line that season
    public async Task Missing_players_or_seasons_are_404(string id, string query) =>
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync($"/api/players/{id}/percentiles{query}")).StatusCode);

    [Theory]
    [InlineData(new[] { 1.0, 2.0, 3.0, 4.0 }, 3.0, false, 63)]
    [InlineData(new[] { 1.0, 2.0, 3.0, 4.0 }, 3.0, true, 38)]
    [InlineData(new[] { 5.0, 5.0 }, 5.0, false, 50)]
    [InlineData(new[] { 1.0 }, 9.0, false, 100)]
    public void Percentile_counts_ties_as_half(double[] pool, double value, bool lowerIsBetter, int expected) =>
        Assert.Equal(expected, PercentileQueries.Percentile(pool, value, lowerIsBetter));

    [Fact]
    public async Task Position_board_rows_carry_the_active_contract_apy()
    {
        var board = await (await _client.GetAsync("/api/leaderboards/RB?season=2025")).ReadAs<LeaderboardDto>();
        Assert.Equal(22m, board.Rows.Single(r => r.PlayerId == TestData.Back).CurrentApyMusd);
    }
}
