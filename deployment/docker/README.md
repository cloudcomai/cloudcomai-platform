# Local Docker deployment simulation

This environment simulates the PR's GoDaddy directory layout without connecting to GoDaddy or using production credentials/data.

## Prerequisites

- Docker Desktop running
- Docker Compose v2
- Git checkout of this PR branch

## Run

From the repository root:

```bash
bash deployment/docker/test-deployment.sh
```

The script builds both brand frontends, starts Apache/PHP 8.3 and an isolated MySQL 8.0 database, then checks:

- the production hostname-aware root `.htaccess` for CloudComAI and TextTora;
- the SPA fallback for a client-side route on both brands;
- the shared PHP API and MySQL health endpoint for both hostnames;
- protection of the backend configuration file.

Apache is exposed locally on port 8088. The test sends the production hostnames in the HTTP `Host` header, so no Windows hosts-file changes are needed.

The database is initialized from `backend/database/fresh-install.sql` into a dedicated Docker volume. It is never connected to a hosted database. The local-only PHP configuration is supplied by `config.local.php`; it contains dummy credentials and must never be deployed.

Both frontend builds deliberately use the reserved `api.test.invalid` API hostname. This prevents a locally opened frontend from accidentally sending requests to either production API. The API is tested separately using local HTTP requests.

## Manual inspection

To keep the containers running instead of using the automatic test script:

```bash
docker compose -f deployment/docker/docker-compose.yml up --build
```

The local HTTP endpoint is `http://localhost:8088/`. To verify which brand Apache serves, send the relevant Host header:

```bash
curl -H "Host: www.cloudcomai.com" http://localhost:8088/
curl -H "Host: www.texttora.com" http://localhost:8088/
```

To stop the manual environment:

```bash
docker compose -f deployment/docker/docker-compose.yml down
```

To also delete the disposable test database and built site volume:

```bash
docker compose -f deployment/docker/docker-compose.yml down -v
```

**Warning:** `down -v` permanently deletes only the local Docker test volumes. Never replace the database volume or config mount with production values.
