using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using PlayerEval.Api.Tests.Infrastructure;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Tests;

public class AuthTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private Task<HttpResponseMessage> Login(string user, string password) =>
        factory.CreateClient().PostAsJsonAsync("/api/auth/login", new LoginRequest(user, password));

    [Fact]
    public async Task Valid_login_returns_a_token_that_works()
    {
        var response = await Login("Coach", TestData.Password); // usernames are case-insensitive
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var login = await response.ReadAs<LoginResponse>();
        Assert.Equal("Coach", login.User.Role);
        Assert.Equal(ApiFactory.Now.UtcDateTime.AddMinutes(480), login.ExpiresAtUtc);

        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.Token);
        var me = await (await client.GetAsync("/api/auth/me")).ReadAs<UserDto>();
        Assert.Equal("coach", me.Username);
    }

    [Theory]
    [InlineData("coach", "wrong-password-123")]
    [InlineData("nobody", TestData.Password)]
    [InlineData("retired", TestData.Password)] // deactivated account
    [InlineData("", "")]
    public async Task Failed_logins_return_401_with_one_generic_message(string user, string password)
    {
        var response = await Login(user, password);
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Contains("Username or password is incorrect.", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Requests_without_a_token_are_401_but_health_is_open()
    {
        var anon = factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync("/api/players")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await anon.GetAsync("/health")).StatusCode);
    }

    [Fact]
    public async Task Tampered_and_foreign_tokens_are_rejected()
    {
        var good = factory.CreateClientAs("coach").DefaultRequestHeaders.Authorization!.Parameter!;
        var parts = good.Split('.');
        // Swap the payload for one claiming Admin. The signature no longer matches.
        var forged = $"{parts[0]}.{Convert.ToBase64String("{\"sub\":\"1\",\"role\":\"Admin\"}"u8.ToArray()).TrimEnd('=')}.{parts[2]}";
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", forged);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/players")).StatusCode);
    }

    [Fact]
    public async Task Token_of_a_deactivated_user_stops_working()
    {
        var retired = factory.CreateClientAs("retired");
        Assert.Equal(HttpStatusCode.Unauthorized, (await retired.GetAsync("/api/players")).StatusCode);
    }

    [Fact]
    public async Task Changing_a_role_invalidates_existing_tokens()
    {
        var admin = factory.CreateClientAs("admin");
        var created = await (await admin.PostAsJsonAsync("/api/users", new CreateUserRequest
        {
            Username = "temp.scout", DisplayName = "Temp Scout", Role = "Scout", Password = "a-long-enough-password",
        })).ReadAs<UserDto>();
        var temp = factory.CreateClientAs("temp.scout");
        Assert.Equal(HttpStatusCode.OK, (await temp.GetAsync("/api/players")).StatusCode);

        (await admin.PutAsJsonAsync($"/api/users/{created.UserId}", new UpdateUserRequest { Role = "Coach" })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Unauthorized, (await temp.GetAsync("/api/players")).StatusCode);
    }

    public static TheoryData<string, CreateUserRequest> BadUsers => new()
    {
        { "password", new CreateUserRequest { Username = "short.pw", DisplayName = "X", Role = "Scout", Password = "short" } },
        { "role", new CreateUserRequest { Username = "bad.role", DisplayName = "X", Role = "GM", Password = "a-long-enough-password" } },
        { "username", new CreateUserRequest { Username = "Bad Name!", DisplayName = "X", Role = "Scout", Password = "a-long-enough-password" } },
        { "username", new CreateUserRequest { Username = "scout", DisplayName = "X", Role = "Scout", Password = "a-long-enough-password" } },
        { "displayName", new CreateUserRequest { Username = "no.name", DisplayName = " ", Role = "Scout", Password = "a-long-enough-password" } },
    };

    [Theory]
    [MemberData(nameof(BadUsers))]
    public async Task Admin_user_creation_is_validated(string field, CreateUserRequest request)
    {
        var response = await factory.CreateClientAs("admin").PostAsJsonAsync("/api/users", request);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains(field, (await response.ValidationErrors()).Keys);
    }

    [Fact]
    public async Task Admin_cannot_remove_their_own_admin_access()
    {
        var admin = factory.CreateClientAs("admin");
        var me = await (await admin.GetAsync("/api/auth/me")).ReadAs<UserDto>();
        var response = await admin.PutAsJsonAsync($"/api/users/{me.UserId}", new UpdateUserRequest { Role = "Scout" });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Users_list_never_exposes_password_hashes()
    {
        var body = await (await factory.CreateClientAs("admin").GetAsync("/api/users")).Content.ReadAsStringAsync();
        Assert.DoesNotContain("hash", body, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("\"scout2\"", body);
    }
}

public class LoginRateLimitTests(RateLimitedApiFactory factory) : IClassFixture<RateLimitedApiFactory>
{
    [Fact]
    public async Task Repeated_login_attempts_are_throttled()
    {
        var client = factory.CreateClient();
        var codes = new List<HttpStatusCode>();
        for (var i = 0; i < 5; i++)
            codes.Add((await client.PostAsJsonAsync("/api/auth/login", new LoginRequest("coach", "wrong-password-123"))).StatusCode);
        Assert.Equal(3, codes.Count(c => c == HttpStatusCode.Unauthorized));
        Assert.Equal(2, codes.Count(c => c == HttpStatusCode.TooManyRequests));
    }
}

public class AccountLockoutTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static LoginRequest Wrong(string name) => new(name, "wrong-password-123");

    [Fact]
    public async Task Five_failures_lock_the_username_even_with_the_right_password()
    {
        var client = factory.CreateClient();
        for (var i = 0; i < 5; i++)
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/login", Wrong("Analyst"))).StatusCode);

        var locked = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest("analyst", TestData.Password));
        Assert.Equal(HttpStatusCode.TooManyRequests, locked.StatusCode);
        Assert.Contains("Try again in 15 minutes", await locked.Content.ReadAsStringAsync());

        // Other accounts are not affected.
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/auth/login", new LoginRequest("coach", TestData.Password))).StatusCode);
    }

    [Fact]
    public async Task Unknown_usernames_lock_the_same_way_so_a_lockout_reveals_nothing()
    {
        var client = factory.CreateClient();
        for (var i = 0; i < 5; i++)
            await client.PostAsJsonAsync("/api/auth/login", Wrong("nobody-here"));
        Assert.Equal(HttpStatusCode.TooManyRequests, (await client.PostAsJsonAsync("/api/auth/login", Wrong("nobody-here"))).StatusCode);
    }

    [Fact]
    public async Task A_successful_sign_in_resets_the_count()
    {
        var client = factory.CreateClient();
        for (var i = 0; i < 4; i++)
            await client.PostAsJsonAsync("/api/auth/login", Wrong("scout2"));
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/auth/login", new LoginRequest("scout2", TestData.Password))).StatusCode);
        for (var i = 0; i < 4; i++)
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/login", Wrong("scout2"))).StatusCode);
    }

    [Fact]
    public async Task Responses_carry_security_headers()
    {
        var response = await factory.CreateClient().GetAsync("/health");
        Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());
        Assert.Contains("frame-ancestors 'none'", response.Headers.GetValues("Content-Security-Policy").Single());
        // Swagger is off outside development.
        Assert.NotEqual(HttpStatusCode.OK, (await factory.CreateClient().GetAsync("/swagger/v1/swagger.json")).StatusCode);
    }
}
