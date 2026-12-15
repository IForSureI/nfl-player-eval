# NFL Player Evaluation System

I built a small football operations system for evaluating NFL players. It pulls real data from nflverse into Microsoft SQL Server, serves it through a C# .NET 10 Web API, and gives scouts, analysts and coaches a React front end. They can search players, read a profile with a next-season projection, compare position boards, rank players on draft and free-agent boards, and write scout reports on the 20-80 scale.

It is the kind of tool a front office uses to put scouting, analytics and contract data in one place. Scouting writes reports and ranks players. Analytics owns the projections. Coaches read. Everyone sees the same player record.

**Try it: [iforsurei.github.io/nfl-player-eval](https://iforsurei.github.io/nfl-player-eval/).** It opens in the browser with nothing to install and no sign-in. The live demo is a read-only copy of the app with a snapshot of the data, so you can search players, open any player's file, and browse the position boards, projections and the demo board.

**Run the full app in one click:** [![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/IForSureI/nfl-player-eval?quickstart=1). This starts SQL Server, loads the data, and runs the API and the React app in your own Codespace, so you can sign in as a Scout, Analyst, Coach or Admin and write reports, edit boards and manage users. It runs on your GitHub account's free Codespaces hours and stops when you close it. The sign-ins print in the terminal (see [Run it in a Codespace](#run-it-in-a-codespace)). To run it on your own machine, see [Run it](#run-it).

The football research behind it lives in my [NFL Analytics Portfolio](https://github.com/IForSureI/NFL-Analytics): 18 studies on nflverse data, including the fourth-down model and the sack market study.

![Player file for Jonathan Taylor: the 2026 carry-share projection with its band and verdict, three seasons of usage, his contract, the weekly chart, scout reports and contract history](docs/screenshots/player-profile.png)

More screenshots:

- [Team sheet for the Colts by position group, with each player's line and contract](docs/screenshots/team.png)
- [Where he ranks: Puka Nacua's percentiles among wide receivers and his closest seasons](docs/screenshots/ranks.png)
- [Compare page with three receivers side by side, the leader in each row marked](docs/screenshots/compare.png)
- [Free-agent preference board with tiers, scout grade roll-up and change history](docs/screenshots/pref-board.png)
- [Projections page with model runs and 2026 projected leaders](docs/screenshots/projections.png)
- [Projection panel on a player profile](docs/screenshots/projection-panel.png)
- [Sign-in page](docs/screenshots/login.png)
- [User admin page](docs/screenshots/users.png)
- [Position board, 2025 wide receivers sorted by EPA per target](docs/screenshots/position-board.png)
- [Player search filtered to Colts running backs](docs/screenshots/search.png)
- [Scout report form with RB traits](docs/screenshots/scout-report-form.png)

The scout reports and the board in these screenshots are demo entries I typed to show the features. Their summaries say so. They are not real evaluations. Every stat, contract number and projection comes from the loaded data. The screenshots leave out player photos. The app shows them from nflverse's links.

This is an independent project. It is not affiliated with, endorsed by or connected to the NFL, any NFL club, nflverse or OverTheCap. Team and player names appear only to identify the data.

## What's new

The latest version adds the views a front office opens first.

- **Team sheets.** Every club's season by position group: each player's games, snaps, usage and efficiency, his age, and his current contract with its APY and last year. Totals count only the contracts the club holds now, and a player who was released and signed elsewhere shows where he went. Open the list from the Teams tab, or a team from any player's file.
- **Where he ranks.** A player's file now shows his percentile among his position group for any season he played, at the position board's minimum volume (prorated for a season in progress), with the five closest seasons by other players on the same metrics. QB, RB, WR and TE.
- **Contracts on the boards.** Position boards show each player's APY, and it is in the CSV.

The version before it added a compare page and a round of hardening.

- **Compare.** Put up to four players side by side: bio, contract, one season of usage and efficiency, and the 2026 projection, with the best value in each row marked. Open it from a player's file, or check players on a position board and press Compare.
- **Boards.** Scouts can add tiers from the board page. The board's creator or an Admin can delete it. Any other Scout gets a 403.
- **Security.** A username locks for 15 minutes after five failed sign-ins in a row, on top of the per-address rate limit. The API now reads the real client address from nginx, so that limit counts each client separately. nginx and the API send security headers. Swagger is off outside development, and SQL Server and the API listen on this machine only.
- **Projections.** Share bands stop at 0% and 100%. Band coverage is now measured on players the band was not built from.
- **Front end.** Each page names the browser tab and gets keyboard focus when you open it. A crash in one page shows a message instead of a blank screen. Pages load on demand. Player files and boards print as clean sheets. The weekly chart works from the keyboard, and errors have their own color.

The version before it added the live demo, a new design and the 2026 season through Week 14. Each page is laid out like a sheet in an evaluation folder, and a player's file leads with the 2026 projection.

An earlier version added three things.

1. **Sign-in and roles.** Users sign in with a username and password. Each user has one role: Scout, Analyst, Coach or Admin. The API enforces what each role can do.
2. **Next-season projections.** A Python model projects 2026 target share, carry share and EPA per play from the prior season. I validated it against a naive baseline and report where it wins and where it loses.
3. **Draft and free-agent boards.** Preference lists in tiers. Scouts drag players to re-rank them. Every move is logged with who moved whom, when, and the rank before and after.

## What it does

- **Player search.** Search by name, position group and current team. Results are paged.
- **Team sheets.** All 32 clubs for any loaded season, by position group, with each player's line, age and contract. The totals count the contracts the club holds now.
- **Percentiles and comparable seasons.** Where a player's season ranks among his position group, metric by metric, and the five closest seasons by other players since 2023.
- **Player profile.** Photo, bio, draft, the last three regular seasons of usage and efficiency (2026 marked as in progress), a weekly chart for the latest season, the 2026 projection, scout reports, the current contract and the contract history.
- **Position boards.** QB, RB, WR and TE boards for any loaded season. Rank by EPA per play, total EPA, volume or snap share, and set your own minimum volume. Click any column to re-sort, download the board as CSV, open a short glossary of the columns, and check up to four players to compare.
- **Compare.** Up to four players side by side: bio, contract, a season of usage and efficiency, and the next-season projection. The highest value in each row is marked. The page address holds the players and season, so a comparison can be shared as a link.
- **Scout reports.** Create, list, edit and delete reports. Each report has an overall grade, a projection and trait grades. Traits depend on the player's position group. A WR gets Release, Route Running and Separation. An OL gets Pass Set, Anchor and Hand Usage. The author is always the signed-in user.
- **Projections.** Each player's 2026 projection with an 80% error band, last season's value, and the model's validation error next to the baseline's. Analysts pick which model run the app shows.
- **Draft and free-agent boards.** Tiers, ranked entries, drag and drop, keyboard move buttons, a scout grade roll-up per player and a change history. Scouts add tiers, and the board's creator or an Admin can delete it.
- **User admin.** Admins add users, change roles and deactivate accounts.

## Live demo

The demo is the same React app built with `VITE_DEMO=true`. Instead of calling the API, its client reads JSON files that `tools/export_demo_data.py` exported from the running API, so every number matches the full app. It needs no server, so GitHub Pages hosts it. The `Live demo` workflow rebuilds and publishes it on every push to `main`.

- Search, paging and the position boards' minimum-volume filter run in the browser with the same rules as the API. The snapshot holds each board at its default minimum, so the demo can raise the minimum but not lower it.
- Everyone browses as a read-only guest with the Coach role's view, so no write buttons show.
- The snapshot is from the same data pull as the rest of this README (2026-12-14 UTC). To refresh it, start the stack and run `python tools/export_demo_data.py --out web/demo/demo-data` with `SEED_ADMIN_PASSWORD` set.

## Run it in a Codespace

1. Press **Open in GitHub Codespaces** above, then **Create codespace**. Pick a 4-core machine if GitHub asks.
2. The first start builds the containers and loads the data. It takes about five to ten minutes. The terminal prints a sign-in for each role (admin, scout, analyst, coach). Run `bash .devcontainer/make-env.sh` to print them again.
3. When the **App** port (8080) opens, sign in. Forwarded ports are private to your GitHub account unless you change that.
4. Stop or delete the Codespace from [github.com/codespaces](https://github.com/codespaces) when you're done.

The passwords and keys are generated fresh in each Codespace and never leave it.

## Run it

You need Docker.

```bash
cp .env.example .env      # then fill in the values described below
docker compose up --build
```

Fill in `.env`:

| Variable | What it is |
|---|---|
| `MSSQL_SA_PASSWORD` | SQL Server admin password. The ETL uses it. |
| `APP_DB_PASSWORD` | Password for the API's own database login. |
| `JWT_SIGNING_KEY` | Random value of 32 or more characters that signs sign-in tokens. `openssl rand -base64 48` works. |
| `SEED_ADMIN_PASSWORD`, `SEED_SCOUT_PASSWORD`, `SEED_ANALYST_PASSWORD`, `SEED_COACH_PASSWORD` | Optional. Each one you set creates a demo user at startup. Passwords need 12 or more characters. |
| `NFL_SEASONS` | Optional. Seasons to load. Defaults to 2023 to 2026. A season in progress loads through its latest week. |
| `PROJECTION_SEASONS` | Optional. Three complete seasons for the model: train, validate, then project the next one. Defaults to 2023 to 2025. |

Then open:

- App: http://localhost:8080
- API docs (Swagger): http://localhost:5080/swagger. The API port is bound to this machine only.

Compose starts four services in order:

1. `mssql` runs SQL Server 2022.
2. `etl` applies the schema scripts, creates the API's database login, downloads the nflverse files, loads them, fits the projection model, writes the projections and runs the reconciliation checks. It exits with an error if any check fails.
3. `api` starts after the ETL finishes cleanly and creates the demo users you asked for.
4. `web` serves the React build with nginx and forwards `/api` to the API.

The first run downloads about 60 MB from GitHub and loads in a couple of minutes. Running `docker compose up` again reloads the data. If nothing changed, it keeps the existing projection run instead of adding a copy. During the season, `docker compose run --rm etl run --refresh` downloads the files again to pick up the newest week.

### Sign in locally

With the seed passwords set, these users exist:

| Username | Role | Password |
|---|---|---|
| `admin` | Admin | the value of `SEED_ADMIN_PASSWORD` |
| `scout` | Scout | the value of `SEED_SCOUT_PASSWORD` |
| `analyst` | Analyst | the value of `SEED_ANALYST_PASSWORD` |
| `coach` | Coach | the value of `SEED_COACH_PASSWORD` |

No password lives in the repo. The seed only creates users that do not exist yet, so it never overwrites a password. After that, the admin can add real users on the Users page.

### Run the pieces by hand

```bash
# database only
docker compose up -d mssql

# ETL (Python 3.12)
cd etl
pip install -r requirements.txt
export MSSQL_SA_PASSWORD=... APP_DB_PASSWORD=...
python -m player_eval_etl run         # or: migrate, project, reconcile

# API (.NET 10 SDK)
cd api
export ConnectionStrings__PlayerEval="<SQL Server connection string for player_eval_app>"
export Jwt__SigningKey="<32+ random characters>" SEED_ADMIN_PASSWORD=...
dotnet run --project src/PlayerEval.Api --urls http://localhost:5080

# front end (Node 22)
cd web
npm install
npm run dev               # http://localhost:5173, proxies /api to :5080
```

## Roles

The API is the gate. The UI only hides what a role cannot do.

| Action | Scout | Analyst | Coach | Admin |
|---|---|---|---|---|
| Read players, boards, projections, reports | yes | yes | yes | yes |
| Write scout reports | own reports only | no | no | any report |
| Create and edit draft and free-agent boards | yes | no | no | yes |
| Delete a board | boards they created | no | no | any board |
| Choose the active projection run | no | yes | no | yes |
| Manage users | no | no | no | yes |

Every rule has a test for the roles that are allowed and the roles that are not, plus a signed-out request.

## Projections

### Method

- **Metrics.** Target share for RB, WR and TE. Carry share for RB. EPA per play for QB (per dropback), RB (per carry), WR and TE (per target).
- **Shares.** I compute each share from the weeks the player played: his targets divided by his team's targets in those weeks. Carry share works the same way.
- **Who is included.** A player needs 6 or more games in a season. For EPA per play he also needs a volume floor: 150 dropbacks for QB, 75 carries for RB, 40 targets for WR and 30 for TE.
- **Features.** Last season's value, log volume, games, snap share, age, years in the league, target share, carry share and position.
- **Model.** Ridge regression with standardized features, one model per metric. I picked the model, features and floors before I looked at the validation results.
- **Train and validate.** I trained on 2023 to 2024 pairs and validated on 2024 to 2025 pairs.
- **Baseline.** The naive baseline says next season equals last season.
- **Error band.** The 80% band is the 10th to 90th percentile of the 2024 to 2025 validation errors, added to each projection. A share band stops at 0% and 100%.
- **Final fit.** For the 2026 projections I refit on both pairs.

### Results

Mean absolute error on the 2024 to 2025 validation pairs, from my run:

| Metric | Players | Model MAE | Last-season baseline MAE | Result |
|---|---|---|---|---|
| Target share | 325 | 2.85 points | 3.04 points | Model is 6.5% better |
| Carry share | 87 | 9.09 points | 8.81 points | Model is 3.1% worse |
| EPA per play | 172 | 0.110 | 0.143 | Model is 23.3% better |

What I take from this:

- **Target share.** The model is a little better than the baseline. Last season's target share is already a strong guess.
- **Carry share.** The model does not beat the baseline. Running back workloads swing with injuries and depth chart changes that last season's numbers cannot see. The app labels this metric "Does not beat baseline" everywhere it appears.
- **EPA per play.** This is where the model helps most. Efficiency is noisy from year to year, and shrinking extreme values toward the middle beats repeating them.
- **Band coverage.** Measuring a band on the same errors that set its edges gives 80% by construction, so I measure it on held-out players instead. I split the validation errors into five folds, set the edges from four, and count how many players in the fifth land inside. The bands held 79% of target share players, 78% of carry share and 78% of EPA per play. They are wide. For example, the EPA per play band runs from 0.183 below to 0.150 above the projection.
- **Validation band on the final fit.** The bands come from the model trained on one season pair, not the final refit on two, so they may run a bit wide.

The ETL wrote 807 projections for 2026: 448 target share, 127 carry share and 232 EPA per play.

### How the 2026 projections are holding up

The projections were made from the 2025 season, before any 2026 game. The 2026 season is now being played, so I grade them against it. `tools/check_2026_projections.py` pulls the 2026 nflverse weekly stats and snap counts, builds season-to-date numbers with the same code and the same eligibility rules the model uses, and compares each projection and the last-season baseline with what has happened. The result is saved in [`docs/projection-check-2026.json`](docs/projection-check-2026.json).

Through Week 14 of 2026 (data pulled 2026-12-14 UTC):

| Metric | Players | Model MAE | Last-season baseline MAE | Result | Inside the 80% band |
|---|---|---|---|---|---|
| Target share | 319 | 2.98 points | 3.07 points | Model is 3.0% better | 78% |
| Carry share | 95 | 9.96 points | 9.40 points | Model is 5.9% worse | 68% |
| EPA per play | 160 | 0.125 | 0.157 | Model is 20.2% better | 77% |

The live season tells the same story as the validation. The model helps most on EPA per play, helps a little on target share, and still loses to the baseline on carry share. The carry share band is too narrow so far: it holds 68% of players, not 80%. A season in progress is a partial test, because shares and efficiency keep moving until Week 18.

## Percentiles and comparable seasons

- **Pool.** For a player's season, the pool is every player in his group that season at the position board's minimum: 200 dropbacks for QB, 100 carries for RB, 50 targets for WR and 30 for TE. In a season still being played the minimum scales with the weeks played, so through Week 14 a WR needs 39 targets.
- **Percentile.** The share of the pool below his value, with ties counted as half. Interception rate and sack rate are flipped, so a high percentile is always good. Depth of target is shown but not colored, because it describes a role, not a skill.
- **Metrics.** QB: dropbacks, EPA per dropback, completion rate, yards per attempt, touchdown rate, interception rate, sack rate. RB: carries, EPA per carry, yards per carry, targets, EPA per target, snap share. WR and TE: targets, target share, EPA per target, yards per target, catch rate, depth of target, snap share.
- **Comparable seasons.** Each metric is standardized over every qualified season in the group since 2023. The five seasons by other players with the smallest average distance on those scores are listed.
- **Small samples.** A player below the minimum still gets percentiles against the pool, and the page says to treat them as a small sample.

## Team sheets

A player belongs to a team's season when his season line carries that team. The money is each player's active contract in the OverTheCap data. OverTheCap names the club holding a contract, or the signing club then the current one after a trade ("PHI/NE"), so the app reads the last club named. A team's totals count only contracts it holds now. For example, Daniel Jones played 11 games for the Colts in 2026, and his active contract in the data is with the Falcons, so the Colts sheet shows him with "now Falcons" and leaves that deal out of the Colts total. OverTheCap's Colts cap page lists his Colts money as dead money, which matches.

## Draft and free-agent boards

- **Boards.** A board has a name, a type (`draft` or `free_agent`) and a season.
- **Tiers.** Draft boards start with Tier 1 to Tier 3. Free-agent boards start with Priority, Target and Depth. You can add tiers.
- **Ranking.** Overall rank is tier first, then position inside the tier.
- **Moving players.** Scouts drag a row onto another row to take its slot, or onto a tier to go to the end. The up and down buttons do the same from the keyboard and cross into the next tier at the edges.
- **Each row.** Average and latest overall scout grade, the number of reports, and current contract APY.
- **History.** Every add, move and remove writes a row with the player, the user, the time, and the rank and tier before and after.
- **Players.** The data has no college prospects, so draft boards use players already in the database.

## Stack

| Layer | Tech |
|---|---|
| Database | Microsoft SQL Server 2022, schema in versioned T-SQL scripts |
| ETL and model | Python 3.12, pandas, scikit-learn, pymssql |
| API | C# on .NET 10 (LTS), ASP.NET Core controllers, EF Core 10, JWT bearer auth, Swagger/OpenAPI |
| Front end | React 19, TypeScript, Vite, React Router |
| Tests | xUnit, Vitest with Testing Library, pytest |
| Delivery | Docker Compose, GitHub Actions |

## How the code is laid out

```
db/migrations/          T-SQL schema scripts V001 to V006
etl/player_eval_etl/    extract, transform, load, migrate, reconcile, projections, load_projections
etl/tests/              transform, reconciliation and projection tests
api/src/PlayerEval.Core     entities, DTOs, roles and policies, the 20-80 scale, validation, service interfaces
api/src/PlayerEval.Data     EF Core DbContext and services for players, reports, users, projections and boards
api/src/PlayerEval.Api      controllers, JWT setup, policies, rate limiting, OpenAPI, demo user seed
api/tests/PlayerEval.Api.Tests   xUnit tests that host the real API in memory
web/src/                pages, components, auth, typed API client (live and demo)
web/demo/demo-data/     the data snapshot the live demo reads
tools/export_demo_data.py   exports that snapshot from the running API
tools/check_2026_projections.py   grades the 2026 projections against the 2026 season so far
docs/screenshots/       the screenshots above
```

The API layers only point one way. `Api` depends on `Data` and `Core`. `Data` depends on `Core`. `Core` depends on nothing. Controllers stay thin and call services through interfaces.

## Database

The T-SQL scripts in `db/migrations` are the source of truth. The ETL applies them in order and records each one in `dbo.schema_migration`.

| Script | Tables |
|---|---|
| V001 | `player`, `player_week`, `player_season`, `contract`, `data_load` |
| V002 | `scout_report`, `scout_report_trait` |
| V003 | `app_user`, plus an owner column on `scout_report` |
| V004 | `projection_run`, `projection_metric`, `player_projection` |
| V005 | `board`, `board_tier`, `board_entry`, `board_entry_history` |
| V006 | a fingerprint on `projection_run` so re-runs do not duplicate it |

Grades have CHECK constraints in the database too. A grade must be between 20 and 80 and divisible by 5. Only one projection run can be active, enforced by a filtered unique index.

## Security choices

- **No SQL injection paths.** The API uses EF Core, so every value is a parameter. Name search escapes `%`, `_` and `[` so they match as plain text. A test sends a classic DROP TABLE injection string as a search and then checks the table is still there.
- **Passwords.** Stored only as ASP.NET Core Identity PBKDF2 hashes with a salt per user. The users list never returns them.
- **Sign-in.** A failed sign-in gives one generic message, whether the username or the password was wrong. The API runs the same hash check when the user does not exist, so timing gives nothing away. Sign-in is rate limited per client address. The API reads that address from nginx's `X-Forwarded-For`, and trusts the header only from private networks. A username also locks for 15 minutes after five failed attempts in a row, which stops many addresses guessing at one account. Names that do not exist lock the same way, so a lockout reveals nothing.
- **Headers.** nginx sends a Content Security Policy that allows only the app's own scripts, styles and fonts, plus `X-Frame-Options: DENY`, `nosniff`, `no-referrer` and a Permissions-Policy. The API sends a deny-all policy on its JSON. Swagger runs only in development or when `Swagger__Enabled` is set, which the local Compose stack does.
- **Ports.** Compose publishes SQL Server and the API on 127.0.0.1 only. Browsers reach the API through nginx.
- **Board deletes.** Deleting a board removes its history too, so only its creator or an Admin may do it, and the API logs who did.
- **Tokens.** Signed with a key from the environment and valid for 8 hours. A token stops working as soon as its user is deactivated or changes role. Forged or edited tokens are rejected. Tests cover each case.
- **Every endpoint needs a signed-in user** except sign-in and the health check.
- **Least privilege in the database.** The API logs in as `player_eval_app`. It can read every table but can only write to the tables people edit through the app: scout reports, users, boards and the active projection flag. Players, stats, contracts and projections are written only by the ETL. I checked this by trying a `DELETE` on `dbo.player` as that login. SQL Server refused it.
- **No secrets in the repo.** Passwords and the signing key come from `.env`, which git ignores. The API refuses to start without a connection string and a signing key.
- **Input validation.** Query parameters have range and pattern checks. Request bodies are checked field by field and the API returns every problem at once as a standard validation response.
- **Token storage.** The front end keeps the token in `sessionStorage`, which clears when the tab closes. A production setup would use an HttpOnly cookie.
- **Local TLS.** The local setup trusts SQL Server's self-signed certificate. A real deployment would use a proper certificate.

## Data sources

All data comes from the public nflverse releases at https://github.com/nflverse/nflverse-data/releases. I pulled every file on 2026-12-14 (UTC). The 2026 files came down after the Sunday games of Week 14. The ETL stores the URL, pull time and file hash for each file in its manifest and writes the same details to `dbo.data_load`. The app footer shows the pull date.

| File | Release | Rows in file | Rows loaded | Rows rejected |
|---|---|---|---|---|
| `players.csv` | players | 26,513 | 3,413 | 0 |
| `stats_player_week_2023.csv` | stats_player | 18,643 | 17,788 | 18 |
| `stats_player_week_2024.csv` | stats_player | 18,983 | 18,112 | 18 |
| `stats_player_week_2025.csv` | stats_player | 19,422 | 18,522 | 18 |
| `stats_player_week_2026.csv` | stats_player | 14,280 | 14,266 | 14 |
| `snap_counts_2023.csv` | snap_counts | 26,540 | 25,329 | 0 |
| `snap_counts_2024.csv` | snap_counts | 26,615 | 25,397 | 1 |
| `snap_counts_2025.csv` | snap_counts | 26,613 | 25,396 | 0 |
| `snap_counts_2026.csv` | snap_counts | 18,112 | 18,112 | 0 |
| `historical_contracts.parquet` | contracts | 54,206 | 21,411 | 3,557 |

What the numbers mean:

- I load the 2023, 2024 and 2025 regular seasons and 2026 through Week 14. Playoff rows are left out on purpose. The app marks 2026 as in progress wherever it shows it. The API works this out on its own: when the latest season has fewer weeks than a full regular season, `/api/meta/filters` returns it with its latest week.
- The projections still use only the three complete seasons (`PROJECTION_SEASONS`, 2023 to 2025), so loading 2026 does not change them. 2026 is the season they predict, and I grade them against it in [How the 2026 projections are holding up](#how-the-2026-projections-are-holding-up).
- I only load players who appear in at least one of those regular-season weeks. That is 3,413 of the 26,513 players in the file.
- A rejected stats row has a `gsis_id` that is not in the players file. A rejected snap row has a Pro Football Reference ID I could not map to a `gsis_id`. A rejected contract has no `gsis_id`.
- The contracts loaded are every contract on file for the 3,413 loaded players. Contracts for other players are out of scope, not rejected.
- Joining weekly stats and snap counts gives 95,071 player-weeks and 8,607 player-seasons.
- Snap counts use Pro Football Reference IDs. I map them to `gsis_id` through the `pfr_id` column in the players file.
- The public files I used do not include routes run, so the boards use targets, carries and dropbacks as volume.

Two examples straight from the loaded data:

- Jonathan Taylor's 2025 regular season: 323 carries, 1,585 rushing yards, 18 rushing TDs, +0.064 rushing EPA per carry, and an 83% average offense snap share in 17 games. His active contract on file is 2 years and $44M, signed in 2026, at $22M APY.
- On the 2025 WR board with at least 50 targets, Puka Nacua leads with +0.574 receiving EPA per target on 166 targets.

I checked the loaded numbers against outside sources on 2026-12-14. ESPN's career pages match every regular-season line I compared: Jonathan Taylor's 2023 to 2025 carries, rushing yards, touchdowns, targets and receiving yards, Puka Nacua's and Jaxon Smith-Njigba's 2025 targets, yards and touchdowns, and Josh Allen's 2023 to 2025 completions, attempts, yards, touchdowns, interceptions and sacks. Taylor's 2026 game log on ESPN through Week 14 adds up to the app's 2026 line: 13 games, 240 carries, 1,000 rushing yards, 53 targets and 320 receiving yards. OverTheCap shows Taylor's 2026 extension at $44M with a $22M APY and $23M fully guaranteed, the same as the app. EPA per play matches a recount from the raw nflverse weekly file.

### Reconciliation

Every ETL run ends with 29 checks. The run fails if any check fails. The checks confirm that:

- Totals for targets, carries, attempts, receiving yards, rushing yards, offense snaps and defense snaps match between the source files and `player_week`.
- Every in-scope stats row has a `player_week` row, and the `player_week` key is unique.
- `player_season` has one row per player and season, and its totals equal the weekly sums. This is checked in pandas and again in SQL.
- Row counts in SQL Server match what the ETL produced, and no week points at a missing player.
- The projection run has every projection and one metric row per metric, and exactly one run is active.

On my run all 29 passed. For example, 63,934 targets and 55,037 carries in the source files, in `player_week`, and in `player_season`.

## Metrics on the position boards

- **EPA per dropback (QB)** is passing EPA divided by attempts plus sacks. The nflverse passing EPA includes sacks, so the sacks belong in the denominator.
- **EPA per carry (RB)** is rushing EPA divided by carries.
- **EPA per target (WR, TE)** is receiving EPA divided by targets.
- **Snap share** is the average weekly offense snap percentage in games where the player took an offensive snap.
- **Target share** on the position board is the average weekly target share from nflverse. The projection uses the season share described above, so the two can differ a little.
- **aDOT** is receiving air yards divided by targets.

Default board minimums are 200 dropbacks for QB, 100 carries for RB, 50 targets for WR and 30 targets for TE. You can change them on the board.

## Scouting scale

Grades use the 20-80 scale in steps of 5. 50 is an average NFL starter trait. 60 is above average. 70 and up is elite. Projections are Pro Bowl, Starter, Rotational, Backup, Practice Squad and Below NFL. No scout reports ship with the data.

## Tests

| Suite | Command | Count | Covers |
|---|---|---|---|
| API (xUnit) | `cd api && dotnet test` | 175 | Search, profiles, the season-in-progress flag and the regular-season length, boards, scout reports and every validation rule, including a scout east of UTC filing on their own today. Team sheets, contract ownership after trades and releases, percentiles with ties and lower-is-better metrics, comparable seasons, and APY on the boards. Sign-in, tokens, rate limiting, account lockout, security headers, user admin. Every policy for every role, allowed and forbidden. Projections and run activation. Draft and free-agent boards, moves, history, grade roll-up and who may delete a board. |
| Front end (Vitest) | `cd web && npm test` | 66 | Formatters, season labels, traded-contract wording, the live demo's search, board filtering and retry after a failed download, column sorting, the compare page and its leader marks, the team list and team sheet, the percentile panel, contract clubs after a trade, sign-in error messages, the error boundary, adding a tier and showing a failed change, who sees Delete board, a bad projections link, the weekly chart, the scout report form, search, sign-in and role-aware navigation, permissions, the projection panel and page, board move logic, and the board page for coaches and scouts |
| ETL (pytest) | `cd etl && pytest` | 17 | Default and projection seasons, the join, playoff filtering, rejection counts, season totals, contract scope, migrations, reconciliation, projection features, validation and baseline math, bands kept inside 0% to 100%, held-out band coverage, and run fingerprints |

The API tests host the real API in memory. They pick a database like this:

- If `TEST_SQLSERVER` holds a SQL Server connection string, each test class creates a fresh database, runs the real `db/migrations` scripts and drops the database at the end. This proves the EF Core model matches the production schema.
- Otherwise they use SQLite in memory with a schema built from the EF model.

I ran all 175 API tests both ways. They passed on SQL Server 2022 in Docker and on SQLite. The last ETL test runs the database reconciliation against a loaded SQL Server and is skipped when `MSSQL_SA_PASSWORD` is not set. I ran it against the loaded database and it passed.

I also ran the whole stack with `docker compose up` from empty volumes and drove it in a browser. A Coach could not drag or edit a board, and the API returned 403 when I tried. A Scout re-ranked a board by drag and drop and the move showed up in the history.

GitHub Actions runs the API tests on SQLite and on a SQL Server service container, the front-end typecheck, lint, tests and build, and the ETL tests. See `.github/workflows/ci.yml`.

## What I would add next

- College prospects with combine data, so draft boards hold real draft-eligible players.
- Routes run and alignment data from a charting source, so receiver boards can use yards per route run.
- Two seasons of history as model features, which needs 2022 data.
- Optimistic concurrency on boards, so two scouts moving players at the same time see a conflict instead of the last write winning.
- Report history, so an edited report keeps its earlier grades.
- A shared lockout store such as Redis, so the sign-in lockout holds across several API instances. Today it lives in one API process's memory.
