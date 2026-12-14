using System.Net;
using Microsoft.EntityFrameworkCore;
using PlayerEval.Api.Tests.Infrastructure;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Tests;

public class SearchTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClientAs("coach");

    private async Task<PagedResult<PlayerSummaryDto>> Search(string query) =>
        await (await _client.GetAsync($"/api/players?{query}")).ReadAs<PagedResult<PlayerSummaryDto>>();

    [Fact]
    public async Task Name_search_is_partial_and_case_insensitive()
    {
        var result = await Search("q=FLANK");
        Assert.Equal(TestData.ReceiverA, Assert.Single(result.Items).PlayerId);
    }

    [Fact]
    public async Task Position_and_team_filters_combine()
    {
        var result = await Search("position=wr&team=IND");
        Assert.Equal(2, result.Total);
        Assert.All(result.Items, p => Assert.Equal("IND", p.Team));
        Assert.All(result.Items, p => Assert.Equal("WR", p.PositionGroup));
    }

    [Fact]
    public async Task Results_include_age_on_the_fixed_clock_and_last_season()
    {
        var p = Assert.Single((await Search("q=Dana")).Items);
        Assert.Equal(27, p.Age); // born 1999-01-19, clock is 2026-12-13
        Assert.Equal((short)2025, p.LastSeason);
    }

    [Fact]
    public async Task Like_wildcards_in_user_input_are_treated_as_text()
    {
        Assert.Equal(0, (await Search("q=%25")).Total);           // "%" alone matches nothing
        Assert.Equal(TestData.Underscore, Assert.Single((await Search("q=O_N")).Items).PlayerId);
        Assert.Equal(0, (await Search("q=Avery_")).Total);        // "_" is not a single-character wildcard
    }

    [Fact]
    public async Task Sql_injection_text_is_just_a_search_term()
    {
        var result = await Search("q=" + Uri.EscapeDataString("x'; DROP TABLE player;--"));
        Assert.Equal(0, result.Total);
        await using var db = factory.CreateDbContext();
        Assert.Equal(6, await db.Players.CountAsync());
    }

    [Theory]
    [InlineData("pageSize=500")]
    [InlineData("page=0")]
    [InlineData("position=W%20R")]
    [InlineData("team=INDY")]
    public async Task Invalid_query_parameters_return_400(string query)
    {
        var response = await _client.GetAsync($"/api/players?{query}");
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Paging_returns_requested_slice_and_total()
    {
        var page = await Search("pageSize=2&page=2");
        Assert.Equal(6, page.Total);
        Assert.Equal(2, page.Items.Count);
        Assert.Equal(2, page.Page);
    }
}
