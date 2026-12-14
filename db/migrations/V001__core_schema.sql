-- V001: core player, usage and contract tables.
-- Target: Microsoft SQL Server 2019+. Applied in order by etl/player_eval_etl/migrate.py.

CREATE TABLE dbo.player (
    player_id            VARCHAR(10)    NOT NULL CONSTRAINT PK_player PRIMARY KEY, -- nflverse gsis_id, e.g. 00-0036442
    display_name         NVARCHAR(100)  NOT NULL,
    first_name           NVARCHAR(50)   NULL,
    last_name            NVARCHAR(60)   NULL,
    position             VARCHAR(5)     NULL,
    position_group       VARCHAR(5)     NULL,
    latest_team          VARCHAR(3)     NULL,
    status               VARCHAR(5)     NULL,
    birth_date           DATE           NULL,
    height_in            SMALLINT       NULL,
    weight_lb            SMALLINT       NULL,
    college              NVARCHAR(200)  NULL,
    rookie_season        SMALLINT       NULL,
    years_of_experience  SMALLINT       NULL,
    draft_year           SMALLINT       NULL,
    draft_round          TINYINT        NULL,
    draft_pick           SMALLINT       NULL,
    draft_team           VARCHAR(3)     NULL,
    pfr_id               VARCHAR(12)    NULL,
    otc_id               INT            NULL,
    headshot_url         NVARCHAR(300)  NULL
);
GO

CREATE INDEX IX_player_display_name ON dbo.player (display_name);
CREATE INDEX IX_player_position_team ON dbo.player (position_group, latest_team) INCLUDE (display_name, position);
GO

-- One row per player per regular-season week. Joins nflverse player_stats (gsis_id)
-- with nflverse snap_counts (pfr_id mapped to gsis_id through the players table).
CREATE TABLE dbo.player_week (
    player_id            VARCHAR(10)   NOT NULL CONSTRAINT FK_player_week_player REFERENCES dbo.player (player_id),
    season               SMALLINT      NOT NULL,
    week                 TINYINT       NOT NULL,
    team                 VARCHAR(3)    NULL,
    opponent             VARCHAR(3)    NULL,
    offense_snaps        SMALLINT      NULL,
    offense_pct          DECIMAL(5,4)  NULL,
    defense_snaps        SMALLINT      NULL,
    defense_pct          DECIMAL(5,4)  NULL,
    st_snaps             SMALLINT      NULL,
    attempts             SMALLINT      NOT NULL DEFAULT 0,
    completions          SMALLINT      NOT NULL DEFAULT 0,
    passing_yards        SMALLINT      NOT NULL DEFAULT 0,
    passing_tds          TINYINT       NOT NULL DEFAULT 0,
    interceptions        TINYINT       NOT NULL DEFAULT 0,
    sacks_suffered       TINYINT       NOT NULL DEFAULT 0,
    passing_epa          FLOAT         NULL,
    carries              SMALLINT      NOT NULL DEFAULT 0,
    rushing_yards        SMALLINT      NOT NULL DEFAULT 0,
    rushing_tds          TINYINT       NOT NULL DEFAULT 0,
    rushing_epa          FLOAT         NULL,
    targets              SMALLINT      NOT NULL DEFAULT 0,
    receptions           SMALLINT      NOT NULL DEFAULT 0,
    receiving_yards      SMALLINT      NOT NULL DEFAULT 0,
    receiving_tds        TINYINT       NOT NULL DEFAULT 0,
    receiving_air_yards  SMALLINT      NOT NULL DEFAULT 0,
    receiving_epa        FLOAT         NULL,
    target_share         FLOAT         NULL,
    tackles              SMALLINT      NOT NULL DEFAULT 0,
    sacks                DECIMAL(4,1)  NOT NULL DEFAULT 0,
    qb_hits              SMALLINT      NOT NULL DEFAULT 0,
    def_interceptions    SMALLINT      NOT NULL DEFAULT 0,
    passes_defended      SMALLINT      NOT NULL DEFAULT 0,
    CONSTRAINT PK_player_week PRIMARY KEY (player_id, season, week)
);
GO

CREATE INDEX IX_player_week_season_team ON dbo.player_week (season, team);
GO

-- Regular-season totals, built by the ETL from dbo.player_week so the two always reconcile.
CREATE TABLE dbo.player_season (
    player_id            VARCHAR(10)   NOT NULL CONSTRAINT FK_player_season_player REFERENCES dbo.player (player_id),
    season               SMALLINT      NOT NULL,
    team                 VARCHAR(3)    NULL,       -- team in the player's last game of the season
    games                TINYINT       NOT NULL,
    offense_snaps        INT           NOT NULL DEFAULT 0,
    offense_pct_avg      DECIMAL(5,4)  NULL,
    defense_snaps        INT           NOT NULL DEFAULT 0,
    st_snaps             INT           NOT NULL DEFAULT 0,
    attempts             INT           NOT NULL DEFAULT 0,
    completions          INT           NOT NULL DEFAULT 0,
    passing_yards        INT           NOT NULL DEFAULT 0,
    passing_tds          INT           NOT NULL DEFAULT 0,
    interceptions        INT           NOT NULL DEFAULT 0,
    sacks_suffered       INT           NOT NULL DEFAULT 0,
    passing_epa          FLOAT         NULL,
    carries              INT           NOT NULL DEFAULT 0,
    rushing_yards        INT           NOT NULL DEFAULT 0,
    rushing_tds          INT           NOT NULL DEFAULT 0,
    rushing_epa          FLOAT         NULL,
    targets              INT           NOT NULL DEFAULT 0,
    receptions           INT           NOT NULL DEFAULT 0,
    receiving_yards      INT           NOT NULL DEFAULT 0,
    receiving_tds        INT           NOT NULL DEFAULT 0,
    receiving_air_yards  INT           NOT NULL DEFAULT 0,
    receiving_epa        FLOAT         NULL,
    target_share_avg     FLOAT         NULL,
    tackles              INT           NOT NULL DEFAULT 0,
    sacks                DECIMAL(5,1)  NOT NULL DEFAULT 0,
    qb_hits              INT           NOT NULL DEFAULT 0,
    def_interceptions    INT           NOT NULL DEFAULT 0,
    passes_defended      INT           NOT NULL DEFAULT 0,
    CONSTRAINT PK_player_season PRIMARY KEY (player_id, season)
);
GO

CREATE INDEX IX_player_season_season ON dbo.player_season (season) INCLUDE (team, offense_snaps, targets, carries, attempts);
GO

-- Contracts from the nflverse contracts release (sourced from OverTheCap). Money in millions of USD.
CREATE TABLE dbo.contract (
    contract_id          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_contract PRIMARY KEY,
    player_id            VARCHAR(10)   NOT NULL CONSTRAINT FK_contract_player REFERENCES dbo.player (player_id),
    team                 NVARCHAR(40)  NOT NULL,
    year_signed          SMALLINT      NOT NULL,
    years                TINYINT       NULL,
    value_musd           DECIMAL(9,3)  NULL,
    apy_musd             DECIMAL(9,3)  NULL,
    guaranteed_musd      DECIMAL(9,3)  NULL,
    apy_cap_pct          DECIMAL(6,4)  NULL,
    is_active            BIT           NOT NULL
);
GO

CREATE INDEX IX_contract_player ON dbo.contract (player_id, year_signed DESC);
GO

-- Audit trail for every ETL run: where each table came from and when it was pulled.
CREATE TABLE dbo.data_load (
    data_load_id         INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_data_load PRIMARY KEY,
    source_name          VARCHAR(60)    NOT NULL,
    source_url           NVARCHAR(400)  NOT NULL,
    pulled_at_utc        DATETIME2(0)   NOT NULL,
    rows_read            INT            NOT NULL,
    rows_loaded          INT            NOT NULL,
    rows_rejected        INT            NOT NULL,
    notes                NVARCHAR(400)  NULL
);
GO
