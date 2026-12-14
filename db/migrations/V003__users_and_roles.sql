-- V003: application users and roles for sign-in. Passwords are stored only as
-- ASP.NET Core Identity PBKDF2 hashes. One role per user.

CREATE TABLE dbo.app_user (
    user_id              INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_app_user PRIMARY KEY,
    username             VARCHAR(50)    NOT NULL CONSTRAINT UQ_app_user_username UNIQUE,
    display_name         NVARCHAR(100)  NOT NULL,
    password_hash        VARCHAR(400)   NOT NULL,
    role                 VARCHAR(10)    NOT NULL CONSTRAINT CK_app_user_role CHECK (role IN ('Scout', 'Analyst', 'Coach', 'Admin')),
    is_active            BIT            NOT NULL CONSTRAINT DF_app_user_active DEFAULT 1,
    created_at_utc       DATETIME2(0)   NOT NULL CONSTRAINT DF_app_user_created DEFAULT SYSUTCDATETIME(),
    last_login_utc       DATETIME2(0)   NULL
);
GO

-- Scout reports now belong to the user who wrote them. Older rows keep a NULL owner.
ALTER TABLE dbo.scout_report ADD author_user_id INT NULL
    CONSTRAINT FK_scout_report_author REFERENCES dbo.app_user (user_id);
GO

CREATE INDEX IX_scout_report_author ON dbo.scout_report (author_user_id);
GO
