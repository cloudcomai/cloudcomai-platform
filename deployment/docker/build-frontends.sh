#!/usr/bin/env bash
set -euo pipefail

cd /workspace
corepack enable
pnpm install --frozen-lockfile

mkdir -p /site/cloudcomai /site/texttora

# Deliberately use the reserved .invalid domain so local builds can never call production APIs.
echo "Building CloudComAI frontend..."
VITE_APP_BRAND=cloudcomai \
VITE_API_BASE_URL=https://api.test.invalid/apiapp/api \
  pnpm --filter @cloudcomai/web exec vite build --base=/
cp -a apps/web/dist/. /site/cloudcomai/

echo "Building TextTora frontend..."
VITE_APP_BRAND=texttora \
VITE_API_BASE_URL=https://api.test.invalid/apiapp/api \
  pnpm --filter @cloudcomai/web exec vite build --base=/
cp -a apps/web/dist/. /site/texttora/

test -s /site/cloudcomai/index.html
test -s /site/texttora/index.html
echo "Both brand frontends built successfully."
