"""Export a read-only snapshot of the running API to static JSON for the live demo.

The demo build of the web app (VITE_DEMO=true) reads these files instead of calling the API,
so it can be hosted on GitHub Pages with no server, no database and no sign-in.

Usage (with the stack running and a seeded user in .env):
    python tools/export_demo_data.py --out web/demo/demo-data

Everything comes from the API's own responses, so the demo shows the same numbers as the app.
Player photos stay links to nflverse's headshot URLs. No image is copied into the snapshot.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import urllib.error
import urllib.request
from pathlib import Path

PERCENTILE_GROUPS = {"QB", "RB", "WR", "TE"}
POSITIONS = ["QB", "RB", "WR", "TE"]
SORTS = ["epa_per_play", "total_epa", "volume", "snap_share"]
# Metric -> positions, as the Projections page offers them.
PROJECTION_BOARDS = {"target_share": ["WR", "TE", "RB"], "carry_share": ["RB"], "epa_per_play": ["QB", "RB", "WR", "TE"]}


class Api:
    def __init__(self, base: str, username: str, password: str) -> None:
        self.base = base.rstrip("/")
        body = json.dumps({"username": username, "password": password}).encode()
        req = urllib.request.Request(f"{self.base}/api/auth/login", data=body,
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req) as res:
            self.token = json.load(res)["token"]

    def get(self, path: str):
        req = urllib.request.Request(f"{self.base}{path}",
                                     headers={"Authorization": f"Bearer {self.token}", "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req) as res:
                return json.load(res)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            raise


def write(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:5080")
    ap.add_argument("--out", default="web/demo/demo-data")
    ap.add_argument("--user", default="admin")
    ap.add_argument("--password-env", default="SEED_ADMIN_PASSWORD")
    args = ap.parse_args()

    password = os.environ.get(args.password_env)
    if not password:
        raise SystemExit(f"Set {args.password_env} (the demo user's password) in the environment.")
    api = Api(args.base, args.user, password)
    out = Path(args.out)
    if out.exists():
        shutil.rmtree(out)

    write(out / "filters.json", api.get("/api/meta/filters"))
    write(out / "data-loads.json", api.get("/api/meta/data-loads"))
    write(out / "scouting-config.json", api.get("/api/scout-reports/config"))

    # Player index in the API's default order (latest season, then snaps, then name).
    index, page = [], 1
    while True:
        res = api.get(f"/api/players?page={page}&pageSize=100")
        index.extend(res["items"])
        if page * res["pageSize"] >= res["total"]:
            break
        page += 1
    write(out / "players.json", index)

    for p in index:
        pid = p["playerId"]
        profile = api.get(f"/api/players/{pid}")
        reports = api.get(f"/api/players/{pid}/scout-reports") if profile["scoutReports"] else []
        record = {
            "profile": profile,
            "reports": reports or [],
            "projections": api.get(f"/api/players/{pid}/projections"),
        }
        # Percentiles exist for QB, RB, WR and TE. One per season he played.
        if p.get("positionGroup") in PERCENTILE_GROUPS:
            first = api.get(f"/api/players/{pid}/percentiles")
            if first:
                record["percentiles"] = {str(first["season"]): first}
                for season in first["seasons"]:
                    if season != first["season"]:
                        other = api.get(f"/api/players/{pid}/percentiles?season={season}")
                        if other:
                            record["percentiles"][str(season)] = other
        write(out / "players" / f"{pid}.json", record)

    seasons = api.get("/api/meta/filters")["seasons"]
    for pos in POSITIONS:
        for season in seasons:
            for sort in SORTS:
                board = api.get(f"/api/leaderboards/{pos}?season={season}&sort={sort}&limit=200")
                write(out / "leaderboards" / f"{pos}-{season}-{sort}.json", board)

    # Team pages: the list and every team's roster for every loaded season.
    for season in seasons:
        teams = api.get(f"/api/teams?season={season}")
        write(out / "teams" / f"index-{season}.json", teams)
        for t in teams:
            write(out / "teams" / f"{t['team']}-{season}.json", api.get(f"/api/teams/{t['team']}?season={season}"))

    for metric, positions in PROJECTION_BOARDS.items():
        for pos in positions:
            board = api.get(f"/api/projections?metric={metric}&position={pos}&limit=200")
            write(out / "projections" / f"{metric}-{pos}.json", board)
    write(out / "projection-runs.json", api.get("/api/projections/runs"))

    boards = api.get("/api/boards")
    write(out / "boards.json", boards)
    for b in boards:
        write(out / "boards" / f"{b['boardId']}.json", api.get(f"/api/boards/{b['boardId']}"))
        write(out / "boards" / f"{b['boardId']}-history.json", api.get(f"/api/boards/{b['boardId']}/history"))

    files = sum(1 for _ in out.rglob("*.json"))
    size = sum(f.stat().st_size for f in out.rglob("*.json")) / 1e6
    print(f"Wrote {files} files, {size:.1f} MB, {len(index)} players, to {out}")


if __name__ == "__main__":
    main()
