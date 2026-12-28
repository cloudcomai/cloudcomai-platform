# CloudComAI Dev environment — InfinityFree

This document describes the dedicated Dev account. It is not a Production or Staging configuration.

## Confirmed Dev account

| Setting | Value |
| --- | --- |
| Web URL | https://cloudcomai-dev.freedev.app |
| Protocol | HTTPS (HTTP is upgraded by browser HSTS) |
| Web root | /htdocs/ |
| Suggested API directory | /htdocs/apiapp/ |
| PHP | 8.4 |
| MySQL host | sql310.infinityfree.com |
| MySQL database | if0_43793426_clouldcomai_dev |
| Disk | 5 GB |
| Bandwidth | Unlimited |
| Inodes | 80,000 |
| Daily hits | 50,000 |
| Cron Jobs | Not available |
| Email | Not required for Dev |

The MySQL server version check is deferred.

## PHP capabilities verified

- cURL, fsockopen, mysqli, pdo_mysql, json, mbstring, openssl, fileinfo and GD are enabled.
- Mod_rewrite and .htaccess are enabled.
- Safe mode and register_globals are off.
- ImageMagick is unavailable.
- PHP limits: 20 MB per uploaded file, 30 MB POST body, 20 simultaneous files, 512 MB memory and 60 seconds execution time.

The effective Dev upload limits must not exceed 20 MB per file or 30 MB per request. The application documents larger generic attachment limits; Dev acceptance tests must use the lower hosting limits.

## Brand and environment policy

- Default and only enabled Dev brand: cloudcomai.
- TextTora stays disabled.
- Brand selection is resolved by the server from the configured request hostname. Client-supplied brand IDs/headers are not authoritative.
- Dev uses its own database and runtime config. Never reuse Production credentials, tokens, OAuth secrets, storage or database.
- Use synthetic/test data only. Do not import real customer or Production data into this Dev account.
- Email delivery is not part of Dev acceptance. MFA/OTP delivery remains disabled until a Dev-safe test transport is configured.

## Runtime configuration

1. Deploy the PHP application into /htdocs/apiapp/.
2. Copy backend/config/config.infinityfree-dev.example.php to the server-side config/config.php.
3. Replace the database username/password and generate unique Dev-only token and backup-encryption secrets.
4. Keep config.php, uploads, backups and runtime state out of Git and out of public static paths.
5. Confirm backend storage paths and directory permissions before enabling upload tests.
6. Never copy Production config.php or Production credentials.

The sample configuration is a template only. Populate it on the server; never commit credentials.

## Fresh database initialization

The Dev database is currently empty (zero tables).

After the multi-brand schema PR is merged and the selected deployment source contains the matching schema, import backend/database/fresh-install.sql once into the empty Dev database using phpMyAdmin. This is a fresh-install script: never import it into an existing database. Confirm it creates the brands table, CloudComAI is enabled, and TextTora is disabled.

Do not apply migrations from a different code revision than the deployed backend. Do not run Production migration or backup workflows against this database.

## Deployment workflow

Use .github/workflows/deploy-infinityfree-dev.yml.

Required GitHub Actions secrets:
- INFINITYFREE_DEV_FTP_SERVER
- INFINITYFREE_DEV_FTP_USERNAME
- INFINITYFREE_DEV_FTP_PASSWORD

Optional GitHub Actions variables:
- INFINITYFREE_DEV_WEB_DIR (default /htdocs/)
- INFINITYFREE_DEV_API_DIR (default /htdocs/apiapp/)
- INFINITYFREE_DEV_WEB_URL (default https://cloudcomai-dev.freedev.app)
- INFINITYFREE_DEV_API_URL (default https://cloudcomai-dev.freedev.app/apiapp/api)

The workflow must be run from main, requires the explicit DEPLOY_DEV choice, and validates the Dev destination. It deploys the selected source branch to the Dev FTP account only. It does not run SQL migrations, create/overwrite config.php, delete remote files, or access Production secrets.

## Local development

Copy apps/web/.env.example to apps/web/.env and set:

```dotenv
VITE_APP_BRAND=cloudcomai
VITE_API_BASE_URL=https://cloudcomai-dev.freedev.app/apiapp/api
VITE_MESSAGE_POLL_INTERVAL_MS=3000
```

Do not commit .env files containing credentials. For mobile builds, set EXPO_PUBLIC_APP_BRAND=cloudcomai and use the Dev API URL through the mobile app's supported API configuration. Verify exact Expo variable names against the merged multi-brand implementation before producing a build.

## Verification checklist

- [ ] PHP health endpoint responds over HTTPS.
- [ ] Web app calls only the Dev API URL.
- [ ] API CORS allowlist contains the Dev web origin.
- [ ] Backend connects to the Dev MySQL database.
- [ ] Fresh-install schema matches the deployed source revision.
- [ ] CloudComAI is enabled and TextTora remains disabled.
- [ ] Registration, login, sessions and basic messaging work with synthetic test accounts.
- [ ] Upload tests stay within 20 MB/file and 30 MB/request.
- [ ] No email, SMS, Production API, Production database or Production secrets are used.
- [ ] Temporary diagnostic files are removed after checks.

## Known constraints and pending checks

- Cron Jobs are unavailable; scheduled cleanup/queue processing cannot be assumed to run.
- MySQL server version check is deferred.
- Email is intentionally skipped.
- PHP execution and upload tests are treated as working for planning purposes at the user's direction.
- Provider confirmation for the intended application/API/database workload is being sought in parallel. This does not block preparing code, local validation or synthetic Dev test fixtures.
