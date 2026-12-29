#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_FILE="${ROOT_DIR}/deployment/docker/docker-compose.yml"
COMPOSE=(docker compose -f "${COMPOSE_FILE}")

cd "${ROOT_DIR}"

cleanup() {
  "${COMPOSE[@]}" down
}
trap cleanup EXIT

echo "Starting isolated CloudComAI/TextTora deployment simulation..."
"${COMPOSE[@]}" up -d --build

for attempt in $(seq 1 60); do
  if curl --silent --fail -H 'Host: www.cloudcomai.com' http://127.0.0.1:8088/ >/dev/null; then
    break
  fi
  if [ "${attempt}" -eq 60 ]; then
    "${COMPOSE[@]}" logs
    echo "Apache did not become ready in time." >&2
    exit 1
  fi
  sleep 2
done

check_brand() {
  local host="$1"
  local expected="$2"
  local response
  response="$(curl --silent --show-error --fail -H "Host: ${host}" http://127.0.0.1:8088/)"
  grep -Fq "${expected}" <<<"${response}" || {
    echo "Expected brand marker '${expected}' was not found for ${host}." >&2
    exit 1
  }
  echo "[PASS] ${host} serves ${expected}"
}

check_brand www.cloudcomai.com "CloudComAI"
check_brand www.texttora.com "TextTora"

api_response="$(curl --silent --show-error --fail -H 'Host: www.cloudcomai.com' http://127.0.0.1:8088/apiapp/api/health.php)"
grep -Fq '"status":"ok"' <<<"${api_response}"
echo "[PASS] Shared PHP API and MySQL health check"

for host in www.cloudcomai.com www.texttora.com; do
  status="$(curl --silent --output /dev/null --write-out '%{http_code}' -H "Host: ${host}" http://127.0.0.1:8088/apiapp/config/config.php)"
  test "${status}" = "403" || {
    echo "Expected protected config.php to return HTTP 403 for ${host}; got ${status}." >&2
    exit 1
  }
done
echo "[PASS] Shared backend config remains inaccessible over HTTP"

echo "Deployment simulation passed. The isolated Docker database and containers will now be stopped."
