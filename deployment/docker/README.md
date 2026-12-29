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

- hostname-based root routing for CloudComAI and TextTora;
- the shared PHP API and MySQL health endpoint;
- protection of the backend configuration file.

Apache is exposed locally on port 8088. The test sends the real production hostnames in the HTTP Host header, so no Windows hosts-file changes are needed.

The database is initialized from `backend/database/fresh-install.sql` into a dedicated Docker volume. It is never connected to a hosted database. The local-only PHP configuration is supplied by `config.local.php`; it contains dummy credentials and must never be deployed.

## Manual inspection

To keep the containers running instead of using the automatic test script:

```bash
docker compose -f deployment/docker/docker-compose.yml up --build
```

Then inspect the two frontends with:

- `http://localhost:8088/` (send Host: www.cloudcomai.com)
- `http://localhost:8088/` (send Host: www.texttora.com)

The automated script performs these Host-header checks. To stop the manual environment:

```bash
docker compose -f deployment/docker/docker-compose.yml down
```

To also delete the disposable test database and built site volume:

```bash
docker compose -f deployment/docker/docker-compose.yml down -v
```

**Warning:** `down -v` permanently deletes only the local Docker test volumes. Never replace the database volume or config mount with production values.
