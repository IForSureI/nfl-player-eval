import os

import pandas as pd
import pytest

from player_eval_etl import migrate, reconcile, transform


def players_frame():
    return pd.DataFrame(
        {
            "gsis_id": ["00-1", "00-2", "00-3"],
            "pfr_id": ["AaaA00", "BbbB00", None],
            "display_name": ["Alpha Receiver", "Bravo Back", "Charlie Bench"],
            "first_name": ["Alpha", "Bravo", "Charlie"],
            "last_name": ["Receiver", "Back", "Bench"],
            "position": ["WR", "RB", "QB"],
            "position_group": ["WR", "RB", "QB"],
            "latest_team": ["IND", "IND", "NE"],
            "status": ["ACT", "ACT", "ACT"],
            "birth_date": ["2000-01-02", "bad-date", None],
            "height": [72, 70, 75],
            "weight": [200, 215, 220],
            "college_name": ["Purdue", "Ohio State", "UMass"],
            "rookie_season": [2022, 2023, 2024],
            "years_of_experience": [3, 2, 1],
            "draft_year": [2022, 2023, None],
            "draft_round": [2, 4, None],
            "draft_pick": [40, 120, None],
            "draft_team": ["IND", "IND", None],
            "otc_id": [1, 2, 3],
            "headshot": [None, None, None],
        }
    )


def stats_frame():
    base = {c: 0 for c in transform.STAT_COLUMNS}
    rows = []
    for pid, week, targets, carries, epa, season_type in [
        ("00-1", 1, 8, 0, 2.5, "REG"),
        ("00-1", 2, 6, 1, -0.5, "REG"),
        ("00-2", 1, 2, 18, 0.75, "REG"),
        ("00-1", 19, 9, 0, 1.0, "POST"),  # playoffs are excluded
        ("00-9", 1, 5, 0, 0.1, "REG"),  # unknown gsis_id is rejected
    ]:
        r = dict(base)
        r.update(
            player_id=pid, season=2025, week=week, season_type=season_type, team="IND",
            opponent_team="HOU", targets=targets, carries=carries, receiving_epa=epa,
            receiving_yards=targets * 10, rushing_yards=carries * 4, passing_epa=None,
            rushing_epa=None, target_share=0.2, def_tackles_solo=0, def_tackle_assists=0,
        )
        rows.append(r)
    return pd.DataFrame(rows)


def snaps_frame():
    return pd.DataFrame(
        {
            "pfr_player_id": ["AaaA00", "AaaA00", "BbbB00", "BbbB00", "ZzzZ99"],
            "season": [2025] * 5,
            "week": [1, 2, 1, 3, 1],
            "game_type": ["REG"] * 5,
            "team": ["IND"] * 5,
            "opponent": ["HOU"] * 5,
            "offense_snaps": [60, 55, 40, 30, 10],
            "offense_pct": [0.9, 0.85, 0.6, 0.5, 0.1],
            "defense_snaps": [0] * 5,
            "defense_pct": [0.0] * 5,
            "st_snaps": [2, 3, 5, 6, 1],
        }
    )


@pytest.fixture
def built():
    rej = transform.Rejections()
    weeks = transform.build_weeks(stats_frame(), snaps_frame(), players_frame(), rej)
    seasons = transform.build_seasons(weeks)
    return weeks, seasons, rej


def test_weeks_join_stats_and_snaps_on_player_season_week(built):
    weeks, _, _ = built
    assert len(weeks) == 4  # 00-1 wk1, wk2; 00-2 wk1 (stats+snaps), wk3 (snaps only)
    row = weeks[(weeks.player_id == "00-1") & (weeks.week == 1)].iloc[0]
    assert row.targets == 8 and row.offense_snaps == 60
    snaps_only = weeks[(weeks.player_id == "00-2") & (weeks.week == 3)].iloc[0]
    assert snaps_only.targets == 0 and snaps_only.offense_snaps == 30 and snaps_only.team == "IND"


def test_weeks_exclude_playoffs_and_count_rejections(built):
    weeks, _, rej = built
    assert 19 not in set(weeks.week)
    assert rej.counts == {"stats_player_week:unknown_gsis_id": 1, "snap_counts:unmapped_pfr_id": 1}


def test_season_totals_equal_weekly_sums(built):
    weeks, seasons, _ = built
    s = seasons.set_index("player_id")
    assert s.loc["00-1", "targets"] == 14
    assert s.loc["00-1", "games"] == 2
    assert s.loc["00-1", "receiving_epa"] == pytest.approx(2.0)
    assert s.loc["00-1", "offense_pct_avg"] == pytest.approx(0.875)
    assert pd.isna(s.loc["00-2", "passing_epa"])  # all-null EPA stays NULL, not 0


def test_players_limited_to_loaded_weeks_and_bad_dates_become_null(built):
    weeks, _, _ = built
    p = transform.build_players(players_frame(), weeks)
    assert list(p.player_id) == ["00-1", "00-2"]
    assert p.loc[p.player_id == "00-2", "birth_date"].isna().all()
    assert list(p.columns) == transform.PLAYER_COLUMNS


def test_contracts_keep_only_loaded_players():
    rej = transform.Rejections()
    c = pd.DataFrame(
        {"gsis_id": ["00-1", None, "00-7"], "team": ["Colts"] * 3, "year_signed": [2024] * 3,
         "years": [4, 1, 2], "value": [10.0, 1.0, 2.0], "apy": [2.5, 1.0, 1.0],
         "guaranteed": [5.0, 0.0, 0.0], "apy_cap_pct": [0.01, 0.0, 0.0], "is_active": [True, False, True]}
    )
    out = transform.build_contracts(c, {"00-1"}, rej)
    assert list(out.player_id) == ["00-1"] and out.iloc[0].value_musd == 10.0
    assert rej.counts["contracts:missing_gsis_id"] == 1


def test_frame_reconciliation_passes_on_clean_transform(built):
    weeks, seasons, _ = built
    checks = reconcile.frame_checks(stats_frame(), snaps_frame(), players_frame(), weeks, seasons)
    assert all(c.passed for c in checks), [c for c in checks if not c.passed]


def test_frame_reconciliation_catches_a_dropped_row(built):
    weeks, seasons, _ = built
    checks = reconcile.frame_checks(stats_frame(), snaps_frame(), players_frame(), weeks.iloc[1:], seasons)
    assert not all(c.passed for c in checks)


def test_migrations_are_ordered_and_split_on_go():
    files = migrate.migration_files()
    assert [f.name[:4] for f in files] == sorted(f.name[:4] for f in files)
    assert len(files) >= 2
    batches = migrate.split_batches("SELECT 1;\nGO\nSELECT 2;\n  go  \n")
    assert batches == ["SELECT 1;", "SELECT 2;"]


@pytest.mark.skipif(not os.environ.get("MSSQL_SA_PASSWORD"), reason="needs a loaded SQL Server")
def test_database_reconciles_with_source_files():
    """Integration: re-run the full reconciliation against the loaded SQL Server database."""
    from player_eval_etl.__main__ import build, read_sources
    from player_eval_etl.config import Settings
    from player_eval_etl.db import connect
    from player_eval_etl.extract import load_manifest

    settings = Settings()
    if not (settings.data_dir / "players.csv").exists():
        pytest.skip("raw files not downloaded")
    src = read_sources(settings, load_manifest(settings.data_dir))
    players, weeks, seasons, contracts, _ = build(settings, src)
    with connect(settings) as conn:
        checks = reconcile.db_checks(conn, players, weeks, seasons, contracts)
    assert all(c.passed for c in checks), [c for c in checks if not c.passed]


def test_default_seasons_load_2026_but_project_from_complete_seasons(monkeypatch):
    from player_eval_etl.config import Settings
    monkeypatch.delenv("NFL_SEASONS", raising=False)
    monkeypatch.delenv("PROJECTION_SEASONS", raising=False)
    s = Settings()
    assert s.seasons == [2023, 2024, 2025, 2026]
    assert s.projection_seasons == [2023, 2024, 2025]
    monkeypatch.setenv("PROJECTION_SEASONS", "2025, 2023,2024")
    assert Settings().projection_seasons == [2023, 2024, 2025]
