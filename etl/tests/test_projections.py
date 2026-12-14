import numpy as np
import pandas as pd
import pytest

from player_eval_etl import projections as pj


def synthetic(seed: int = 7, seasons=(2023, 2024, 2025)):
    """A fake league: 4 teams, 20 players each of QB/RB/WR/TE spread over teams, 10 weeks a season.
    Each player has a stable true target rate and EPA level plus noise, so last season predicts next."""
    rng = np.random.default_rng(seed)
    players, rows = [], []
    for i in range(80):
        pos = ["QB", "RB", "WR", "TE"][i % 4]
        pid = f"00-{i:07d}"
        players.append({"gsis_id": pid, "position_group": pos, "birth_date": f"{1995 + i % 8}-03-01",
                        "rookie_season": 2018 + i % 6})
        team = ["IND", "HOU", "JAX", "TEN"][i % 4]
        tgt_rate = {"QB": 0.1, "RB": 3, "WR": 6, "TE": 4}[pos] * rng.uniform(0.5, 1.5)
        car_rate = {"QB": 3, "RB": 14, "WR": 0.3, "TE": 0.1}[pos] * rng.uniform(0.5, 1.5)
        epa_level = rng.normal(0.05, 0.1)
        for season in seasons:
            for week in range(1, 11):
                attempts = int(rng.poisson(32)) if pos == "QB" else 0
                targets = int(rng.poisson(tgt_rate))
                carries = int(rng.poisson(car_rate))
                rows.append({
                    "player_id": pid, "season": season, "week": week, "team": team,
                    "targets": targets, "carries": carries, "attempts": attempts, "sacks_suffered": 2 if pos == "QB" else 0,
                    "passing_epa": (attempts + 2) * (epa_level + rng.normal(0, 0.15)) if pos == "QB" else None,
                    "rushing_epa": carries * (epa_level + rng.normal(0, 0.3)) if carries else None,
                    "receiving_epa": targets * (epa_level + rng.normal(0, 0.4)) if targets else None,
                    "offense_snaps": 50, "offense_pct": rng.uniform(0.4, 1.0),
                })
    return pd.DataFrame(rows), pd.DataFrame(players)


def test_player_seasons_compute_shares_from_team_weeks():
    weeks = pd.DataFrame({
        "player_id": ["a", "b", "a", "b"], "season": [2025] * 4, "week": [1, 1, 2, 2], "team": ["IND"] * 4,
        "targets": [6, 4, 3, 7], "carries": [0, 10, 0, 10], "attempts": [0] * 4, "sacks_suffered": [0] * 4,
        "passing_epa": [None] * 4, "rushing_epa": [None, 2.0, None, -1.0], "receiving_epa": [3.0, 1.0, 0.0, 0.5],
        "offense_snaps": [60, 40, 55, 45], "offense_pct": [0.9, 0.6, 0.8, 0.7],
    })
    players = pd.DataFrame({"gsis_id": ["a", "b"], "position_group": ["WR", "RB"],
                            "birth_date": ["2000-09-01", None], "rookie_season": [2022, 2023]})
    s = pj.player_seasons(weeks, players).set_index("player_id")
    assert s.loc["a", "target_share"] == pytest.approx(9 / 20)
    assert s.loc["b", "carry_share"] == pytest.approx(1.0)
    assert s.loc["a", "epa_per_play"] == pytest.approx(3.0 / 9)   # WR: receiving EPA per target
    assert s.loc["b", "epa_per_play"] == pytest.approx(1.0 / 20)  # RB: rushing EPA per carry
    assert s.loc["a", "age"] == pytest.approx(25.0, abs=0.01)
    assert s.loc["a", "experience"] == 3


def test_pairs_require_eligibility_in_both_seasons():
    weeks, players = synthetic()
    s = pj.player_seasons(weeks, players)
    p = pj.pairs(s, "carry_share", 2023)
    assert set(p["position_group"]) == {"RB"}
    assert p["player_id"].is_unique
    assert "actual" in p and p["actual"].notna().all()


def test_evaluate_reports_model_and_baseline_on_the_validation_pair():
    weeks, players = synthetic()
    s = pj.player_seasons(weeks, players)
    res, _ = pj.evaluate(s, "target_share", train_from=2023, validate_from=2024)
    valid = pj.pairs(s, "target_share", 2024)
    assert res.n_validation == len(valid)
    assert res.baseline_mae == pytest.approx(float(np.mean(np.abs(valid["actual"] - valid["target_share"]))))
    assert res.band_low <= 0 <= res.band_high
    assert 0.7 <= res.band_coverage <= 0.9


def test_projections_target_the_next_season_and_shares_stay_in_range():
    weeks, players = synthetic()
    results, proj, run = pj.run_projections(weeks, players, [2023, 2024, 2025])
    assert run["target_season"] == 2026
    assert run["validation_pair"] == "2024->2025"
    assert {r.metric for r in results} == set(pj.METRIC_POSITIONS)
    assert (proj["season"] == 2026).all()
    shares = proj[proj["metric"] != "epa_per_play"]
    assert shares["projected"].between(0, 1).all()
    assert shares["band_low"].between(0, 1).all() and shares["band_high"].between(0, 1).all()
    assert (proj["band_low"] <= proj["projected"]).all() and (proj["projected"] <= proj["band_high"]).all()
    assert not proj.duplicated(["player_id", "metric"]).any()


def test_held_out_coverage_is_not_true_by_construction():
    rng = np.random.default_rng(1)
    resid = rng.normal(size=400)
    cov = pj.held_out_coverage(resid)
    assert 0.7 <= cov <= 0.9
    assert cov == pj.held_out_coverage(resid)  # seeded, so the same data gives the same answer
    # With a few extreme points, held-out edges miss more of them than in-sample edges would.
    assert pj.held_out_coverage(np.r_[np.zeros(20), [-50.0, 50.0]]) < 1.0


def test_projections_need_three_seasons():
    weeks, players = synthetic(seasons=(2024, 2025))
    with pytest.raises(ValueError):
        pj.run_projections(weeks, players, [2024, 2025])


def test_fingerprint_is_stable_and_changes_with_the_data():
    from player_eval_etl.load_projections import fingerprint

    weeks, players = synthetic()
    results, proj, run = pj.run_projections(weeks, players, [2023, 2024, 2025])
    again = pj.run_projections(weeks, players, [2023, 2024, 2025])
    assert fingerprint(run, results, proj) == fingerprint(again[2], again[0], again[1])
    changed = proj.copy()
    changed.loc[0, "projected"] += 0.01
    assert fingerprint(run, results, proj) != fingerprint(run, results, changed)
