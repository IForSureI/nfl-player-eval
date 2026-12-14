# NFL Player Evaluation System

I built a small football operations system for evaluating NFL players. It pulls real data from nflverse into Microsoft SQL Server, serves it through a C# .NET 8 Web API, and gives scouts and analysts a React front end to search players, read a profile, compare a position board, and write scout reports on the 20-80 scale.

It is the kind of tool a front office uses to put scouting, analytics and contract data in one place. Scouting writes reports. Analytics reads usage and EPA. Everyone sees the same player record.

![Player profile for Jonathan Taylor with three seasons of usage, a weekly snap share and EPA chart, and his contract](docs/screenshots/player-profile.png)

More screenshots:

- [Position board, 2025 wide receivers sorted by EPA per target](docs/screenshots/position-board.png)
- [Player search filtered to Colts running backs](docs/screenshots/search.png)
- [Scout report form with RB traits](docs/screenshots/scout-report-form.png)

## What it does

- **Player search.** Search by name, position group and current team. Results are paged.
- **Player profile.** Bio, draft, the last three regular seasons of usage and efficiency, a weekly chart for the latest season, the current contract and the contract history.
- **Position boards.** QB, RB, WR and TE boards for any loaded season. Sort by EPA per play, total EPA, volume or snap share. Set your own minimum volume.
- **Scout reports.** Create, list, edit and delete reports. Each report has an overall grade, a projection and trait grades. Traits depend on the player's position group. A WR gets Release, Route Running and Separation. An OL gets Pass Set, Anchor and Hand Usage.

## Run it

You need Docker.

```bash
cp .env.example .env      # then set MSSQL_SA_PASSWORD and APP_DB_PASSWORD
docker compose up --build
```

Then open:

- App: http://localhost:8080
- API docs (Swagger): http://localhost:5080/swagger

Compose starts four services in order:

1. `mssql` runs SQL Server 2022.
2. `etl` applies the schema scripts, creates the API's database login, downloads the nflverse files, loads them and runs the reconciliation checks. It exits with an error if any check fails.
3. `api` starts after the ETL finishes cleanly.
4. `web` serves the React build with nginx and forwards `/api` to the API.

The first run downloads about 50 MB from GitHub and loads in a couple of minutes.

### Run the pieces by hand

```bash
# database only
docker compose up -d mssql

# ETL (Python 3.12)
cd etl
pip install -r requirements.txt
export MSSQL_SA_PASSWORD=... APP_DB_PASSWORD=...
python -m player_eval_etl run

# API (.NET 8 SDK)
cd api
export ConnectionStrings__PlayerEval="<SQL Server connection string for player_eval_app>"
dotnet run --project src/PlayerEval.Api --urls http://localhost:5080

# front end (Node 22)
cd web
npm install
npm run dev               # http://localhost:5173, proxies /api to :5080
```

## Stack

| Layer | Tech |
|---|---|
| Database | Microsoft SQL Server 2022, schema in versioned T-SQL scripts |
| ETL | Python 3.12, pandas, pymssql |
| API | C# on .NET 8, ASP.NET Core controllers, EF Core 8, Swagger/OpenAPI |
| Front end | React 19, TypeScript, Vite, React Router |
| Tests | xUnit, Vitest with Testing Library, pytest |
| Delivery | Docker Compose, GitHub Actions |

## How the code is laid out

```
db/migrations/          T-SQL schema scripts (V001 core tables, V002 scout reports)
etl/player_eval_etl/    extract, transform, load, migrate, reconcile
etl/tests/              transform and reconciliation tests
api/src/PlayerEval.Core     entities, DTOs, the 20-80 scale and trait lists, validation, service interfaces
api/src/PlayerEval.Data     EF Core DbContext and the query and scout report services
api/src/PlayerEval.Api      controllers, OpenAPI, health check, CORS
api/tests/PlayerEval.Api.Tests   xUnit tests that host the real API in memory
web/src/                pages, components, typed API client
docs/screenshots/       the screenshots above
```

The API layers only point one way. `Api` depends on `Data` and `Core`. `Data` depends on `Core`. `Core` depends on nothing. Controllers stay thin and call services through interfaces.

## Database

The T-SQL scripts in `db/migrations` are the source of truth. The ETL applies them in order and records each one in `dbo.schema_migration`.

| Table | Grain | Notes |
|---|---|---|
| `player` | one row per player | Keyed by the nflverse `gsis_id`. Name, position, team, birth date, size, college, draft. |
| `player_week` | player, season, week | Regular season only. Snaps, targets, carries, attempts, yards, EPA, target share and a few defensive stats. |
| `player_season` | player, season | Built from `player_week` so the two always add up. |
| `contract` | one row per contract | From the nflverse contracts file, which comes from OverTheCap. Money in millions of dollars. |
| `scout_report` | one row per report | Author, date, overall grade, projection, summary. |
| `scout_report_trait` | report, trait | Trait grades. Deleted with the report. |
| `data_load` | one row per source per ETL run | Source URL, pull time, rows read, loaded and rejected. |

Grades have CHECK constraints in the database too. A grade must be between 20 and 80 and divisible by 5.

## Security choices

- **No SQL injection paths.** The API uses EF Core, so every value is a parameter. Name search escapes `%`, `_` and `[` so they match as plain text. A test sends a classic DROP TABLE injection string as a search and then checks the table is still there.
- **Least privilege.** The API does not log in as `sa`. The ETL creates a `player_eval_app` login that can read every table but can only write to the two scout report tables. I checked this by trying a `DELETE` on `dbo.player` as that login. SQL Server refused it.
- **No secrets in the repo.** Passwords come from `.env`, which git ignores. The API reads its connection string from the `ConnectionStrings__PlayerEval` environment variable and refuses to start without it.
- **Input validation.** Query parameters have range and pattern checks. Player IDs must look like a `gsis_id`. Scout reports are checked field by field and the API returns every problem at once as a standard validation response.
- The local setup trusts SQL Server's self-signed certificate. A real deployment would use a proper certificate.

## Data sources

All data comes from the public nflverse releases at https://github.com/nflverse/nflverse-data/releases. I pulled every file on 2026-12-14 (UTC). The ETL stores the URL, pull time and file hash for each file in `data/raw/manifest.json` and writes the same details to `dbo.data_load`. The app footer shows the pull date.

| File | Release | Rows in file | Rows loaded | Rows rejected |
|---|---|---|---|---|
| `players.csv` | players | 26,513 | 3,068 | 0 |
| `stats_player_week_2023.csv` | stats_player | 18,643 | 17,788 | 18 |
| `stats_player_week_2024.csv` | stats_player | 18,983 | 18,112 | 18 |
| `stats_player_week_2025.csv` | stats_player | 19,422 | 18,522 | 18 |
| `snap_counts_2023.csv` | snap_counts | 26,540 | 25,329 | 0 |
| `snap_counts_2024.csv` | snap_counts | 26,615 | 25,397 | 1 |
| `snap_counts_2025.csv` | snap_counts | 26,613 | 25,396 | 0 |
| `historical_contracts.parquet` | contracts | 54,206 | 20,601 | 3,557 |

What the numbers mean:

- I load the 2023, 2024 and 2025 regular seasons. Playoff rows are left out on purpose. The 2026 season was still in progress when I pulled the data, so I left it out.
- I only load players who appear in at least one of those regular-season weeks. That is 3,068 of the 26,513 players in the file.
- A rejected stats row has a `gsis_id` that is not in the players file. A rejected snap row has a Pro Football Reference ID I could not map to a `gsis_id`. A rejected contract has no `gsis_id`.
- The contracts loaded are every contract on file for the 3,068 loaded players. Contracts for other players are out of scope, not rejected.
- Joining weekly stats and snap counts gives 76,130 player-weeks and 6,519 player-seasons.
- Snap counts use Pro Football Reference IDs. I map them to `gsis_id` through the `pfr_id` column in the players file.
- The public files I used do not include routes run, so the boards use targets, carries and dropbacks as volume.

Two examples straight from the loaded data:

- Jonathan Taylor's 2025 regular season: 323 carries, 1,585 rushing yards, 18 rushing TDs, +0.064 rushing EPA per carry, and an 83% average offense snap share in 17 games. His active contract on file is 2 years and $44M, signed in 2026, at $22M APY.
- On the 2025 WR board with at least 50 targets, Puka Nacua leads with +0.574 receiving EPA per target on 166 targets.

### Reconciliation

Every ETL run ends with 26 checks. The run fails if any check fails. The checks confirm that:

- Totals for targets, carries, attempts, receiving yards, rushing yards, offense snaps and defense snaps match between the source files and `player_week`.
- Every in-scope stats row has a `player_week` row, and the `player_week` key is unique.
- `player_season` has one row per player and season, and its totals equal the weekly sums. This is checked in pandas and again in SQL.
- Row counts in SQL Server match what the ETL produced, and no week points at a missing player.

On my run all 26 passed. For example, 51,105 targets and 43,894 carries in the source files, in `player_week`, and in `player_season`.

## Metrics

- **EPA per dropback (QB)** is passing EPA divided by attempts plus sacks. The nflverse passing EPA includes sacks, so the sacks belong in the denominator.
- **EPA per carry (RB)** is rushing EPA divided by carries.
- **EPA per target (WR, TE)** is receiving EPA divided by targets.
- **Snap share** is the average weekly offense snap percentage in games where the player took an offensive snap.
- **Target share** is the average weekly target share from nflverse.
- **aDOT** is receiving air yards divided by targets.

Default board minimums are 200 dropbacks for QB, 100 carries for RB, 50 targets for WR and 30 targets for TE. You can change them on the board.

## Scouting scale

Grades use the 20-80 scale in steps of 5. 50 is an average NFL starter trait. 60 is above average. 70 and up is elite. Projections are Pro Bowl, Starter, Rotational, Backup, Practice Squad and Below NFL. No scout reports ship with the data. The report in the form screenshot is a demo entry I typed to show the form.

## Tests

| Suite | Command | Count | Covers |
|---|---|---|---|
| API (xUnit) | `cd api && dotnet test` | 63 | Search, filters, paging, LIKE escaping, injection text, profiles, rate stats, contracts, boards, scout report create, update, delete, and every validation rule |
| Front end (Vitest) | `cd web && npm test` | 14 | Formatters, the weekly chart and its data table, the scout report form, and the search page |
| ETL (pytest) | `cd etl && pytest` | 9 | The join, playoff filtering, rejection counts, season totals, contract scope, migration ordering, and the reconciliation checks |

The API tests host the real API in memory. They pick a database like this:

- If `TEST_SQLSERVER` holds a SQL Server connection string, each test class creates a fresh database, runs the real `db/migrations` scripts and drops the database at the end. This proves the EF Core model matches the production schema.
- Otherwise they use SQLite in memory with a schema built from the EF model.

I ran all 63 API tests both ways. They passed on SQL Server 2022 in Docker and on SQLite. The last ETL test runs the database reconciliation against a loaded SQL Server and is skipped when `MSSQL_SA_PASSWORD` is not set. I ran it against the loaded database and it passed.

GitHub Actions runs the API tests on SQLite and on a SQL Server service container, the front-end typecheck, lint, tests and build, and the ETL unit tests. See `.github/workflows/ci.yml`.

## What I would add next

- Sign-in with roles, so only scouts can write reports and reports carry a real author.
- Routes run and alignment data from a charting source, so receiver boards can use yards per route run.
- College prospects next to pro players, with combine data.
- Report history, so an edited report keeps its earlier grades.
