using System.Net.Http.Json;
using System.Text.Json;

namespace PlayerEval.Api.Tests.Infrastructure;

public static class HttpExtensions
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static async Task<T> ReadAs<T>(this HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<T>(Json))!;

    public static async Task<Dictionary<string, string[]>> ValidationErrors(this HttpResponseMessage response)
    {
        var doc = await response.Content.ReadFromJsonAsync<JsonElement>(Json);
        return doc.GetProperty("errors").Deserialize<Dictionary<string, string[]>>(Json)!;
    }
}
