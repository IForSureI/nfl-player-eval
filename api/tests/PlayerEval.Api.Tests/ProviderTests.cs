using PlayerEval.Api.Tests.Infrastructure;
using Xunit.Abstractions;

namespace PlayerEval.Api.Tests;

/// <summary>Writes which database provider the run used, so CI logs show it plainly.</summary>
public class ProviderTests(ITestOutputHelper output)
{
    [Fact]
    public void Reports_the_database_provider()
    {
        output.WriteLine($"API tests ran against: {TestDatabase.ProviderName}");
        Assert.False(string.IsNullOrEmpty(TestDatabase.ProviderName));
    }
}
