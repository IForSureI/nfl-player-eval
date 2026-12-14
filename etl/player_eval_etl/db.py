"""SQL Server connections and batched, parameterized inserts."""

from __future__ import annotations

import math
from collections.abc import Iterable, Sequence

import pandas as pd
import pymssql

from .config import Settings

MAX_PARAMS = 2000  # SQL Server allows 2100 parameters per statement


def connect(settings: Settings, database: str | None = None, autocommit: bool = False):
    return pymssql.connect(
        server=settings.db_host,
        port=settings.db_port,
        user=settings.db_admin_user,
        password=settings.require_admin_password(),
        database=database or settings.db_name,
        autocommit=autocommit,
        login_timeout=30,
    )


def _clean(value):
    """Convert pandas/numpy values to plain Python types pymssql understands."""
    if value is None:
        return None
    if isinstance(value, float) and math.isnan(value):
        return None
    if value is pd.NaT:
        return None
    if hasattr(value, "item"):  # numpy scalar
        value = value.item()
        if isinstance(value, float) and math.isnan(value):
            return None
    return value


def rows_of(df: pd.DataFrame) -> list[tuple]:
    return [tuple(_clean(v) for v in row) for row in df.itertuples(index=False, name=None)]


def insert_rows(cursor, table: str, columns: Sequence[str], rows: Iterable[tuple]) -> int:
    """Insert with multi-row VALUES lists. Values are always passed as parameters, never formatted in."""
    rows = list(rows)
    if not rows:
        return 0
    per_stmt = max(1, min(1000, MAX_PARAMS // len(columns)))
    col_sql = ", ".join(f"[{c}]" for c in columns)
    placeholder = "(" + ", ".join(["%s"] * len(columns)) + ")"
    for start in range(0, len(rows), per_stmt):
        chunk = rows[start : start + per_stmt]
        sql = f"INSERT INTO {table} ({col_sql}) VALUES " + ", ".join([placeholder] * len(chunk))
        params = tuple(v for row in chunk for v in row)
        cursor.execute(sql, params)
    return len(rows)
