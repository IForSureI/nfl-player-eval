using System.Net;
using PlayerEval.Api.Tests.Infrastructure;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Tests;

public class ProfileTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClientAs("analyst");

    private async Task<PlayerProfileDto> Profile(string id) =>
        await (await _client.GetAsync($"/api/players/{id}")).ReadAs<PlayerProfileDto>();

    [Fact]
    public async Task Profile_returns_the_last_three_seasons_newest_first()
    {
        var p = await Profile(TestData.Back);
        Assert.Equal(new short[] { 2025, 2024, 2023 }, p.Seasons.Select(s => s.Season));
    }

    [Fact]
    public async Task Profile_computes_rate_stats_from_totals()
    {
        var s = (await Profile(TestData.Back)).Seasons[0];
        Assert.Equal(21.0 / 300, s.EpaPerCarry!.Value, 6);
        Assert.Equal(4.0 / 40, s.EpaPerTarget!.Value, 6);
        Assert.Null(s.EpaPerDropback);
    }

    [Fact]
    public async Task Weekly_series_covers_only_the_latest_season_and_sums_epa()
    {
        var p = await Profile(TestData.Back);
        Assert.Equal((short)2025, p.WeeklySeason);
        Assert.Equal(new byte[] { 1, 2, 3 }, p.Weekly.Select(w => w.Week));
        Assert.Equal(1.0, p.Weekly[1].TotalEpa!.Value, 6); // week 2: rush 0.5 + rec 0.5
    }

    [Fact]
    public async Task Current_contract_is_the_active_one_and_history_is_newest_first()
    {
        var p = await Profile(TestData.Back);
        Assert.NotNull(p.CurrentContract);
        Assert.Equal((short)2026, p.CurrentContract!.YearSigned);
        Assert.Equal(22m, p.CurrentContract.ApyMusd);
        Assert.Equal(new short[] { 2026, 2023 }, p.ContractHistory.Select(c => c.YearSigned));
    }

    [Fact]
    public async Task Bio_fields_and_scouting_group_are_present()
    {
        var p = await Profile(TestData.Back);
        Assert.Equal("Dana Runner", p.DisplayName);
        Assert.Equal(27, p.Age);
        Assert.Equal("RB", p.ScoutingGroup);
        Assert.Equal((byte)2, p.Draft.Round);
    }

    [Fact]
    public async Task Unknown_player_is_404_and_malformed_id_is_400()
    {
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync("/api/players/00-9999999")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.GetAsync("/api/players/not-an-id")).StatusCode);
    }

    [Fact]
    public async Task Data_load_metadata_is_exposed()
    {
        var loads = await (await _client.GetAsync("/api/meta/data-loads")).ReadAs<List<DataLoadDto>>();
        Assert.Equal("players", Assert.Single(loads).SourceName);
        var filters = await (await _client.GetAsync("/api/meta/filters")).ReadAs<FiltersDto>();
        Assert.Contains("IND", filters.Teams);
        Assert.Equal((short)2025, filters.Seasons[0]);
        // The test data has three weeks of 2025, so 2025 reads as a season in progress through Week 3.
        Assert.Equal((short)2025, filters.InProgressSeason);
        Assert.Equal(3, filters.ThroughWeek);
    }

    [Theory]
    [InlineData(2020, 17)]
    [InlineData(2021, 18)]
    [InlineData(2026, 18)]
    public void Regular_season_length_follows_the_2021_change(short season, int weeks) =>
        Assert.Equal(weeks, PlayerEval.Data.Queries.PlayerQueries.RegularSeasonWeeks(season));
}
