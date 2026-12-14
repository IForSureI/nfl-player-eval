"""Settings for the ETL. Everything that differs between machines comes from the environment."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

RELEASE_BASE = "https://github.com/nflverse/nflverse-data/releases/download"

REPO_ROOT = Path(__file__).resolve().parents[2]
MIGRATIONS_DIR = REPO_ROOT / "db" / "migrations"


def source_urls(seasons: list[int]) -> dict[str, str]:
    """Map a local file name to its nflverse release URL."""
    urls = {
        "players.csv": f"{RELEASE_BASE}/players/players.csv",
        "historical_contracts.parquet": f"{RELEASE_BASE}/contracts/historical_contracts.parquet",
    }
    for season in seasons:
        urls[f"stats_player_week_{season}.csv"] = (
            f"{RELEASE_BASE}/stats_player/stats_player_week_{season}.csv"
        )
        urls[f"snap_counts_{season}.csv"] = f"{RELEASE_BASE}/snap_counts/snap_counts_{season}.csv"
    return urls


def _parse_seasons(raw: str) -> list[int]:
    return sorted({int(s) for s in raw.split(",") if s.strip()})


def _seasons_from_env() -> list[int]:
    # 2026 is in progress: its weeks load for the boards and profiles, but it is not used to fit projections.
    return _parse_seasons(os.environ.get("NFL_SEASONS", "2023,2024,2025,2026"))


def _projection_seasons_from_env() -> list[int]:
    # Three complete seasons: train on the first pair, validate on the second, project the season after the last.
    return _parse_seasons(os.environ.get("PROJECTION_SEASONS", "2023,2024,2025"))


@dataclass(frozen=True)
class Settings:
    db_host: str = field(default_factory=lambda: os.environ.get("DB_HOST", "localhost"))
    db_port: int = field(default_factory=lambda: int(os.environ.get("DB_PORT", "1433")))
    db_name: str = field(default_factory=lambda: os.environ.get("DB_NAME", "PlayerEval"))
    db_admin_user: str = field(default_factory=lambda: os.environ.get("DB_ADMIN_USER", "sa"))
    db_admin_password: str = field(default_factory=lambda: os.environ.get("MSSQL_SA_PASSWORD", ""))
    app_login: str = field(default_factory=lambda: os.environ.get("APP_DB_USER", "player_eval_app"))
    app_password: str = field(default_factory=lambda: os.environ.get("APP_DB_PASSWORD", ""))
    seasons: list[int] = field(default_factory=_seasons_from_env)
    projection_seasons: list[int] = field(default_factory=_projection_seasons_from_env)
    data_dir: Path = field(
        default_factory=lambda: Path(os.environ.get("DATA_DIR", REPO_ROOT / "data" / "raw"))
    )

    def require_admin_password(self) -> str:
        if not self.db_admin_password:
            raise SystemExit("MSSQL_SA_PASSWORD is not set. Copy .env.example to .env and fill it in.")
        return self.db_admin_password
