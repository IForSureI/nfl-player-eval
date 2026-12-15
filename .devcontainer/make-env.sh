#!/usr/bin/env bash
# Writes .env with fresh random secrets for this Codespace only. .env is git-ignored and never leaves the Codespace.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -f .env ]; then
  echo ".env already exists, keeping it."
else
  pw() { echo "Pw1!$(openssl rand -hex 12)"; }
  cp .env.example .env
  sed -i "s|^MSSQL_SA_PASSWORD=.*|MSSQL_SA_PASSWORD=$(pw)|; s|^APP_DB_PASSWORD=.*|APP_DB_PASSWORD=$(pw)|" .env
  sed -i "s|^JWT_SIGNING_KEY=.*|JWT_SIGNING_KEY=$(openssl rand -base64 48 | tr -d '\n')|" .env
  for role in ADMIN SCOUT ANALYST COACH; do sed -i "s|^SEED_${role}_PASSWORD=.*|SEED_${role}_PASSWORD=$(pw)|" .env; done
fi
echo
echo "Sign-in users for this Codespace (username: password):"
for role in admin scout analyst coach; do
  echo "  $role: $(grep "^SEED_${role^^}_PASSWORD=" .env | cut -d= -f2)"
done
echo "Run 'bash .devcontainer/make-env.sh' again any time to see them."
echo "The app opens on port 8080 once the data has loaded (a few minutes on the first start)."
