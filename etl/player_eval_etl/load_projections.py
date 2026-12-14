"""Write one projection run to SQL Server in a single transaction."""

from __future__ import annotations

import hashlib
import json

import pandas as pd

from .db import insert_rows, rows_of
from .projections import MetricResult

PROJECTION_COLUMNS = [
    "projection_run_id", "player_id", "metric", "season", "position_group", "projected",
    "band_low", "band_high", "last_season_value", "last_season_volume",
]


def fingerprint(run: dict, results: list[MetricResult], projections: pd.DataFrame) -> str:
    """Same data and same model give the same fingerprint."""
    h = hashlib.sha256()
    h.update(json.dumps({k: run[k] for k in sorted(run)}, sort_keys=True).encode())
    h.update(json.dumps([vars(r) for r in results], sort_keys=True, default=lambda v: round(float(v), 10)).encode())
    h.update(projections.sort_values(["metric", "player_id"]).round(10).to_csv(index=False).encode())
    return h.hexdigest()


def write_run(conn, run: dict, results: list[MetricResult], projections: pd.DataFrame) -> tuple[int, bool]:
    """Insert the run, its metrics and projections. The first run ever becomes active.
    Returns (run id, created). If an identical run already exists it is reused, not duplicated."""
    cur = conn.cursor()
    fp = fingerprint(run, results, projections)
    cur.execute("SELECT projection_run_id FROM dbo.projection_run WHERE fingerprint = %s", (fp,))
    existing = cur.fetchone()
    if existing:
        return int(existing[0]), False
    try:
        cur.execute(
            """INSERT INTO dbo.projection_run (model_name, target_season, train_pairs, validation_pair, notes, fingerprint, is_active)
               OUTPUT INSERTED.projection_run_id
               VALUES (%s, %s, %s, %s, %s, %s,
                       CASE WHEN EXISTS (SELECT 1 FROM dbo.projection_run WHERE is_active = 1) THEN 0 ELSE 1 END)""",
            (run["model_name"], run["target_season"], run["train_pairs"], run["validation_pair"], run["notes"], fp),
        )
        run_id = int(cur.fetchone()[0])
        insert_rows(
            cur, "dbo.projection_metric",
            ["projection_run_id", "metric", "n_train", "n_validation", "model_mae", "baseline_mae",
             "band_low", "band_high", "band_coverage"],
            [(run_id, r.metric, r.n_train, r.n_validation, r.model_mae, r.baseline_mae, r.band_low, r.band_high,
              r.band_coverage) for r in results],
        )
        frame = projections.assign(projection_run_id=run_id)[PROJECTION_COLUMNS]
        insert_rows(cur, "dbo.player_projection", PROJECTION_COLUMNS, rows_of(frame))
        conn.commit()
        return run_id, True
    except Exception:
        conn.rollback()
        raise


def projection_checks(conn, run_id: int, projections: pd.DataFrame, results: list[MetricResult]):
    from .reconcile import Check

    cur = conn.cursor()
    cur.execute("SELECT COUNT(*) FROM dbo.player_projection WHERE projection_run_id = %s", (run_id,))
    n = int(cur.fetchone()[0])
    cur.execute("SELECT COUNT(*) FROM dbo.projection_metric WHERE projection_run_id = %s", (run_id,))
    m = int(cur.fetchone()[0])
    cur.execute("SELECT COUNT(*) FROM dbo.projection_run WHERE is_active = 1")
    active = int(cur.fetchone()[0])
    return [
        Check("player_projection row count", n == len(projections), f"db {n} vs etl {len(projections)}"),
        Check("one projection_metric row per metric", m == len(results), f"{m} vs {len(results)}"),
        Check("exactly one active projection run", active == 1, f"{active} active"),
    ]
