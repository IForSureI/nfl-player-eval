"""Create the database if needed and apply db/migrations/V###__*.sql scripts in order, once each."""

from __future__ import annotations

import re
from pathlib import Path

from .config import MIGRATIONS_DIR, Settings
from .db import connect

GO_SPLIT = re.compile(r"^\s*GO\s*$", re.IGNORECASE | re.MULTILINE)
NAME_RULE = re.compile(r"^V(\d{3})__[a-z0-9_]+\.sql$")

# Permission lists are fixed strings from this file, never user input.
APP_WRITE_GRANTS = [
    ("scout_report", "INSERT, UPDATE, DELETE"),
    ("scout_report_trait", "INSERT, UPDATE, DELETE"),
    ("app_user", "INSERT, UPDATE"),
    ("projection_run", "UPDATE"),
    ("board", "INSERT, UPDATE, DELETE"),
    ("board_tier", "INSERT, UPDATE, DELETE"),
    ("board_entry", "INSERT, UPDATE, DELETE"),
    ("board_entry_history", "INSERT"),
]


def migration_files(directory: Path = MIGRATIONS_DIR) -> list[Path]:
    files = sorted(p for p in directory.glob("*.sql") if NAME_RULE.match(p.name))
    versions = [p.name[:4] for p in files]
    if len(versions) != len(set(versions)):
        raise ValueError("duplicate migration version")
    return files


def split_batches(sql: str) -> list[str]:
    return [b.strip() for b in GO_SPLIT.split(sql) if b.strip()]


def ensure_database(settings: Settings) -> None:
    with connect(settings, database="master", autocommit=True) as conn:
        cur = conn.cursor()
        # sys.databases works on SQL Server and Azure SQL (where DB_ID() in master does not see user databases).
        cur.execute("SELECT COUNT(*) FROM sys.databases WHERE name = %s", (settings.db_name,))
        if cur.fetchone()[0] == 0:
            # Database names cannot be parameters. QUOTENAME makes the identifier safe.
            cur.execute("DECLARE @sql NVARCHAR(400) = N'CREATE DATABASE ' + QUOTENAME(%s); EXEC (@sql);",
                        (settings.db_name,))
            print(f"created database {settings.db_name}")


def apply_migrations(settings: Settings) -> list[str]:
    ensure_database(settings)
    applied_now: list[str] = []
    with connect(settings) as conn:
        cur = conn.cursor()
        cur.execute(
            """IF OBJECT_ID('dbo.schema_migration') IS NULL
               CREATE TABLE dbo.schema_migration (
                   version VARCHAR(10) NOT NULL PRIMARY KEY,
                   script_name NVARCHAR(200) NOT NULL,
                   applied_at_utc DATETIME2(0) NOT NULL DEFAULT SYSUTCDATETIME())"""
        )
        conn.commit()
        cur.execute("SELECT version FROM dbo.schema_migration")
        done = {row[0] for row in cur.fetchall()}
        for path in migration_files():
            version = path.name[:4]
            if version in done:
                continue
            for batch in split_batches(path.read_text()):
                cur.execute(batch)
            cur.execute(
                "INSERT INTO dbo.schema_migration (version, script_name) VALUES (%s, %s)",
                (version, path.name),
            )
            conn.commit()
            applied_now.append(path.name)
            print(f"applied {path.name}")
    return applied_now


def ensure_app_login(settings: Settings) -> None:
    """Create a least-privilege SQL login for the API: read everything, write only the tables users edit."""
    if not settings.app_password:
        print("APP_DB_PASSWORD not set, skipping app login")
        return
    with connect(settings, database="master", autocommit=True) as conn:
        cur = conn.cursor()
        cur.execute(
            """DECLARE @login SYSNAME = %s, @pwd NVARCHAR(128) = %s, @sql NVARCHAR(MAX);
               IF SUSER_ID(@login) IS NULL
                   -- Azure SQL Database (engine edition 5) always enforces password policy and rejects CHECK_POLICY.
                   SET @sql = N'CREATE LOGIN ' + QUOTENAME(@login) + N' WITH PASSWORD = ' + QUOTENAME(@pwd, '''')
                       + CASE WHEN CAST(SERVERPROPERTY('EngineEdition') AS INT) = 5 THEN N'' ELSE N', CHECK_POLICY = ON' END;
               ELSE
                   SET @sql = N'ALTER LOGIN ' + QUOTENAME(@login) + N' WITH PASSWORD = ' + QUOTENAME(@pwd, '''');
               EXEC sp_executesql @sql;""",
            (settings.app_login, settings.app_password),
        )
    with connect(settings, autocommit=True) as conn:
        cur = conn.cursor()
        cur.execute(
            """DECLARE @login SYSNAME = %s, @sql NVARCHAR(MAX);
               IF USER_ID(@login) IS NULL
               BEGIN
                   SET @sql = N'CREATE USER ' + QUOTENAME(@login) + N' FOR LOGIN ' + QUOTENAME(@login);
                   EXEC sp_executesql @sql;
               END
               SET @sql = N'GRANT SELECT ON SCHEMA::dbo TO ' + QUOTENAME(@login) + N';';
               EXEC sp_executesql @sql;""",
            (settings.app_login,),
        )
        # Tables the API may write. Everything else (players, stats, contracts, projections) is ETL-only.
        for table, perms in APP_WRITE_GRANTS:
            cur.execute(
                """DECLARE @login SYSNAME = %s, @table SYSNAME = %s, @perms NVARCHAR(100) = %s, @sql NVARCHAR(MAX);
                   IF OBJECT_ID(N'dbo.' + @table) IS NOT NULL
                   BEGIN
                       SET @sql = N'GRANT ' + @perms + N' ON dbo.' + QUOTENAME(@table) + N' TO ' + QUOTENAME(@login);
                       EXEC sp_executesql @sql;
                   END""",
                (settings.app_login, table, perms),
            )
    print(f"app login {settings.app_login} ready (SELECT on dbo, writes limited to {len(APP_WRITE_GRANTS)} tables)")

