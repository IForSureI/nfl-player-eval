"""Next-season projections for usage share and EPA efficiency.

One ridge regression per metric, pooled across positions with position indicators.
Protocol:
  * fit on season pairs 2023 -> 2024
  * validate on 2024 -> 2025 and compare with the naive baseline "same as last season"
  * the 80% error band comes from the validation residuals (10th and 90th percentiles)
  * refit on both pairs and project the season after the last loaded season

The model choice (ridge, these features, these volume floors) was fixed before looking at
validation results. Validation numbers are reported as they come out, better or worse than
the baseline.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.linear_model import RidgeCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

MODEL_NAME = "ridge-v1"
POSITIONS = ["QB", "RB", "WR", "TE"]
MIN_GAMES = 6

# metric -> positions it applies to
METRIC_POSITIONS = {
    "target_share": ["RB", "WR", "TE"],
    "carry_share": ["RB"],
    "epa_per_play": ["QB", "RB", "WR", "TE"],
}
# Volume floor for EPA per play, in the position's own play unit.
EPA_MIN_VOLUME = {"QB": 150, "RB": 75, "WR": 40, "TE": 30}

FEATURES = [
    "value", "log_volume", "games", "snap_share", "age", "experience",
    "target_share", "carry_share", "pos_QB", "pos_RB", "pos_WR", "pos_TE",
]


@dataclass
class MetricResult:
    metric: str
    n_train: int
    n_validation: int
    model_mae: float
    baseline_mae: float
    band_low: float
    band_high: float
    band_coverage: float


def player_seasons(weeks: pd.DataFrame, players: pd.DataFrame) -> pd.DataFrame:
    """Season rows with usage shares, EPA per play and context features for QB, RB, WR and TE."""
    w = weeks.copy()
    team_week = w.groupby(["team", "season", "week"])[["targets", "carries"]].sum()
    team_week.columns = ["team_targets", "team_carries"]
    w = w.join(team_week, on=["team", "season", "week"])
    w["dropbacks"] = w["attempts"] + w["sacks_suffered"]

    g = w.groupby(["player_id", "season"])
    s = g[["targets", "carries", "dropbacks", "team_targets", "team_carries"]].sum()
    s[["passing_epa", "rushing_epa", "receiving_epa"]] = g[["passing_epa", "rushing_epa", "receiving_epa"]].sum(min_count=1)
    s["games"] = g.size()
    s["snap_share"] = w[w["offense_snaps"].fillna(0) > 0].groupby(["player_id", "season"])["offense_pct"].mean()
    s = s.reset_index()

    meta = players.rename(columns={"gsis_id": "player_id"})[["player_id", "position_group", "birth_date", "rookie_season"]]
    s = s.merge(meta, on="player_id", how="left")
    s = s[s["position_group"].isin(POSITIONS)].copy()

    s["target_share"] = np.where(s["team_targets"] > 0, s["targets"] / s["team_targets"], np.nan)
    s["carry_share"] = np.where(s["team_carries"] > 0, s["carries"] / s["team_carries"], np.nan)
    volume = np.select(
        [s["position_group"] == "QB", s["position_group"] == "RB"],
        [s["dropbacks"], s["carries"]],
        default=s["targets"],
    )
    epa = np.select(
        [s["position_group"] == "QB", s["position_group"] == "RB"],
        [s["passing_epa"], s["rushing_epa"]],
        default=s["receiving_epa"],
    )
    s["epa_volume"] = volume
    s["epa_per_play"] = np.where(volume > 0, epa / np.where(volume > 0, volume, 1), np.nan)

    birth = pd.to_datetime(s["birth_date"], errors="coerce")
    season_start = pd.to_datetime(s["season"].astype(str) + "-09-01")
    s["age"] = (season_start - birth).dt.days / 365.25
    s["experience"] = s["season"] - s["rookie_season"]
    s["snap_share"] = s["snap_share"].astype(float)
    return s


def _eligible(s: pd.DataFrame, metric: str) -> pd.Series:
    ok = s["position_group"].isin(METRIC_POSITIONS[metric]) & (s["games"] >= MIN_GAMES)
    if metric == "epa_per_play":
        floor = s["position_group"].map(EPA_MIN_VOLUME)
        ok &= s["epa_volume"] >= floor
    return ok & s[metric].notna()


def feature_frame(prior: pd.DataFrame, metric: str) -> pd.DataFrame:
    f = pd.DataFrame(index=prior.index)
    f["value"] = prior[metric]
    vol = prior["epa_volume"] if metric == "epa_per_play" else prior["targets" if metric == "target_share" else "carries"]
    f["log_volume"] = np.log1p(vol)
    f["games"] = prior["games"]
    f["snap_share"] = prior["snap_share"]
    f["age"] = prior["age"]
    f["experience"] = prior["experience"]
    f["target_share"] = prior["target_share"]
    f["carry_share"] = prior["carry_share"]
    for p in POSITIONS:
        f[f"pos_{p}"] = (prior["position_group"] == p).astype(float)
    # Fill gaps with medians from this frame. Only age and snap share are ever missing, and rarely.
    return f[FEATURES].fillna(f[FEATURES].median(numeric_only=True)).fillna(0.0)


def pairs(s: pd.DataFrame, metric: str, from_season: int) -> pd.DataFrame:
    """Rows where the player is eligible in from_season and in the next season."""
    prior = s[(s["season"] == from_season) & _eligible(s, metric)]
    nxt = s[(s["season"] == from_season + 1) & _eligible(s, metric)][["player_id", metric]]
    return prior.merge(nxt.rename(columns={metric: "actual"}), on="player_id", how="inner").reset_index(drop=True)


def _model():
    return make_pipeline(StandardScaler(), RidgeCV(alphas=np.logspace(-2, 3, 30)))


def held_out_coverage(resid: np.ndarray, folds: int = 5, seed: int = 7) -> float:
    """How often the 80% band holds for players it was not built from.

    The band's edges are the 10th and 90th percentiles of the validation residuals, so measuring
    it on those same residuals gives 80% by construction. Instead, split the residuals into folds,
    set the edges from the other folds, and count how many players in the held-out fold land inside.
    """
    idx = np.random.default_rng(seed).permutation(len(resid))
    inside = 0
    for part in np.array_split(idx, folds):
        rest = np.setdiff1d(idx, part)
        lo, hi = np.percentile(resid[rest], [10, 90])
        inside += int(np.sum((resid[part] >= lo) & (resid[part] <= hi)))
    return inside / len(resid)


def evaluate(s: pd.DataFrame, metric: str, train_from: int, validate_from: int) -> tuple[MetricResult, object]:
    train = pairs(s, metric, train_from)
    valid = pairs(s, metric, validate_from)
    model = _model().fit(feature_frame(train, metric), train["actual"])
    pred = model.predict(feature_frame(valid, metric))
    resid = valid["actual"].to_numpy() - pred
    low, high = np.percentile(resid, [10, 90])
    coverage = held_out_coverage(resid)
    return MetricResult(
        metric=metric,
        n_train=len(train),
        n_validation=len(valid),
        model_mae=float(np.mean(np.abs(resid))),
        baseline_mae=float(np.mean(np.abs(valid["actual"] - valid[metric]))),
        band_low=float(low),
        band_high=float(high),
        band_coverage=coverage,
    ), model


def _bounded(metric: str, values: np.ndarray) -> np.ndarray:
    """A share, its band included, cannot leave [0, 1]. EPA per play has no bound."""
    return values if metric == "epa_per_play" else np.clip(values, 0.0, 1.0)


def project(s: pd.DataFrame, metric: str, fit_from: list[int], project_from: int, band: MetricResult) -> pd.DataFrame:
    """Refit on all available pairs and project project_from + 1 for players eligible in project_from."""
    train = pd.concat([pairs(s, metric, y) for y in fit_from], ignore_index=True)
    model = _model().fit(feature_frame(train, metric), train["actual"])
    prior = s[(s["season"] == project_from) & _eligible(s, metric)].reset_index(drop=True)
    pred = model.predict(feature_frame(prior, metric))
    pred = _bounded(metric, pred)
    return pd.DataFrame({
        "player_id": prior["player_id"],
        "metric": metric,
        "season": project_from + 1,
        "position_group": prior["position_group"],
        "projected": pred,
        "band_low": _bounded(metric, pred + band.band_low),
        "band_high": _bounded(metric, pred + band.band_high),
        "last_season_value": prior[metric],
        "last_season_volume": (prior["epa_volume"] if metric == "epa_per_play"
                               else prior["targets" if metric == "target_share" else "carries"]).astype(int),
    })


def run_projections(weeks: pd.DataFrame, players: pd.DataFrame, seasons: list[int]):
    """Returns (metric results, projections frame, run description). Needs at least three seasons."""
    if len(seasons) < 3:
        raise ValueError("projections need three consecutive seasons: train, validate, project")
    first, mid, last = seasons[-3], seasons[-2], seasons[-1]
    s = player_seasons(weeks, players)
    results, frames = [], []
    for metric in METRIC_POSITIONS:
        res, _ = evaluate(s, metric, train_from=first, validate_from=mid)
        results.append(res)
        frames.append(project(s, metric, fit_from=[first, mid], project_from=last, band=res))
    run = {
        "model_name": MODEL_NAME,
        "target_season": last + 1,
        "train_pairs": f"{first}->{mid}",
        "validation_pair": f"{mid}->{last}",
        "notes": f"Final model refit on {first}->{mid} and {mid}->{last}. Band = 10th to 90th percentile of {mid}->{last} validation errors.",
    }
    return results, pd.concat(frames, ignore_index=True), run
