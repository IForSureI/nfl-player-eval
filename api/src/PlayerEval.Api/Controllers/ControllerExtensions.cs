using Microsoft.AspNetCore.Mvc;

namespace PlayerEval.Api.Controllers;

internal static class ControllerExtensions
{
    public static ActionResult Invalid(this ControllerBase c, IReadOnlyDictionary<string, string[]> errors) =>
        c.ValidationProblem(new ValidationProblemDetails(errors.ToDictionary(e => e.Key, e => e.Value)));
}
