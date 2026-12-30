# GoDaddy production deployment

CloudComAI and TextTora use two independent React frontend build directories, one shared PHP backend directory, one shared MySQL database, and one common Apache rewrite file at the hosting document root.

## 1. Required GoDaddy directory and domain layout

Both `www.cloudcomai.com` and `www.texttora.com` must use **`/public_html/` as their document root**. The common root `.htaccess` selects the frontend from the request hostname.

```text
/public_html/
├── .htaccess                 # Common hostname-aware rewrite rules
├── cloudcomai/               # CloudComAI React production build
│   ├── index.html
│   └── assets/
├── texttora/                 # TextTora React production build
│   ├── index.html
│   └── assets/
└── apiapp/                   # One shared PHP backend
    ├── api/
    ├── config/
    │   └── config.php        # Server-managed; never deployed from Git
    ├── storage/              # Shared root with brand-specific namespaces
    └── deploy-migrations/
```

The frontend directories are siblings of `apiapp/`; neither brand gets a second backend. The backend's public URL path remains `/apiapp/api` on both domains.

For GoDaddy Web Hosting (cPanel), open **cPanel Admin → Domains**. When adding TextTora as a shared-root alias, choose **Create a New Domain**, enter `texttora.com`, and select **Share document root** so it uses the primary `/public_html/` directory. GoDaddy's instructions: [Add Alias Domains](https://www.godaddy.com/en-in/help/add-alias-domains-to-my-web-hosting-cpanel-16150). If TextTora is already listed as an addon domain with a separate document root, check **Domains → Manage** and change its document root to `/public_html/` if the account permits it: [Change an addon domain document root](https://www.godaddy.com/help/change-my-addon-domain-or-subdomain-root-folder-for-web-hosting-cpanel-16170). Keep the physical `/public_html/texttora/` folder; only the domain's document-root mapping changes.

**Domain document-root requirement:** Configure TextTora as an alias/parked domain or another GoDaddy-supported domain mapping that shares `/public_html/`. Do not configure its document root as `/public_html/texttora/`—that folder is the frontend's physical storage directory, not the domain document root. If the GoDaddy plan does not allow both domains to share `/public_html/`, stop before deployment and confirm a supported shared-document-root option with GoDaddy. Do not rely on a rewrite rule to access a sibling directory outside a domain's document root.


Before the first cutover, download and retain the current `/public_html/.htaccess`. If it contains GoDaddy/PHP handler directives, security headers, redirects, or other hosting-specific rules, merge those required directives into `deployment/godaddy-root.htaccess` before deploying it; do not blindly discard hosting rules. The workflow replaces the root `.htaccess` with the repository-managed common file.

The common rewrite file is maintained in the repository at `deployment/godaddy-root.htaccess` and uploaded as `/public_html/.htaccess`. It leaves `/apiapp/` and `/.well-known/` requests alone, maps CloudComAI hostnames to `/cloudcomai/`, and maps TextTora hostnames to `/texttora/`. It serves each brand's `index.html` for client-side routes.

## 2. GoDaddy preparation and cutover order

1. Keep the existing `/public_html/apiapp/` backend and its live `config/`, `storage/`, and `deploy-migrations/` directories.
2. Confirm `/public_html/apiapp/` is the existing live backend with its server-managed `config.php`, `.htaccess`, storage, and migration directories. The FTP frontend uploads create missing `/public_html/cloudcomai/` and/or `/public_html/texttora/` directories as they upload files; no manual empty frontend folders are required. The shared API directory is not bootstrapped as a new empty directory because release backup and health checks must reach the existing live backend.
3. Configure both domains to share `/public_html/` as their document root. Keep the TextTora apex-to-`www` redirect in the GoDaddy domain settings if already configured.
4. Confirm that `www.cloudcomai.com/apiapp/api` still reaches the existing backend.
5. Configure the GitHub variables and secrets in section 3.
6. For a coordinated release, choose `brand=both`. The workflow builds CloudComAI and TextTora separately, uploads them to `/public_html/cloudcomai/` and `/public_html/texttora/`, deploys the shared backend once, and updates the common root rewrite once. It also runs shared backup and migration operations only once.
7. Alternatively, choose `cloudcomai` or `texttora` for a single-frontend release. Each run still deploys the shared backend once and refreshes the common root rewrite.
8. Verify both websites and both API hostnames after a `both` deployment. Do not enable TextTora until its separate release checks and activation approval are complete.

For the first root-rewrite cutover, the CloudComAI frontend must be included in the deployment so its complete build exists in `/public_html/cloudcomai/` before the common routing file is installed. The `both` option satisfies this and prepares both frontend directories in the same run.

## 3. GitHub Actions configuration

Use the existing **Deploy Brand to GoDaddy Production** workflow and the GitHub `production` environment. Keep the environment approval protection enabled.

### Repository/environment variables

| Variable | Value |
| --- | --- |
| `GODADDY_COMMON_ROOT_DIR` | `/public_html/` |
| `GODADDY_WEB_DIR` | `/public_html/cloudcomai/` |
| `GODADDY_API_DIR` | `/public_html/apiapp/` |
| `GODADDY_WEB_BASE_PATH` | `/` |
| `PRODUCTION_WEB_URL` | `https://www.cloudcomai.com` |
| `PRODUCTION_API_URL` | `https://www.cloudcomai.com/apiapp/api` |
| `TEXTTORA_GODADDY_WEB_DIR` | `/public_html/texttora/` |
| `TEXTTORA_GODADDY_API_DIR` | `/public_html/apiapp/` |
| `TEXTTORA_GODADDY_WEB_BASE_PATH` | `/` |
| `TEXTTORA_PRODUCTION_WEB_URL` | `http://www.texttora.com` |
| `TEXTTORA_PRODUCTION_API_URL` | `http://www.texttora.com/apiapp/api` |

The two API directory variables intentionally have the **same exact value**. The workflow validates that both brands use the shared `/public_html/apiapp/` directory and that their frontend directories remain separate.

TextTora uses HTTP temporarily because SSL is deferred. The workflow uses the CloudComAI HTTPS API URL (`PRODUCTION_API_URL`) for shared backup and migration operations, while checking TextTora's own API health endpoint through its selected TextTora URL. This keeps deployment administration on HTTPS without changing TextTora's requested public API URL.

### Shared secrets

Reuse the existing secrets; do not create duplicate TextTora FTP credentials:

- `GODADDY_FTP_SERVER`
- `GODADDY_FTP_USERNAME`
- `GODADDY_FTP_PASSWORD`
- `GODADDY_MIGRATION_TOKEN`

## 4. Common hosting configuration and application config

- `/public_html/.htaccess` is shared and managed by the deployment workflow. Do not maintain separate root rewrite files per brand.
- `/public_html/apiapp/config/config.php` is the single server-managed PHP configuration. Create it from `backend/config/config.example.php`, supply the real GoDaddy MySQL credentials, and configure both brand entries and host allowlists.
- Keep the database credentials, token secrets, OAuth client secrets, and backup encryption key out of the public web root and out of frontend builds. Do not create a public `/public_html/.env`.
- Frontend `VITE_*` values are build-time values supplied by GitHub Actions. The workflow builds each selected brand with its own `VITE_APP_BRAND` and API URL; both builds use Vite base `/`. For `brand=both`, the two builds are staged separately before either is uploaded.
- Configure both HTTP and HTTPS TextTora origins while SSL is deferred and retain the existing CloudComAI origins. Remove the temporary HTTP TextTora origins after HTTPS cutover.
- Keep Google OAuth credentials brand-specific. TextTora must never inherit CloudComAI's OAuth client secret.
- Keep the existing production `token_secret` stable. If `app.backup_encryption_key` is configured with a valid random value of at least 32 characters, database snapshots are encrypted with PHP Sodium. If it is empty or absent, deployment snapshots are stored unencrypted but remain compressed, checksum-verified, and protected outside the public document root with restrictive file permissions. A non-empty invalid/placeholder key fails the backup; it never silently falls back to plaintext. Treat unencrypted snapshots as highly sensitive and restrict host-level access.
- Backend FTP deployment excludes `config/`, `storage/`, and `deploy-migrations/`. Frontend deployment excludes `.htaccess`, `apiapp/`, and `.well-known/`. The common root rewrite is deployed separately to `/public_html/`.

## 5. Shared database and deployment behavior

Both brands use the same MySQL database and migration history. Import `backend/database/fresh-install.sql` only for the first-ever installation of the shared application. Do not import it again for TextTora.

For a normal deployment:

1. Select `deployment_mode=release`.
2. Prefer `migration_mode=auto`.
3. Select `database_ready=YES` only after confirming a current backup/readiness.
4. Choose `brand=cloudcomai`, `brand=texttora`, or `brand=both`.

The workflow serializes all deployments globally. Every release backs up the shared database and backend once, applies pending migrations once using the common migration history, and deploys the shared PHP backend once. The `both` option builds and uploads each frontend to its own directory, then refreshes the common root rewrite once. A single-brand release uploads only that brand's frontend but still uses the same shared backend and database.

Use `deployment_mode=initial` only for the first-ever shared database installation after importing the consolidated fresh-install schema. Never use it merely because TextTora is being deployed.

The backup endpoint requires HTTPS and the configured migration token. PHP sodium must be enabled. The workflow verifies the shared database snapshot before continuing. Snapshots are encrypted when a valid `app.backup_encryption_key` is configured; if the key is absent, a compressed unencrypted snapshot is permitted and is stored outside the public document root with restrictive permissions. A configured but invalid key or unavailable Sodium extension fails closed; Sodium is not required when the key is absent. If automated migration is blocked by the hosting provider, follow the workflow's manual-migration instructions and verify all pending migrations before selecting `migration_mode=already_applied`.

The workflow does not back up or automatically restore frontend files. If a frontend upload fails, inspect its FTP deployment state and redeploy the intended build. Backend/database rollback behavior is described in the workflow logs; review every rollback step.

## 6. Production verification

After the CloudComAI cutover, verify:

- `https://www.cloudcomai.com` serves the CloudComAI frontend from `/public_html/cloudcomai/`.
- `https://www.cloudcomai.com/apiapp/api` reaches the existing shared backend.
- CloudComAI login, registration, media, and core chat behavior remain operational.

After TextTora deployment, verify:

- `http://www.texttora.com` serves TextTora from `/public_html/texttora/`.
- `http://www.texttora.com/apiapp/api` reaches the same physical backend.
- Both domains load their own JavaScript, CSS, favicon, manifest, and other assets from the domain root (for example, `/assets/...`, not `/texttora/assets/...`).
- Authentication and account uniqueness are brand-scoped.
- Cross-brand access to accounts, chats, media, groups, contacts, notifications, search, exports, and background jobs is denied.
- Shared cron jobs and storage preserve brand isolation.

Once SSL is installed for TextTora, update its website/API URLs and allowed origins to HTTPS, update the GitHub TextTora URL variables, and verify redirects and OAuth callback URLs. Do not change the shared directory layout.


## 7. Apache `.htaccess` responsibilities and rule reference

There are two intentionally separate Apache configuration files. Keep their responsibilities separate: the document-root file selects the frontend by hostname, while the backend file protects PHP backend resources.

### 7.1 Shared document-root file: `/public_html/.htaccess`

Source of truth: `deployment/godaddy-root.htaccess`. The deployment workflow publishes this file to the shared document root.

| Rule / behavior | Purpose |
| --- | --- |
| `Options -MultiViews` | Prevent Apache content negotiation from unexpectedly matching frontend routes to similarly named files. |
| `RewriteEngine On` | Enables the hostname-aware rewrite rules. |
| `^apiapp(?:/|$)` with `[END]` | Excludes the complete shared `/apiapp/` path from frontend rewrites. Requests continue to the existing PHP backend and its own `.htaccess`. |
| `^\\.well-known(?:/|$)` with `[END]` | Leaves certificate-validation and other well-known paths available at the document root. |
| CloudComAI host condition | Matches `cloudcomai.com`, `www.cloudcomai.com`, and the configured `app.cloudcomai.com` hostname. |
| TextTora host condition | Matches `texttora.com` and `www.texttora.com`. |
| Physical-file/directory checks | Existing files and directories are internally mapped into the matching brand directory, preserving asset paths at the domain root. |
| SPA fallback | Requests that are not existing files/directories are internally served from that brand's `index.html`, allowing React client-side routes to work on refresh. |
| Final forbidden rule | Rejects unexpected hostnames rather than serving either brand's frontend by default. |

The rules are internal rewrites; they do not redirect the browser to `/cloudcomai/` or `/texttora/`. For example, a browser request to `https://www.cloudcomai.com/assets/app.js` remains on that URL while Apache serves the file from `/public_html/cloudcomai/assets/app.js`.

The root file must not contain brand-specific API rewrites. Both domains use the same public API path, `/apiapp/api`, and the same physical backend directory. The root exclusion must therefore remain before the frontend rules.

**HTTP/HTTPS behavior:** Hostname routing is independent of `%{HTTPS}`; it does not force an HTTP-to-HTTPS redirect. This is intentional while TextTora SSL is deferred. CloudComAI continues using HTTPS, and TextTora temporarily uses its approved HTTP website/API URLs. Once TextTora SSL is installed, update application URLs/origins and GitHub variables as described above; add an HTTPS redirect only as a separately tested hosting change.

**Legacy path:** The old root rule excluded `/appapi`. The agreed production API path is now `/apiapp`. Do not keep or add an `/appapi` exception unless a separately verified legacy endpoint still requires it. Confirm callers and integrations before retiring any legacy path.

### 7.2 Shared backend file: `/public_html/apiapp/.htaccess`

This file already exists on the GoDaddy host and is server-managed. Preserve it during deployments; do not replace it with the root rewrite file or copy brand-specific frontend rules into it.

| Existing directive / rule | Security or operational purpose |
| --- | --- |
| `Options -Indexes` | Disables directory listings. |
| `LimitRequestBody 73400320` | Sets the request-body limit to 73,400,320 bytes (70 MiB) to accommodate large chat attachment batches plus multipart overhead. |
| `RewriteEngine On` | Enables backend path protection rules. |
| Block `storage`, `config`, `database`, `sql`, `lib`, `tests`, and `cron` | Denies direct web access to sensitive backend directories. |
| Block `uploads/creator-clicks` | Prevents direct access to private Creator Clicks media; media must be delivered through the authenticated API/audience check. |
| Block `cron_cleanup.php`, `error_log`, and `cron_debug.log` | Prevents direct access to sensitive maintenance endpoints and logs. |
| `X-Content-Type-Options: nosniff` | Prevents browsers from MIME-sniffing responses. |
| `Referrer-Policy: strict-origin-when-cross-origin` | Limits referrer information sent to other origins. |
| `X-Frame-Options: DENY` | Prevents the backend responses from being embedded in frames. |
| `FilesMatch` for `config.php` and `config.example.php` | Denies direct HTTP access to configuration files. |

The backend file's current directives are preserved as-is for the dual-brand rollout. Both brands inherit the same backend protections because both requests reach the same `/public_html/apiapp/` directory. Brand authorization and data isolation remain enforced by the PHP application and its server-side brand resolution; Apache path protection is not a substitute for application-level authorization.

### 7.3 Required deployment and verification checks

Before the first root rewrite cutover:

1. Download a backup of the live `/public_html/.htaccess`.
2. Confirm the complete CloudComAI production build is present in `/public_html/cloudcomai/` before enabling the new root rewrite.
3. Confirm the existing `/public_html/apiapp/.htaccess` and `/public_html/apiapp/config/config.php` remain in place.
4. Deploy CloudComAI first, then install the common root rewrite, and verify CloudComAI before deploying TextTora.
5. Deploy TextTora only after its separate release/activation approval.

After cutover, test all of the following:

- CloudComAI homepage, a client-side route refresh, and static assets.
- TextTora homepage, a client-side route refresh, and static assets over HTTP while SSL is pending.
- `/apiapp/api` on both hostnames; both must reach the same backend.
- A harmless backend health/API request and the normal authenticated API flows.
- Direct requests to protected backend paths/files are denied.
- `/.well-known/` remains reachable for its intended validation use.
- An unrecognized hostname does not receive either brand's frontend.

If a cutover causes unexpected behavior, restore the backed-up root `.htaccess` to return to the previous root routing while investigating. Do not delete, overwrite, or relax the backend `apiapp/.htaccess` protections as a troubleshooting shortcut. Re-test both brands and the shared API after any routing change.
