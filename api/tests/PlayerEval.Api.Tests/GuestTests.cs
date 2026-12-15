using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using PlayerEval.Api.Tests.Infrastructure;
using PlayerEval.Core.Dtos;

namespace PlayerEval.Api.Tests;

/// <summary>The API with guest access turned on, as on the public deployment.</summary>
public class GuestApiFactory : ApiFactory
{
    protected override bool GuestEnabled => true;
}

public class GuestOffTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Guest_sign_in_is_off_by_default()
    {
        var response = await factory.CreateClient().PostAsync("/api/auth/guest", null);
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}

public class GuestOnTests(GuestApiFactory factory) : IClassFixture<GuestApiFactory>
{
    private async Task<HttpClient> GuestClient()
    {
        var response = await factory.CreateClient().PostAsync("/api/auth/guest", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var login = await response.ReadAs<LoginResponse>();
        Assert.Equal("Coach", login.User.Role);
        Assert.Equal("coach", login.User.Username);
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.Token);
        return client;
    }

    [Fact]
    public async Task Guest_can_read()
    {
        var client = await GuestClient();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/boards")).StatusCode);
    }

    [Fact]
    public async Task Guest_cannot_write_or_manage_users()
    {
        var client = await GuestClient();
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync("/api/boards", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync("/api/scout-reports", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/users")).StatusCode);
    }
}
