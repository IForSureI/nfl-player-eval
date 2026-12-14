"""Pure pandas transforms from nflverse files to the shapes of the SQL Server tables.

Every function takes DataFrames and returns DataFrames, so the logic is unit-tested
without a database or network.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import pandas as pd

# nflverse player_stats column -> dbo.player_week column
STAT_COLUMNS = {
    "attempts": "attempts",
    "completions": "completions",
    "passing_yards": "passing_yards",
    "passing_tds": "passing_tds",
    "passing_interceptions": "interceptions",
    "sacks_suffered": "sacks_suffered",
    "passing_epa": "passing_epa",
    "carries": "carries",
    "rushing_yards": "rushing_yards",
    "rushing_tds": "rushing_tds",
    "rushing_epa": "rushing_epa",
    "targets": "targets",
    "receptions": "receptions",
    "receiving_yards": "receiving_yards",
    "receiving_tds": "receiving_tds",
    "receiving_air_yards": "receiving_air_yards",
    "receiving_epa": "receiving_epa",
    "target_share": "target_share",
    "def_sacks": "sacks",
    "def_qb_hits": "qb_hits",
    "def_interceptions": "def_interceptions",
    "def_pass_defended": "passes_defended",
}

SNAP_COLUMNS = ["offense_snaps", "offense_pct", "defense_snaps", "defense_pct", "st_snaps"]

# Counting columns: missing means zero. EPA and shares stay NULL when missing.
COUNT_COLUMNS = [
    "attempts", "completions", "passing_yards", "passing_tds", "interceptions", "sacks_suffered",
    "carries", "rushing_yards", "rushing_tds", "targets", "receptions", "receiving_yards",
    "receiving_tds", "receiving_air_yards", "tackles", "sacks", "qb_hits", "def_interceptions",
    "passes_defended",
]
NULLABLE_SUM_COLUMNS = ["passing_epa", "rushing_epa", "receiving_epa"]

WEEK_COLUMNS = (
    ["player_id", "season", "week", "team", "opponent"]
    + SNAP_COLUMNS
    + [
        "attempts", "completions", "passing_yards", "passing_tds", "interceptions", "sacks_suffered",
        "passing_epa", "carries", "rushing_yards", "rushing_tds", "rushing_epa", "targets",
        "receptions", "receiving_yards", "receiving_tds", "receiving_air_yards", "receiving_epa",
        "target_share", "tackles", "sacks", "qb_hits", "def_interceptions", "passes_defended",
    ]
)

PLAYER_COLUMNS = [
    "player_id", "display_name", "first_name", "last_name", "position", "position_group",
    "latest_team", "status", "birth_date", "height_in", "weight_lb", "college", "rookie_season",
    "years_of_experience", "draft_year", "draft_round", "draft_pick", "draft_team", "pfr_id",
    "otc_id", "headshot_url",
]

CONTRACT_COLUMNS = [
    "player_id", "team", "year_signed", "years", "value_musd", "apy_musd", "guaranteed_musd",
    "apy_cap_pct", "is_active",
]


@dataclass
class Rejections:
    """Rows dropped by the transform, with the reason. Written to dbo.data_load.notes."""

    counts: dict[str, int] = field(default_factory=dict)

    def add(self, source: str, n: int) -> None:
        self.counts[source] = self.counts.get(source, 0) + int(n)


def build_weeks(
    stats: pd.DataFrame, snaps: pd.DataFrame, players: pd.DataFrame, rejections: Rejections
) -> pd.DataFrame:
    """Join weekly stats and snap counts into one row per player, season and week (regular season)."""
    known_ids = set(players["gsis_id"])

    s = stats[stats["season_type"] == "REG"].copy()
    orphan_stats = ~s["player_id"].isin(known_ids)
    rejections.add("stats_player_week:unknown_gsis_id", orphan_stats.sum())
    s = s[~orphan_stats]
    s["tackles"] = s["def_tackles_solo"].fillna(0) + s["def_tackle_assists"].fillna(0)
    s = s.rename(columns=STAT_COLUMNS | {"opponent_team": "opponent"})
    s = s[["player_id", "season", "week", "team", "opponent", *STAT_COLUMNS.values(), "tackles"]]

    pfr_to_gsis = players.dropna(subset=["pfr_id"]).set_index("pfr_id")["gsis_id"]
    n = snaps[snaps["game_type"] == "REG"].copy()
    n["player_id"] = n["pfr_player_id"].map(pfr_to_gsis)
    rejections.add("snap_counts:unmapped_pfr_id", n["player_id"].isna().sum())
    n = n.dropna(subset=["player_id"])
    n = n[["player_id", "season", "week", "team", "opponent", *SNAP_COLUMNS]]

    weeks = s.merge(n, on=["player_id", "season", "week"], how="outer", suffixes=("", "_snap"))
    weeks["team"] = weeks["team"].fillna(weeks["team_snap"])
    weeks["opponent"] = weeks["opponent"].fillna(weeks["opponent_snap"])
    weeks[COUNT_COLUMNS] = weeks[COUNT_COLUMNS].fillna(0)

    weeks = weeks[WEEK_COLUMNS].sort_values(["player_id", "season", "week"]).reset_index(drop=True)
    for col in ["season", "week"]:
        weeks[col] = weeks[col].astype(int)
    if weeks.duplicated(["player_id", "season", "week"]).any():
        raise ValueError("player_week key is not unique after join")
    return weeks


def build_seasons(weeks: pd.DataFrame) -> pd.DataFrame:
    """Aggregate weekly rows into regular-season totals. Sums reconcile exactly with build_weeks."""
    g = weeks.sort_values("week").groupby(["player_id", "season"], sort=True)
    out = g[COUNT_COLUMNS].sum()
    out[NULLABLE_SUM_COLUMNS] = g[NULLABLE_SUM_COLUMNS].sum(min_count=1)
    out["offense_snaps"] = g["offense_snaps"].sum()
    out["defense_snaps"] = g["defense_snaps"].sum()
    out["st_snaps"] = g["st_snaps"].sum()
    out["games"] = g.size()
    out["team"] = g["team"].last()
    on_field = weeks[weeks["offense_snaps"].fillna(0) > 0]
    out["offense_pct_avg"] = on_field.groupby(["player_id", "season"])["offense_pct"].mean()
    out["target_share_avg"] = weeks.groupby(["player_id", "season"])["target_share"].mean()
    return out.reset_index()


def build_players(players: pd.DataFrame, weeks: pd.DataFrame) -> pd.DataFrame:
    """Players who appear in at least one loaded week."""
    p = players[players["gsis_id"].isin(set(weeks["player_id"]))].copy()
    p = p.rename(
        columns={
            "gsis_id": "player_id",
            "height": "height_in",
            "weight": "weight_lb",
            "college_name": "college",
            "headshot": "headshot_url",
        }
    )
    p["birth_date"] = pd.to_datetime(p["birth_date"], errors="coerce").dt.date
    p = p[PLAYER_COLUMNS].sort_values("player_id").reset_index(drop=True)
    return p


def build_contracts(contracts: pd.DataFrame, player_ids: set[str], rejections: Rejections) -> pd.DataFrame:
    """Contracts for loaded players. Rows without a gsis_id cannot be linked and are counted."""
    c = contracts.copy()
    rejections.add("contracts:missing_gsis_id", c["gsis_id"].isna().sum())
    c = c[c["gsis_id"].isin(player_ids)]
    c = c.rename(
        columns={
            "gsis_id": "player_id",
            "value": "value_musd",
            "apy": "apy_musd",
            "guaranteed": "guaranteed_musd",
        }
    )
    c = c[CONTRACT_COLUMNS].sort_values(["player_id", "year_signed"]).reset_index(drop=True)
    c["is_active"] = c["is_active"].astype(bool)
    return c
