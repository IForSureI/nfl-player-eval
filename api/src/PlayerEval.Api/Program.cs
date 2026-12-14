using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.EntityFrameworkCore;
using Microsoft.OpenApi.Models;
using PlayerEval.Data;

var builder = WebApplication.CreateBuilder(args);

// The connection string comes from the environment (ConnectionStrings__PlayerEval) or user secrets.
// It is never committed. Tests replace the database registration, so they skip this check.
var connectionString = builder.Configuration.GetConnectionString("PlayerEval");
if (string.IsNullOrWhiteSpace(connectionString) && !builder.Environment.IsEnvironment("Testing"))
    throw new InvalidOperationException("Set ConnectionStrings__PlayerEval to a SQL Server connection string.");

builder.Services.AddPlayerEvalData(connectionString ?? "Server=unused");
builder.Services
    .AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.Never);
builder.Services.AddProblemDetails();
builder.Services.AddHealthChecks().AddDbContextCheck<PlayerEvalDbContext>("database");
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(o =>
{
    o.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "Player Evaluation API",
        Version = "v1",
        Description = "Player search, profiles, position boards and scout reports on nflverse data.",
    });
    o.IncludeXmlComments(Path.Combine(AppContext.BaseDirectory, "PlayerEval.Api.xml"));
});

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(allowedOrigins).AllowAnyHeader().WithMethods("GET", "POST", "PUT", "DELETE")));

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseSwagger();
app.UseSwaggerUI();
app.UseCors();
app.Use(async (ctx, next) =>
{
    ctx.Response.Headers.XContentTypeOptions = "nosniff";
    ctx.Response.Headers["Referrer-Policy"] = "no-referrer";
    await next();
});
app.MapControllers();
app.MapHealthChecks("/health", new HealthCheckOptions());

app.Run();

/// <summary>Entry point, public so integration tests can host the app.</summary>
public partial class Program;
