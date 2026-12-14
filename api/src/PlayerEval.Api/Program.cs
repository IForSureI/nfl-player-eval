using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using PlayerEval.Api.Auth;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Auth;
using PlayerEval.Data;

var builder = WebApplication.CreateBuilder(args);
var isTesting = builder.Environment.IsEnvironment("Testing");

// The connection string and signing key come from the environment (ConnectionStrings__PlayerEval,
// Jwt__SigningKey) or user secrets. Neither is committed. Tests supply their own.
var connectionString = builder.Configuration.GetConnectionString("PlayerEval");
if (string.IsNullOrWhiteSpace(connectionString) && !isTesting)
    throw new InvalidOperationException("Set ConnectionStrings__PlayerEval to a SQL Server connection string.");

var jwt = builder.Configuration.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions();
if (jwt.SigningKey.Length < JwtOptions.MinKeyLength)
    throw new InvalidOperationException($"Set Jwt__SigningKey to a random value of at least {JwtOptions.MinKeyLength} characters.");
builder.Services.Configure<JwtOptions>(builder.Configuration.GetSection("Jwt"));

builder.Services.AddPlayerEvalData(connectionString ?? "Server=unused");
builder.Services.AddSingleton<TokenService>();

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.MapInboundClaims = false;
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidIssuer = jwt.Issuer,
            ValidAudience = jwt.Audience,
            IssuerSigningKey = TokenService.Key(jwt),
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            NameClaimType = TokenService.NameClaim,
            RoleClaimType = TokenService.RoleClaim,
            ClockSkew = TimeSpan.FromMinutes(1),
        };
        // A token stops working as soon as its user is deactivated or changes role.
        o.Events = new JwtBearerEvents
        {
            OnTokenValidated = async ctx =>
            {
                var users = ctx.HttpContext.RequestServices.GetRequiredService<IUserService>();
                var claims = ctx.Principal!;
                if (!int.TryParse(claims.FindFirst(TokenService.UserIdClaim)?.Value, out var id))
                {
                    ctx.Fail("Missing user id");
                    return;
                }
                var user = await users.GetAsync(id, ctx.HttpContext.RequestAborted);
                if (user is null || !user.IsActive || user.Role != claims.FindFirst(TokenService.RoleClaim)?.Value)
                    ctx.Fail("User is inactive or role changed");
            },
        };
    });

// Token lifetime is checked against the app's TimeProvider, the same clock that issues tokens.
builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<TimeProvider>((o, clock) => o.TokenValidationParameters.LifetimeValidator = (notBefore, expires, _, p) =>
    {
        var now = clock.GetUtcNow().UtcDateTime;
        return expires is not null && expires.Value > now - p.ClockSkew && (notBefore is null || notBefore.Value <= now + p.ClockSkew);
    });

builder.Services.AddAuthorization(o =>
{
    foreach (var (policy, roles) in Policies.RolesFor)
        o.AddPolicy(policy, p => p.RequireAuthenticatedUser().RequireRole(roles));
    // Anything not marked otherwise needs a signed-in user.
    o.FallbackPolicy = new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build();
});

builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    var permit = builder.Configuration.GetValue("Auth:LoginAttemptsPerMinute", 10);
    o.AddPolicy("login", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = permit, Window = TimeSpan.FromMinutes(1) }));
});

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
        Description = "Player search, profiles, position boards, projections, draft and free-agent boards, and scout reports on nflverse data. Sign in with POST /api/auth/login and send the token as a Bearer header.",
    });
    o.IncludeXmlComments(Path.Combine(AppContext.BaseDirectory, "PlayerEval.Api.xml"));
    var scheme = new OpenApiSecurityScheme
    {
        Name = "Authorization", Type = SecuritySchemeType.Http, Scheme = "bearer", BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" },
    };
    o.AddSecurityDefinition("Bearer", scheme);
    o.AddSecurityRequirement(new OpenApiSecurityRequirement { [scheme] = [] });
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
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.MapControllers();
app.MapHealthChecks("/health", new HealthCheckOptions()).AllowAnonymous();

if (!isTesting)
    await DemoUserSeeder.SeedAsync(app.Services, app.Configuration, app.Logger);

app.Run();

/// <summary>Entry point, public so integration tests can host the app.</summary>
public partial class Program;
