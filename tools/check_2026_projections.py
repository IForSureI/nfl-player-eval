"""Grade the 2026 projections against the 2026 regular season played so far.

The projections were fit on 2023-2025 and written before any 2026 game counted. This script
pulls the 2026 nflverse weekly stats and snap counts, builds 2026 season-to-date rows with the
same code the model uses (projections.player_seasons and the same eligibility rules), and
compares each projection, and the same-as-last-season baseline, with what has happened so far.

Usage:
    python tools/check_2026_projections.py --snapshot web/demo/demo-data --out docs/projection-check-2026.json

It reads the projections from the demo snapshot (one file per player), so it needs no database.
A season in progress is a partial test: shares and EPA per play move as weeks are added.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "etl"))

from player_eval_etl import extract, projections, transform  # noqa: E402
from player_eval_etl.config import source_urls  # noqa: E402

SEASON = 2026


def load_projections(snapshot: Path) -> pd.DataFrame:
    rows = []
    for f in (snapshot / "players").glob("*.json"):
        p = json.loads(f.read_text(encoding="utf-8")).get("projections")
        if not p or not p.get("run"):
            continue
        for m in p["projections"]:
            rows.append({
                "player_id": p["playerId"], "metric": m["metric"], "projected": m["projected"],
                "baseline": m["lastSeasonValue"], "band_low": m["bandLow"], "band_high": m["bandHigh"],
                "target_season": p["run"]["targetSeason"],
            })
    return pd.DataFrame(rows)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--snapshot", default=str(ROOT / "web/demo/demo-data"))
    ap.add_argument("--data-dir", default=str(ROOT / "data/check-2026"))
    ap.add_argument("--players-csv", default=str(ROOT / "data/raw/players.csv"))
    ap.add_argument("--out", default=str(ROOT / "docs/projection-check-2026.json"))
    args = ap.parse_args()

    data_dir = Path(args.data_dir)
    urls = {k: v for k, v in source_urls([SEASON]).items() if str(SEASON) in k}
    manifest = extract.download_all(urls, data_dir, refresh=True)

    players = pd.read_csv(args.players_csv, low_memory=False)
    stats = pd.read_csv(data_dir / f"stats_player_week_{SEASON}.csv", low_memory=False)
    snaps = pd.read_csv(data_dir / f"snap_counts_{SEASON}.csv")
    weeks = transform.build_weeks(stats, snaps, players, transform.Rejections())
    through_week = int(weeks["week"].max())
    s = projections.player_seasons(weeks, players)

    proj = load_projections(Path(args.snapshot))
    assert (proj["target_season"] == SEASON).all(), "snapshot projections are not for 2026"

    out = {"season": SEASON, "through_week": through_week,
           "pulled_at_utc": max(m["pulled_at_utc"] for m in manifest.values()), "metrics": []}
    for metric in projections.METRIC_POSITIONS:
        actual = s[projections._eligible(s, metric)][["player_id", metric]].rename(columns={metric: "actual"})
        m = proj[proj["metric"] == metric].merge(actual, on="player_id", how="inner")
        model_err = (m["projected"] - m["actual"]).abs()
        base_err = (m["baseline"] - m["actual"]).abs()
        inside = ((m["actual"] >= m["band_low"]) & (m["actual"] <= m["band_high"])).mean()
        out["metrics"].append({
            "metric": metric,
            "n": int(len(m)),
            "model_mae": float(model_err.mean()),
            "baseline_mae": float(base_err.mean()),
            "model_better_share": float((model_err < base_err).mean()),
            "band_coverage": float(inside),
        })

    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    for r in out["metrics"]:
        scale = 1 if r["metric"] == "epa_per_play" else 100
        print(f"{r['metric']:14s} n={r['n']:4d}  model {r['model_mae'] * scale:.3f}  baseline {r['baseline_mae'] * scale:.3f}"
              f"  model closer {r['model_better_share']:.0%}  inside 80% band {r['band_coverage']:.0%}")
    print(f"2026 regular season through week {through_week}")


if __name__ == "__main__":
    main()
