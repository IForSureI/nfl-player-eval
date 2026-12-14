-- V004: next-season projections written by the ETL (etl/player_eval_etl/projections.py).
-- A run holds one model fit. Its validation errors and the naive baseline's errors are kept
-- next to the projections so the app can show both. Analysts choose which run is active.

CREATE TABLE dbo.projection_run (
    projection_run_id    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_projection_run PRIMARY KEY,
    model_name           VARCHAR(40)    NOT NULL,
    target_season        SMALLINT       NOT NULL,
    train_pairs          VARCHAR(40)    NOT NULL,
    validation_pair      VARCHAR(20)    NOT NULL,
    notes                NVARCHAR(400)  NULL,
    created_at_utc       DATETIME2(0)   NOT NULL CONSTRAINT DF_projection_run_created DEFAULT SYSUTCDATETIME(),
    is_active            BIT            NOT NULL CONSTRAINT DF_projection_run_active DEFAULT 0
);
GO

-- At most one active run.
CREATE UNIQUE INDEX UX_projection_run_active ON dbo.projection_run (is_active) WHERE is_active = 1;
GO

CREATE TABLE dbo.projection_metric (
    projection_run_id    INT           NOT NULL CONSTRAINT FK_projection_metric_run REFERENCES dbo.projection_run (projection_run_id) ON DELETE CASCADE,
    metric               VARCHAR(20)   NOT NULL,
    n_train              INT           NOT NULL,
    n_validation         INT           NOT NULL,
    model_mae            FLOAT         NOT NULL,
    baseline_mae         FLOAT         NOT NULL,
    band_low             FLOAT         NOT NULL,   -- added to the projection for the 80% band
    band_high            FLOAT         NOT NULL,
    band_coverage        FLOAT         NOT NULL,   -- share of validation players inside the band
    CONSTRAINT PK_projection_metric PRIMARY KEY (projection_run_id, metric)
);
GO

CREATE TABLE dbo.player_projection (
    projection_run_id    INT           NOT NULL CONSTRAINT FK_player_projection_run REFERENCES dbo.projection_run (projection_run_id) ON DELETE CASCADE,
    player_id            VARCHAR(10)   NOT NULL CONSTRAINT FK_player_projection_player REFERENCES dbo.player (player_id),
    metric               VARCHAR(20)   NOT NULL,
    season               SMALLINT      NOT NULL,
    position_group       VARCHAR(5)    NOT NULL,
    projected            FLOAT         NOT NULL,
    band_low             FLOAT         NOT NULL,
    band_high            FLOAT         NOT NULL,
    last_season_value    FLOAT         NOT NULL,
    last_season_volume   INT           NOT NULL,
    CONSTRAINT PK_player_projection PRIMARY KEY (projection_run_id, player_id, metric)
);
GO

CREATE INDEX IX_player_projection_player ON dbo.player_projection (player_id, projection_run_id);
GO
