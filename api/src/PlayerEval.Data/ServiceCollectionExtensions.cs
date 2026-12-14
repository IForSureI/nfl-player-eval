using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using PlayerEval.Core.Abstractions;
using PlayerEval.Core.Entities;
using PlayerEval.Data.Queries;

namespace PlayerEval.Data;

public static class ServiceCollectionExtensions
{
    public static IServiceCollection AddPlayerEvalData(this IServiceCollection services, string connectionString)
    {
        services.AddDbContext<PlayerEvalDbContext>(o => o.UseSqlServer(connectionString, sql => sql.EnableRetryOnFailure(3)));
        services.AddScoped<IPlayerQueries, PlayerQueries>();
        services.AddScoped<ILeaderboardQueries, LeaderboardQueries>();
        services.AddScoped<ITeamQueries, TeamQueries>();
        services.AddScoped<IPercentileQueries, PercentileQueries>();
        services.AddScoped<IScoutReportService, ScoutReportService>();
        services.AddScoped<IUserService, UserService>();
        services.AddScoped<IProjectionQueries, ProjectionQueries>();
        services.AddScoped<IBoardService, BoardService>();
        services.AddSingleton<IPasswordHasher<AppUser>, PasswordHasher<AppUser>>();
        services.AddSingleton(TimeProvider.System);
        return services;
    }
}
