using System.Net;
using System.Net.Http.Json;
using PlayerEval.Api.Tests.Infrastructure;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Tests;

public class BoardTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _scout = factory.CreateClientAs("scout");

    private async Task<BoardDto> NewBoard(string type = "draft", List<string>? tiers = null)
    {
        var response = await _scout.PostAsJsonAsync("/api/boards", new CreateBoardRequest
        {
            Name = $"Board {Guid.NewGuid():N}"[..20], BoardType = type, Season = 2027, Tiers = tiers,
        });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return await response.ReadAs<BoardDto>();
    }

    private async Task<BoardDto> Add(BoardDto board, string playerId, int tierIndex = 0, string? note = null)
    {
        var response = await _scout.PostAsJsonAsync($"/api/boards/{board.BoardId}/entries",
            new AddEntryRequest { PlayerId = playerId, TierId = board.Tiers[tierIndex].TierId, Note = note });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.ReadAs<BoardDto>();
    }

    private async Task<BoardDto> Move(BoardDto board, string playerId, int tierIndex, int tierRank)
    {
        var entry = board.Entries.Single(e => e.PlayerId == playerId);
        var response = await _scout.PostAsJsonAsync($"/api/boards/{board.BoardId}/entries/{entry.EntryId}/move",
            new MoveEntryRequest { TierId = board.Tiers[tierIndex].TierId, TierRank = tierRank });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.ReadAs<BoardDto>();
    }

    private async Task<List<BoardHistoryDto>> History(BoardDto board) =>
        await (await _scout.GetAsync($"/api/boards/{board.BoardId}/history")).ReadAs<List<BoardHistoryDto>>();

    private static string[] Order(BoardDto b) => b.Entries.Select(e => e.PlayerId).ToArray();

    [Fact]
    public async Task New_boards_get_default_tiers_by_type()
    {
        Assert.Equal(new[] { "Tier 1", "Tier 2", "Tier 3" }, (await NewBoard("draft")).Tiers.Select(t => t.Name));
        Assert.Equal(new[] { "Priority", "Target", "Depth" }, (await NewBoard("free_agent")).Tiers.Select(t => t.Name));
        Assert.Equal(new[] { "A", "B" }, (await NewBoard("draft", ["A", "B"])).Tiers.Select(t => t.Name));
    }

    [Fact]
    public async Task Entries_append_to_their_tier_and_rank_overall_by_tier_then_position()
    {
        var b = await NewBoard();
        b = await Add(b, TestData.ReceiverA, 1);
        b = await Add(b, TestData.ReceiverB, 0);
        b = await Add(b, TestData.Back, 0);
        Assert.Equal(new[] { TestData.ReceiverB, TestData.Back, TestData.ReceiverA }, Order(b));
        Assert.Equal(new[] { 1, 2, 3 }, b.Entries.Select(e => e.Rank));
        Assert.Equal(new[] { 1, 2, 1 }, b.Entries.Select(e => e.TierRank));
    }

    [Fact]
    public async Task Moving_inside_a_tier_reorders_and_logs_who_moved_whom()
    {
        var b = await NewBoard();
        foreach (var p in new[] { TestData.ReceiverA, TestData.ReceiverB, TestData.Back }) b = await Add(b, p);
        b = await Move(b, TestData.Back, 0, 1);
        Assert.Equal(new[] { TestData.Back, TestData.ReceiverA, TestData.ReceiverB }, Order(b));

        var last = (await History(b))[0];
        Assert.Equal("move", last.Action);
        Assert.Equal("Dana Runner", last.PlayerName);
        Assert.Equal(3, last.FromRank);
        Assert.Equal(1, last.ToRank);
        Assert.Equal("Test Scout", last.ChangedBy);
        Assert.Equal(ApiFactory.Now.UtcDateTime, last.ChangedAtUtc);
    }

    [Fact]
    public async Task Moving_across_tiers_records_both_tiers()
    {
        var b = await NewBoard();
        b = await Add(b, TestData.ReceiverA, 0);
        b = await Add(b, TestData.ReceiverB, 1);
        b = await Move(b, TestData.ReceiverA, 1, 99); // past the end appends
        Assert.Equal(new[] { TestData.ReceiverB, TestData.ReceiverA }, Order(b));
        Assert.All(b.Entries, e => Assert.Equal(b.Tiers[1].TierId, e.TierId));
        var last = (await History(b))[0];
        Assert.Equal(("Tier 1", "Tier 2", 1, 2), (last.FromTier, last.ToTier, last.FromRank!.Value, last.ToRank!.Value));
    }

    [Fact]
    public async Task A_move_that_changes_nothing_is_not_logged()
    {
        var b = await NewBoard();
        b = await Add(b, TestData.ReceiverA);
        await Move(b, TestData.ReceiverA, 0, 1);
        Assert.Equal(new[] { "add" }, (await History(b)).Select(h => h.Action));
    }

    [Fact]
    public async Task Removing_renumbers_the_tier_and_is_logged()
    {
        var b = await NewBoard();
        foreach (var p in new[] { TestData.ReceiverA, TestData.ReceiverB, TestData.Back }) b = await Add(b, p);
        var entry = b.Entries.First();
        b = await (await _scout.DeleteAsync($"/api/boards/{b.BoardId}/entries/{entry.EntryId}")).ReadAs<BoardDto>();
        Assert.Equal(new[] { 1, 2 }, b.Entries.Select(e => e.TierRank));
        var history = await History(b);
        Assert.Equal(new[] { "remove", "add", "add", "add" }, history.Select(h => h.Action));
        Assert.Equal(1, history[0].FromRank);
    }

    [Fact]
    public async Task Entries_roll_up_scout_grades_and_show_current_apy()
    {
        foreach (var (grade, date) in new[] { (55, new DateOnly(2026, 10, 1)), (65, new DateOnly(2026, 11, 1)) })
        {
            (await _scout.PostAsJsonAsync("/api/scout-reports", new ScoutReportRequest
            {
                PlayerId = TestData.Back, ReportDate = date, OverallGrade = grade, Projection = "Starter", Traits = [new("Vision", grade)],
            })).EnsureSuccessStatusCode();
        }
        var b = await Add(await NewBoard("free_agent"), TestData.Back, note: "Top RB target");
        var e = Assert.Single(b.Entries);
        Assert.Equal(2, e.Grades.ReportCount);
        Assert.Equal(60.0, e.Grades.AverageOverall);
        Assert.Equal(65, e.Grades.LatestOverall);
        Assert.Equal(22m, e.CurrentApyMusd);
        Assert.Equal("Top RB target", e.Note);
        Assert.Equal(0, (await Add(await NewBoard(), TestData.Passer)).Entries[0].Grades.ReportCount);
    }

    public static TheoryData<string, CreateBoardRequest> BadBoards => new()
    {
        { "boardType", new CreateBoardRequest { Name = "X", BoardType = "trade", Season = 2027 } },
        { "season", new CreateBoardRequest { Name = "X", BoardType = "draft", Season = 1990 } },
        { "name", new CreateBoardRequest { Name = " ", BoardType = "draft", Season = 2027 } },
        { "tiers", new CreateBoardRequest { Name = "X", BoardType = "draft", Season = 2027, Tiers = ["A", "a"] } },
    };

    [Theory]
    [MemberData(nameof(BadBoards))]
    public async Task Board_creation_is_validated(string field, CreateBoardRequest request)
    {
        var response = await _scout.PostAsJsonAsync("/api/boards", request);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains(field, (await response.ValidationErrors()).Keys);
    }

    [Fact]
    public async Task Duplicate_name_in_a_season_and_duplicate_players_are_rejected()
    {
        var b = await NewBoard();
        var dup = await _scout.PostAsJsonAsync("/api/boards", new CreateBoardRequest { Name = b.Name, BoardType = "draft", Season = 2027 });
        Assert.Equal(HttpStatusCode.BadRequest, dup.StatusCode);

        b = await Add(b, TestData.ReceiverA);
        var again = await _scout.PostAsJsonAsync($"/api/boards/{b.BoardId}/entries", new AddEntryRequest { PlayerId = TestData.ReceiverA, TierId = b.Tiers[0].TierId });
        Assert.Contains("playerId", (await again.ValidationErrors()).Keys);
        var badTier = await _scout.PostAsJsonAsync($"/api/boards/{b.BoardId}/entries", new AddEntryRequest { PlayerId = TestData.Back, TierId = -1 });
        Assert.Contains("tierId", (await badTier.ValidationErrors()).Keys);
        var badPlayer = await _scout.PostAsJsonAsync($"/api/boards/{b.BoardId}/entries", new AddEntryRequest { PlayerId = "00-9999999", TierId = b.Tiers[0].TierId });
        Assert.Contains("playerId", (await badPlayer.ValidationErrors()).Keys);
    }

    [Fact]
    public async Task Tiers_can_be_added_and_boards_deleted_with_everything_on_them()
    {
        var b = await NewBoard();
        b = await (await _scout.PostAsJsonAsync($"/api/boards/{b.BoardId}/tiers", new AddTierRequest { Name = "Tier 4" })).ReadAs<BoardDto>();
        Assert.Equal("Tier 4", b.Tiers[^1].Name);
        b = await Add(b, TestData.ReceiverA, 3);
        await Move(b, TestData.ReceiverA, 0, 1);
        Assert.Equal(HttpStatusCode.NoContent, (await _scout.DeleteAsync($"/api/boards/{b.BoardId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _scout.GetAsync($"/api/boards/{b.BoardId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _scout.GetAsync($"/api/boards/{b.BoardId}/history")).StatusCode);
    }

    [Fact]
    public async Task Only_the_creator_or_an_admin_can_delete_a_board()
    {
        var b = await NewBoard();
        var other = factory.CreateClientAs("scout2");
        Assert.Equal(HttpStatusCode.Forbidden, (await other.DeleteAsync($"/api/boards/{b.BoardId}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _scout.GetAsync($"/api/boards/{b.BoardId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.DeleteAsync("/api/boards/999999")).StatusCode);

        var admin = factory.CreateClientAs("admin");
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/boards/{b.BoardId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _scout.GetAsync($"/api/boards/{b.BoardId}")).StatusCode);
    }

    [Fact]
    public async Task Board_list_shows_counts_and_creator()
    {
        var b = await Add(await NewBoard(), TestData.ReceiverA);
        var list = await (await factory.CreateClientAs("coach").GetAsync("/api/boards")).ReadAs<List<BoardSummaryDto>>();
        var row = list.Single(x => x.BoardId == b.BoardId);
        Assert.Equal(1, row.EntryCount);
        Assert.Equal("Test Scout", row.CreatedBy);
    }
}
