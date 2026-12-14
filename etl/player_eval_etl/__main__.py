"""CLI: python -m player_eval_etl [run|migrate|reconcile] [--refresh]

run        download (cached), migrate, transform, load, project, reconcile
migrate    apply schema migrations and create the API login only
project    fit and write a new projection run only (data must already be loaded)
reconcile  re-run reconciliation against the database without loading
"""

from __future__ import annotations

import argparse
import sys

import pandas as pd

from . import extract, load, load_projections, migrate, projections, reconcile, transform
from .config import Settings, source_urls
from .db import connect


def read_sources(settings: Settings, manifest: dict) -> dict[str, pd.DataFrame]:
    d = settings.data_dir
    players = pd.read_csv(d / "players.csv", low_memory=False)
    stats = pd.concat(
        [pd.read_csv(d / f"stats_player_week_{s}.csv", low_memory=False) for s in settings.seasons],
        ignore_index=True,
    )
    snaps = pd.concat([pd.read_csv(d / f"snap_counts_{s}.csv") for s in settings.seasons], ignore_index=True)
    contracts = pd.read_parquet(
        d / "historical_contracts.parquet",
        columns=["gsis_id", "team", "year_signed", "years", "value", "apy", "guaranteed", "apy_cap_pct", "is_active"],
    )
    return {"players": players, "stats": stats, "snaps": snaps, "contracts": contracts}


def build(settings: Settings, src: dict[str, pd.DataFrame]):
    rej = transform.Rejections()
    weeks = transform.build_weeks(src["stats"], src["snaps"], src["players"], rej)
    seasons = transform.build_seasons(weeks)
    players = transform.build_players(src["players"], weeks)
    contracts = transform.build_contracts(src["contracts"], set(players["player_id"]), rej)
    return players, weeks, seasons, contracts, rej


def load_log_entries(settings, manifest, src, players, weeks, contracts, rej) -> list[dict]:
    def entry(name, file, read, loaded, rejected, notes=None):
        m = manifest[file]
        return {"source_name": name, "source_url": m["url"], "pulled_at_utc": m["pulled_at_utc"],
                "rows_read": int(read), "rows_loaded": int(loaded), "rows_rejected": int(rejected), "notes": notes}

    out = [entry("players", "players.csv", len(src["players"]), len(players), 0,
                 "loaded players who appear in a loaded regular-season week")]
    known = set(src["players"]["gsis_id"])
    pfr_known = set(src["players"]["pfr_id"].dropna())
    for s in settings.seasons:
        st = src["stats"][(src["stats"]["season"] == s) & (src["stats"]["season_type"] == "REG")]
        sn = src["snaps"][(src["snaps"]["season"] == s) & (src["snaps"]["game_type"] == "REG")]
        st_bad = int((~st["player_id"].isin(known)).sum())
        sn_bad = int((~sn["pfr_player_id"].isin(pfr_known)).sum())
        st_all = int((src["stats"]["season"] == s).sum())
        sn_all = int((src["snaps"]["season"] == s).sum())
        out.append(entry(f"stats_player_week_{s}", f"stats_player_week_{s}.csv", st_all, len(st) - st_bad, st_bad,
                         "REG rows kept, playoffs excluded; rejected = gsis_id not in players"))
        out.append(entry(f"snap_counts_{s}", f"snap_counts_{s}.csv", sn_all, len(sn) - sn_bad, sn_bad,
                         "REG rows kept, playoffs excluded; rejected = pfr_id not in players"))
    out.append(entry("contracts", "historical_contracts.parquet", len(src["contracts"]), len(contracts),
                     rej.counts.get("contracts:missing_gsis_id", 0),
                     "rejected = no gsis_id; the rest are players outside the loaded seasons"))
    notes = "; ".join(f"{k}={v}" for k, v in rej.counts.items())
    out.append({"source_name": "player_week (joined)",
                "source_url": "derived: stats_player_week REG + snap_counts REG",
                "pulled_at_utc": manifest["players.csv"]["pulled_at_utc"],
                "rows_read": len(weeks), "rows_loaded": len(weeks),
                "rows_rejected": rej.counts.get("stats_player_week:unknown_gsis_id", 0)
                + rej.counts.get("snap_counts:unmapped_pfr_id", 0),
                "notes": notes})
    return out


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="player_eval_etl")
    parser.add_argument("command", choices=["run", "migrate", "project", "reconcile"], nargs="?", default="run")
    parser.add_argument("--refresh", action="store_true", help="re-download files even if cached")
    args = parser.parse_args(argv)
    settings = Settings()

    if args.command in ("run", "migrate"):
        migrate.apply_migrations(settings)
        migrate.ensure_app_login(settings)
        if args.command == "migrate":
            return 0

    manifest = extract.download_all(source_urls(settings.seasons), settings.data_dir, refresh=args.refresh)
    src = read_sources(settings, manifest)
    players, weeks, seasons, contracts, rej = build(settings, src)
    print(f"transformed: {len(players)} players, {len(weeks)} player-weeks, {len(seasons)} player-seasons, "
          f"{len(contracts)} contracts; rejected {rej.counts}")

    with connect(settings) as conn:
        if args.command == "run":
            entries = load_log_entries(settings, manifest, src, players, weeks, contracts, rej)
            load.load_all(conn, players, weeks, seasons, contracts, entries)
            print("load committed")
        checks = []
        if args.command in ("run", "project"):
            missing = sorted(set(settings.projection_seasons) - set(settings.seasons))
            if missing:
                raise SystemExit(f"PROJECTION_SEASONS {missing} are not in NFL_SEASONS {settings.seasons}")
            results, proj, run = projections.run_projections(weeks, src["players"], settings.projection_seasons)
            run_id, created = load_projections.write_run(conn, run, results, proj)
            state = "written" if created else "unchanged, kept existing run"
            print(f"projection run {run_id} ({state}): {len(proj)} projections for {run['target_season']}")
            for r in results:
                verdict = "beats" if r.model_mae < r.baseline_mae else "does NOT beat"
                print(f"  {r.metric}: model MAE {r.model_mae:.4f} vs last-season baseline {r.baseline_mae:.4f} "
                      f"({verdict} baseline, n={r.n_validation}, band coverage {r.band_coverage:.0%})")
            checks += load_projections.projection_checks(conn, run_id, proj, results)
            if args.command == "project":
                return 0 if reconcile.report(checks) else 1
        checks += reconcile.frame_checks(src["stats"], src["snaps"], src["players"], weeks, seasons)
        checks += reconcile.db_checks(conn, players, weeks, seasons, contracts)
    return 0 if reconcile.report(checks) else 1


if __name__ == "__main__":
    sys.exit(main())
