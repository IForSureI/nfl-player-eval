"""Load transformed frames into SQL Server inside one transaction.

Players are upserted (MERGE) so scout reports, which reference players, are never orphaned.
Weekly, season and contract rows are fully replaced on each run.
"""

from __future__ import annotations

from datetime import datetime

import pandas as pd

from .db import insert_rows, rows_of
from .transform import CONTRACT_COLUMNS, PLAYER_COLUMNS, WEEK_COLUMNS

SEASON_COLUMNS = [
    "player_id", "season", "team", "games", "offense_snaps", "offense_pct_avg", "defense_snaps",
    "st_snaps", "attempts", "completions", "passing_yards", "passing_tds", "interceptions",
    "sacks_suffered", "passing_epa", "carries", "rushing_yards", "rushing_tds", "rushing_epa",
    "targets", "receptions", "receiving_yards", "receiving_tds", "receiving_air_yards",
    "receiving_epa", "target_share_avg", "tackles", "sacks", "qb_hits", "def_interceptions",
    "passes_defended",
]


def _merge_players(cur, players: pd.DataFrame) -> None:
    cur.execute("SELECT TOP 0 * INTO #player_stage FROM dbo.player")
    insert_rows(cur, "#player_stage", PLAYER_COLUMNS, rows_of(players))
    updates = ", ".join(f"t.[{c}] = s.[{c}]" for c in PLAYER_COLUMNS if c != "player_id")
    cols = ", ".join(f"[{c}]" for c in PLAYER_COLUMNS)
    src_cols = ", ".join(f"s.[{c}]" for c in PLAYER_COLUMNS)
    cur.execute(
        f"""MERGE dbo.player AS t
            USING #player_stage AS s ON t.player_id = s.player_id
            WHEN MATCHED THEN UPDATE SET {updates}
            WHEN NOT MATCHED BY TARGET THEN INSERT ({cols}) VALUES ({src_cols});"""
    )
    cur.execute("DROP TABLE #player_stage")


def load_all(
    conn,
    players: pd.DataFrame,
    weeks: pd.DataFrame,
    seasons: pd.DataFrame,
    contracts: pd.DataFrame,
    load_log: list[dict],
) -> None:
    cur = conn.cursor()
    try:
        cur.execute("DELETE FROM dbo.contract")
        cur.execute("DELETE FROM dbo.player_season")
        cur.execute("DELETE FROM dbo.player_week")
        _merge_players(cur, players)
        insert_rows(cur, "dbo.player_week", WEEK_COLUMNS, rows_of(weeks))
        insert_rows(cur, "dbo.player_season", SEASON_COLUMNS, rows_of(seasons[SEASON_COLUMNS]))
        insert_rows(cur, "dbo.contract", CONTRACT_COLUMNS, rows_of(contracts))
        insert_rows(
            cur,
            "dbo.data_load",
            ["source_name", "source_url", "pulled_at_utc", "rows_read", "rows_loaded", "rows_rejected", "notes"],
            [
                (
                    e["source_name"],
                    e["source_url"],
                    datetime.strptime(e["pulled_at_utc"], "%Y-%m-%dT%H:%M:%SZ"),  # naive, stored as UTC
                    e["rows_read"],
                    e["rows_loaded"],
                    e["rows_rejected"],
                    e.get("notes"),
                )
                for e in load_log
            ],
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
