-- V002: scout reports written by evaluators through the API.
-- Grades use the 20-80 scale (50 = NFL average starter trait) in steps of 5.

CREATE TABLE dbo.scout_report (
    scout_report_id      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_scout_report PRIMARY KEY,
    player_id            VARCHAR(10)    NOT NULL CONSTRAINT FK_scout_report_player REFERENCES dbo.player (player_id),
    author               NVARCHAR(100)  NOT NULL,
    report_date          DATE           NOT NULL,
    position_group       VARCHAR(5)     NOT NULL,
    overall_grade        TINYINT        NOT NULL CONSTRAINT CK_scout_report_overall CHECK (overall_grade BETWEEN 20 AND 80 AND overall_grade % 5 = 0),
    projection           VARCHAR(20)    NOT NULL,
    summary              NVARCHAR(4000) NULL,
    created_at_utc       DATETIME2(0)   NOT NULL CONSTRAINT DF_scout_report_created DEFAULT SYSUTCDATETIME(),
    updated_at_utc       DATETIME2(0)   NOT NULL CONSTRAINT DF_scout_report_updated DEFAULT SYSUTCDATETIME()
);
GO

CREATE INDEX IX_scout_report_player ON dbo.scout_report (player_id, report_date DESC);
GO

CREATE TABLE dbo.scout_report_trait (
    scout_report_id      INT           NOT NULL CONSTRAINT FK_scout_report_trait_report REFERENCES dbo.scout_report (scout_report_id) ON DELETE CASCADE,
    trait                VARCHAR(40)   NOT NULL,
    grade                TINYINT       NOT NULL CONSTRAINT CK_scout_report_trait_grade CHECK (grade BETWEEN 20 AND 80 AND grade % 5 = 0),
    CONSTRAINT PK_scout_report_trait PRIMARY KEY (scout_report_id, trait)
);
GO
