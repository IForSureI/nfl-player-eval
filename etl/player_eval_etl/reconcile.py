"""Reconciliation checks: source files vs transformed frames vs SQL Server.

Each check returns (name, passed, detail). The CLI exits non-zero if any check fails.
"""

from __future__ import annotations

from dataclasses import dataclass

import pandas as pd

TOTAL_COLUMNS = ["targets", "carries", "attempts", "receiving_yards", "rushing_yards"]
SNAP_TOTAL_COLUMNS = ["offense_snaps", "defense_snaps"]


@dataclass
class Check:
    name: str
    passed: bool
    detail: str


def frame_checks(
    stats: pd.DataFrame, snaps: pd.DataFrame, players: pd.DataFrame, weeks: pd.DataFrame, seasons: pd.DataFrame
) -> list[Check]:
    """Checks that need no database: the transform kept every in-scope source row and total."""
    checks: list[Check] = []
    known = set(players["gsis_id"])
    pfr_known = set(players["pfr_id"].dropna())

    reg_stats = stats[(stats["season_type"] == "REG") & stats["player_id"].isin(known)]
    for col in TOTAL_COLUMNS:
        src, out = float(reg_stats[col].fillna(0).sum()), float(weeks[col].sum())
        checks.append(Check(f"source total {col} == player_week total", abs(src - out) < 1e-6, f"{src:.0f} vs {out:.0f}"))

    reg_snaps = snaps[(snaps["game_type"] == "REG") & snaps["pfr_player_id"].isin(pfr_known)]
    for col in SNAP_TOTAL_COLUMNS:
        src, out = float(reg_snaps[col].fillna(0).sum()), float(weeks[col].fillna(0).sum())
        checks.append(Check(f"source total {col} == player_week total", abs(src - out) < 1e-6, f"{src:.0f} vs {out:.0f}"))

    stat_keys = set(zip(reg_stats["player_id"], reg_stats["season"], reg_stats["week"]))
    week_keys = set(zip(weeks["player_id"], weeks["season"], weeks["week"]))
    missing = len(stat_keys - week_keys)
    checks.append(Check("every in-scope stats row has a player_week row", missing == 0, f"{missing} missing"))

    dupes = int(weeks.duplicated(["player_id", "season", "week"]).sum())
    checks.append(Check("player_week key unique", dupes == 0, f"{dupes} duplicates"))

    expected_seasons = weeks[["player_id", "season"]].drop_duplicates().shape[0]
    checks.append(Check("one player_season row per player and season", expected_seasons == len(seasons),
                        f"{expected_seasons} vs {len(seasons)}"))
    for col in TOTAL_COLUMNS:
        a, b = float(weeks[col].sum()), float(seasons[col].sum())
        checks.append(Check(f"player_season {col} sums to player_week", abs(a - b) < 1e-6, f"{a:.0f} vs {b:.0f}"))
    return checks


def db_checks(conn, players: pd.DataFrame, weeks: pd.DataFrame, seasons: pd.DataFrame, contracts: pd.DataFrame) -> list[Check]:
    """Checks that the database holds exactly what the transform produced and that keys line up."""
    cur = conn.cursor()
    checks: list[Check] = []

    def scalar(sql: str) -> int:
        cur.execute(sql)
        return int(cur.fetchone()[0])

    for table, frame in [("dbo.player_week", weeks), ("dbo.player_season", seasons), ("dbo.contract", contracts)]:
        n = scalar(f"SELECT COUNT(*) FROM {table}")
        checks.append(Check(f"{table} row count", n == len(frame), f"db {n} vs etl {len(frame)}"))

    n_players = scalar("SELECT COUNT(*) FROM dbo.player")
    checks.append(Check("dbo.player holds every loaded player", n_players >= len(players), f"db {n_players} vs etl {len(players)}"))

    orphans = scalar("SELECT COUNT(*) FROM dbo.player_week w WHERE NOT EXISTS (SELECT 1 FROM dbo.player p WHERE p.player_id = w.player_id)")
    checks.append(Check("no orphan player_week rows", orphans == 0, f"{orphans} orphans"))

    mismatch = scalar(
        """SELECT COUNT(*) FROM dbo.player_season s
           JOIN (SELECT player_id, season, COUNT(*) AS games, SUM(targets) AS targets, SUM(carries) AS carries,
                        SUM(attempts) AS attempts, SUM(CAST(offense_snaps AS INT)) AS offense_snaps,
                        SUM(receiving_epa) AS receiving_epa
                 FROM dbo.player_week GROUP BY player_id, season) w
             ON w.player_id = s.player_id AND w.season = s.season
           WHERE s.games <> w.games OR s.targets <> w.targets OR s.carries <> w.carries
              OR s.attempts <> w.attempts OR s.offense_snaps <> ISNULL(w.offense_snaps, 0)
              OR ABS(ISNULL(s.receiving_epa, 0) - ISNULL(w.receiving_epa, 0)) > 0.0001"""
    )
    checks.append(Check("player_season matches SUM(player_week) in SQL", mismatch == 0, f"{mismatch} mismatched rows"))

    for col in TOTAL_COLUMNS:
        db_total = scalar(f"SELECT ISNULL(SUM(CAST({col} AS BIGINT)), 0) FROM dbo.player_week")
        etl_total = int(weeks[col].sum())
        checks.append(Check(f"db total {col} == etl total", db_total == etl_total, f"{db_total} vs {etl_total}"))
    return checks


def report(checks: list[Check]) -> bool:
    for c in checks:
        print(f"[{'PASS' if c.passed else 'FAIL'}] {c.name}: {c.detail}")
    ok = all(c.passed for c in checks)
    print(f"{sum(c.passed for c in checks)}/{len(checks)} checks passed")
    return ok
