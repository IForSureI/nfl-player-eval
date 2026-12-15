# Hosting the full app on a server

Nothing runs this way now. The public ways to use the app are the static demo on GitHub Pages and the Codespaces button in the README. This page records how the full app ran on Azure for a test in December 2026 (then taken down), in case it ever needs a permanent home. A server and database that run all day cost money and need upkeep, so do this only when people need to write reports and edit boards together.

## What runs where

| Piece | Azure service | Notes |
|---|---|---|
| API and React app | App Service (Linux, Free F1), .NET 10 | One server. The API hosts the React build from `wwwroot` (`Web__ServeSpa=true`) and sends the same security headers and Content Security Policy as the nginx config. |
| Database | Azure SQL Database (Basic, about $5 a month) | Loaded by the same ETL as the Docker stack. All 29 reconciliation checks passed. |
| ETL | Azure Container Instances, run once and deleted | Runs `python -m player_eval_etl run` against the Azure database, then the container is removed. |

## Security

- **Guest access is read-only.** `POST /api/auth/guest` signs a visitor in as the demo Coach, a role that can read every page and change nothing. The endpoint is off unless `Guest__Enabled=true`. Tests cover both: guests can read, and they get 403 on writes and on user admin.
- **No public accounts.** Only the Coach user is seeded, with a random password nobody holds. There is no sign-up. Scout, Analyst and Admin users are not created on the public server.
- **Database firewall.** Only the App Service's outbound addresses can connect. The ETL's address was allowed for the one load and then removed. The API uses the least-privilege `player_eval_app` login (SELECT, plus writes only on the tables users edit).
- **Secrets** live in App Service settings, never in the repo: the connection string, the JWT signing key and the seed password.
- HTTPS only, TLS 1.2 minimum, FTP off. Sign-in throttling and lockout from the main app stay on.

## App settings

| Setting | Value |
|---|---|
| `ConnectionStrings__PlayerEval` | Azure SQL connection string for `player_eval_app` (`Encrypt=True`) |
| `Jwt__SigningKey` | Random, 64+ characters |
| `SEED_COACH_PASSWORD` | Random. Creates the Coach user that guests use. |
| `Guest__Enabled` | `true` |
| `Web__ServeSpa` | `true` |
| `Auth__LoginAttemptsPerMinute` | `30` |

## Deploy

```bash
# Front end with the guest button, then the API with the front end inside it
cd web && VITE_GUEST=true npm run build -- --outDir ../api-publish-spa
cd ../api && dotnet publish src/PlayerEval.Api -c Release -o ../publish
cp -r ../api-publish-spa ../publish/wwwroot
cd ../publish && zip -qr ../app.zip .
az webapp deploy -g <resource-group> -n <app-name> --src-path ../app.zip --type zip
```

To refresh the data, run the ETL container again with the database admin settings. Allow its outbound address in the SQL firewall for the run, then remove the rule.
