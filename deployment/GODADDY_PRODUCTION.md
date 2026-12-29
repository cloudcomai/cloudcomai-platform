# GoDaddy production deployment

CloudComAI and TextTora use one shared deployment workflow and one shared MySQL database. The workflow deploys only the explicitly selected brand's web/API directories. It serializes deployments globally because schema migrations are shared and must run once, not once per brand.

TextTora remains disabled in the backend until its independent release requirements are complete and activation is explicitly approved. Do not dispatch a TextTora production deployment before that approval.

## 1. Deployment workflow and safety gates

Use **Actions → Deploy Brand to GoDaddy Production → Run workflow**.

The workflow itself must be started from `main`; the `source_branch` input selects the code ref to deploy. It requires the explicit `DEPLOY` confirmation and `database_ready=YES`. It also requires the GitHub `production` environment.

Inputs:

| Input | Purpose |
| --- | --- |
| `brand` | Explicitly select `cloudcomai` or `texttora`. This selects the deployment URLs and directories. |
| `confirmation` | Must be `DEPLOY`; the default is `CANCEL`. |
| `source_branch` | Code branch or tag to deploy; defaults to `main`. |
| `deployment_mode` | `release` for normal deployments; `initial` only for the first-ever deployment after importing the consolidated fresh-install schema. |
| `migration_mode` | `auto` runs pending versioned migrations; `already_applied` skips that call only after all pending migrations were applied manually. |
| `database_ready` | Must be `YES` after the required database preparation. |

**Important:** `initial` is a database-installation mode, not a per-brand first-deployment mode. Both brands share the same database. Do not import `fresh-install.sql` or select `initial` merely because TextTora is being prepared. A normal brand release uses `release`.

For a normal `release`, the workflow creates two backups before migrations and application deployment: (1) an encrypted/checksum-verified snapshot of the shared MySQL database and (2) a compressed snapshot of the selected brand's existing `apiapp` backend directory. The workflow then deploys the backend and web application. If a later release step fails, it attempts to restore the shared database snapshot when automated migrations were attempted and the previous backend snapshot when backend deployment was attempted. **There is no web filesystem backup or automatic web rollback.** If web deployment partially succeeds and a later step fails, inspect the web deployment state and redeploy the intended web build manually if necessary. Review the Actions logs and verify both brands after any rollback. If migration automation is blocked by the hosting provider, follow the workflow's manual-migration instructions and rerun only after verifying every pending migration was applied.

## 2. GitHub configuration

Create a GitHub environment named `production` and enable approval protection where available. Keep production deployment approval enabled even while the products are pre-launch.

Keep these shared secrets:

- `GODADDY_FTP_SERVER`
- `GODADDY_FTP_USERNAME`
- `GODADDY_FTP_PASSWORD`
- `GODADDY_MIGRATION_TOKEN`

CloudComAI retains its existing repository variables:

- `GODADDY_WEB_DIR`
- `GODADDY_API_DIR`
- `GODADDY_WEB_BASE_PATH` (defaults to `/`)
- `PRODUCTION_WEB_URL`
- `PRODUCTION_API_URL`

TextTora requires its own variables before it can be selected:

- `TEXTTORA_GODADDY_WEB_DIR`
- `TEXTTORA_GODADDY_API_DIR`
- `TEXTTORA_GODADDY_WEB_BASE_PATH`
- `TEXTTORA_PRODUCTION_WEB_URL` — canonical value: `https://www.texttora.com`
- `TEXTTORA_PRODUCTION_API_URL` — canonical value: `https://www.texttora.com/apiapp/api`

Use distinct web and API directories for each brand. The API directory may be nested inside its own web root (for example, `/public_html/apiapp/` under `/public_html/`), but the web directory must not be nested inside the API directory. The workflow rejects missing, incorrectly nested, or cross-brand-overlapping targets and validates the URLs against the selected brand. Both brands currently use the same GoDaddy FTP credentials and migration token; no second deployment workflow is required.

The deployment lock is global across brands. Do not remove or narrow it: both deployments share the same database and migration history.

## 3. Server-side configuration

Create or preserve `/public_html/apiapp/config/config.php` using `backend/config/config.example.php` as the reference. Supply the actual GoDaddy MySQL hostname, database, user, and password. Keep this file server-managed; do not commit live credentials.

The application uses one MySQL database with strict `brand_id` partitioning. Configure each brand's own `app.brands[brand].web_url`, `app.brands[brand].base_url`, host allowlist, and other brand-specific settings. CloudComAI retains legacy top-level `app.web_url` and `app.base_url` fallbacks for compatibility; additional brands must not rely on those global values.

Both brands use the same shared support mailbox configured through `SUPPORT_EMAIL` (or the legacy shared `app.mail_from` fallback). The frontend build uses the corresponding shared `VITE_SUPPORT_EMAIL` value.

Google OAuth configuration is brand-specific under `google.brands`. CloudComAI may continue to use its legacy top-level OAuth values, but TextTora must have its own OAuth client and callback URI. See [Google Contacts setup](../backend/docs/GOOGLE_CONTACTS_SETUP.md).

The backend FTP deployment excludes `config/`, `storage/`, and `deploy-migrations/`. The primary server-side backend backup archives the complete `apiapp/` directory; its restore endpoint preserves the live `config/` directory but restores the other archived paths, including `storage/` and `deploy-migrations/`, from the snapshot. The FTP fallback backup excludes those three protected directories and therefore leaves them untouched during fallback restore. The web deployment excludes `apiapp/` and `.well-known/`. Production configuration remains server-managed. Keep the existing production `token_secret`; changing it invalidates tokens and prevents existing encrypted Google refresh tokens from being decrypted. Set `app.backup_encryption_key` to a randomly generated secret of at least 32 characters. It must be kept private and stable: the deployment workflow uses it to encrypt and authenticate shared-database snapshots and needs the same value to restore them. Do not reuse the migration token or commit this key.

## 4. Shared database preparation

The release backup endpoint requires HTTPS, the migration bearer token, POST, and a configured `app.backup_encryption_key`. PHP's sodium extension must be enabled. Backups are encrypted with authenticated secretstream encryption, stored outside the public web directory with restrictive file permissions, and verified by checksum and metadata before restore. Keep the encryption key backed up securely: losing it makes existing snapshots unrecoverable. The workflow retains the five newest database snapshots.

### First-ever installation only

1. Create the production MySQL database.
2. Import `backend/database/fresh-install.sql` once through phpMyAdmin.
3. Create the server-only `config.php` and verify its database credentials.
4. Run the workflow with `deployment_mode=initial` and `database_ready=YES`.

The initial mode assumes the consolidated schema has already been imported. It skips the release backup and versioned migration call. Never repeat this procedure to add another brand.

### Normal release for either brand

1. Verify a current database backup exists and the server config is correct.
2. Select `deployment_mode=release`.
3. Prefer `migration_mode=auto`; the shared migration history prevents already-applied migrations from running again.
4. Select `database_ready=YES` only after the backup/readiness checks are complete.

If migrations must be applied manually, first create and retain a separate pre-migration database backup, then apply all pending migrations in order and verify the shared migration history before selecting `migration_mode=already_applied`. In this mode, the workflow's own database snapshot is created after your manual migrations, and automatic database rollback is intentionally skipped. If a later deployment step fails, the workflow cannot automatically return the schema to its pre-migration state; restore the separately retained pre-migration snapshot manually if that recovery is required. Do not use this option to bypass a failed or unverified migration.

## 5. Brand domains and release readiness

CloudComAI production URLs remain the existing configured values, normally:

- Web: `https://www.cloudcomai.com`
- API: `https://www.cloudcomai.com/apiapp/api`

TextTora's selected canonical values are:

- Web: `https://www.texttora.com`
- Apex alias: `https://texttora.com`
- API: `https://www.texttora.com/apiapp/api`

Configure DNS, HTTPS, and the apex-to-www web redirect with the hosting/DNS provider. Repository configuration does not prove that DNS or TLS is live.

Before TextTora activation, separately verify its domain and TLS, host allowlist/CORS, OAuth client and callback, shared support mailbox delivery, legal content, separate deployment directories, and rollback readiness. TextTora must remain disabled in the backend until those checks and the activation approval are complete. Deploying files does not itself enable the brand.

## 6. Verify and rollback

The workflow checks the selected API health endpoint, Google callback endpoint, and selected web origin after deployment. The callback probe intentionally omits OAuth parameters and expects a safe invalid-response page; it does not authorize an account.

For a release failure, the workflow attempts to restore the encrypted shared-database snapshot (only after an automated migration attempt) and the previous backend filesystem backup (only after backend deployment was attempted). It does not back up or automatically restore web files. A rollback step can itself fail if FTP access or the hosting server is unavailable; inspect every rollback step and perform manual recovery if any one fails. The primary server-side backend restore preserves the current `config/` directory but restores other archived `apiapp/` content to its pre-deployment snapshot, including `storage/` and `deploy-migrations/`. Because the products are pre-launch, a shared maintenance-mode/drain mechanism is intentionally deferred; before end users are actively writing data, add a coordinated maintenance window and review the rollback policy so new uploads or writes are not overwritten by snapshot restoration.
