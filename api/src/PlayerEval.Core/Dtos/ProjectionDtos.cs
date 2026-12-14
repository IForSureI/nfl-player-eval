namespace PlayerEval.Core.Dtos;

public record ProjectionMetricDto(
    string Metric, string Label, int NTrain, int NValidation, double ModelMae, double BaselineMae,
    bool BeatsBaseline, double BandLow, double BandHigh, double BandCoverage);

public record ProjectionRunDto(
    int ProjectionRunId, string ModelName, short TargetSeason, string TrainPairs, string ValidationPair,
    string? Notes, DateTime CreatedAtUtc, bool IsActive, IReadOnlyList<ProjectionMetricDto> Metrics);

public record PlayerProjectionDto(
    string Metric, string Label, short Season, double Projected, double BandLow, double BandHigh,
    double LastSeasonValue, int LastSeasonVolume, ProjectionMetricDto Validation);

public record PlayerProjectionsDto(string PlayerId, ProjectionRunDto? Run, IReadOnlyList<PlayerProjectionDto> Projections);

public record ProjectionRowDto(
    int Rank, string PlayerId, string DisplayName, string? Team, string PositionGroup, double Projected,
    double BandLow, double BandHigh, double LastSeasonValue, int LastSeasonVolume);

public record ProjectionBoardDto(string Metric, string Label, string? Position, short Season, ProjectionMetricDto Validation, IReadOnlyList<ProjectionRowDto> Rows);
