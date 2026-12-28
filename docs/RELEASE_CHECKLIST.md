# CloudComAI and TextTora release checklist

## Code and CI

- Confirm the release branch is based on the latest `main`.
- Review and merge approved PRs in dependency order.
- Confirm GitHub Actions passes JavaScript tests, API contract verification, web/mobile builds, PHP lint, database tests, and storage access tests.
- Confirm no production credentials, local `.env` files, or live `config.php` files are committed.
- Keep TextTora disabled until its activation gates and explicit release approval are complete.

## Brand and deployment target

- Select the intended brand explicitly; do not infer the target from a URL or build default.
- Verify the selected brand's canonical web/API URLs, host allowlist, CORS origins, and independent deployment directories.
- Confirm TextTora is not being deployed or enabled before domain/TLS, OAuth, support-email, legal, native identity, and rollback checks are approved.
- Use the single **Deploy Brand to GoDaddy Production** workflow. It must be dispatched from `main`; choose the approved source branch separately.
- For normal releases, select `deployment_mode=release`. The `initial` mode is only for the first-ever database installation and must not be repeated for a second brand.

## Shared database and backend

- Follow [the GoDaddy deployment guide](../deployment/GODADDY_PRODUCTION.md).
- Export and verify a current database backup before a normal release.
- Apply `backend/database/fresh-install.sql` once only for a new, empty shared database.
- Apply versioned migrations through the shared migration history once, not once per brand.
- Keep the production `token_secret` unchanged for an existing installation.
- Verify `/apiapp/api/v1/health` and the clean Google callback route for the selected brand.
- Confirm server-side `app.brands[brand]` URLs and host configuration are correct; both brands use the shared `SUPPORT_EMAIL`.
- Configure both notification Cron workers and inspect their first logs.

## Google OAuth

- Keep OAuth clients and redirect URIs separate per brand.
- Confirm each Google OAuth Web application uses its exact brand callback URI.
- Confirm the OAuth consent application is published and ready for public users.
- Test connect, callback, contact sync, and registered-user filtering within the selected brand.

## Mobile

- Dispatch **Build Brand Mobile Preview** with the intended brand and platform.
- Verify the selected EAS project, API base URL, Android package, and iOS bundle ID are brand-correct.
- Configure separate TextTora signing, Google services, push, and EAS credentials before any TextTora native release.
- Test registration, login, chats, attachments, contacts, and notification navigation on preview binaries.
- Dispatch **Build Brand Mobile Production** from `main` and enter `BUILD` only after preview verification.
- CloudComAI OTA updates may be published through **Publish CloudComAI Mobile Update**. TextTora OTA updates remain disabled until separately configured and approved.
- Build new native binaries after any native runtime/configuration change; do not assume an OTA update can deliver native changes.

## Launch and rollback

- Validate login, private/group chats, attachments, and notification inbox on web and mobile for the selected brand.
- Keep the database export, previous backend backup, and previous web build until verification completes.
- Confirm rollback artifacts are available and document the operator and time.
- Do not merge the dual-brand foundation PR or perform unapproved production deployments/migrations.
