-- V005: draft and free-agent preference boards.
-- A board has ordered tiers. Each entry sits in one tier at a position (tier_rank).
-- The overall rank is tier order first, then tier_rank. Every add, move and remove is logged.

CREATE TABLE dbo.board (
    board_id             INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_board PRIMARY KEY,
    name                 NVARCHAR(100)  NOT NULL,
    board_type           VARCHAR(12)    NOT NULL CONSTRAINT CK_board_type CHECK (board_type IN ('draft', 'free_agent')),
    season               SMALLINT       NOT NULL,
    created_by_user_id   INT            NOT NULL CONSTRAINT FK_board_created_by REFERENCES dbo.app_user (user_id),
    created_at_utc       DATETIME2(0)   NOT NULL,
    updated_at_utc       DATETIME2(0)   NOT NULL,
    CONSTRAINT UQ_board_name_season UNIQUE (name, season)
);
GO

CREATE TABLE dbo.board_tier (
    tier_id              INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_board_tier PRIMARY KEY,
    board_id             INT            NOT NULL CONSTRAINT FK_board_tier_board REFERENCES dbo.board (board_id) ON DELETE CASCADE,
    name                 NVARCHAR(50)   NOT NULL,
    sort_order           INT            NOT NULL
);
GO

CREATE INDEX IX_board_tier_board ON dbo.board_tier (board_id, sort_order);
GO

CREATE TABLE dbo.board_entry (
    entry_id             INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_board_entry PRIMARY KEY,
    board_id             INT            NOT NULL CONSTRAINT FK_board_entry_board REFERENCES dbo.board (board_id) ON DELETE CASCADE,
    tier_id              INT            NOT NULL CONSTRAINT FK_board_entry_tier REFERENCES dbo.board_tier (tier_id),
    player_id            VARCHAR(10)    NOT NULL CONSTRAINT FK_board_entry_player REFERENCES dbo.player (player_id),
    tier_rank            INT            NOT NULL,
    note                 NVARCHAR(500)  NULL,
    added_by_user_id     INT            NOT NULL CONSTRAINT FK_board_entry_added_by REFERENCES dbo.app_user (user_id),
    added_at_utc         DATETIME2(0)   NOT NULL,
    CONSTRAINT UQ_board_entry_player UNIQUE (board_id, player_id)
);
GO

CREATE INDEX IX_board_entry_tier ON dbo.board_entry (tier_id, tier_rank);
GO

-- Tier names are copied in, so history stays readable if a tier is renamed later.
CREATE TABLE dbo.board_entry_history (
    history_id           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_board_entry_history PRIMARY KEY,
    board_id             INT            NOT NULL CONSTRAINT FK_board_history_board REFERENCES dbo.board (board_id) ON DELETE CASCADE,
    player_id            VARCHAR(10)    NOT NULL CONSTRAINT FK_board_history_player REFERENCES dbo.player (player_id),
    action               VARCHAR(10)    NOT NULL CONSTRAINT CK_board_history_action CHECK (action IN ('add', 'move', 'remove')),
    from_rank            INT            NULL,
    to_rank              INT            NULL,
    from_tier            NVARCHAR(50)   NULL,
    to_tier              NVARCHAR(50)   NULL,
    changed_by_user_id   INT            NOT NULL CONSTRAINT FK_board_history_user REFERENCES dbo.app_user (user_id),
    changed_at_utc       DATETIME2(0)   NOT NULL
);
GO

CREATE INDEX IX_board_history_board ON dbo.board_entry_history (board_id, changed_at_utc DESC);
GO
