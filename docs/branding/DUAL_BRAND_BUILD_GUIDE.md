# Dual-brand build configuration

The shared repository defaults to CloudComAI. Select a brand explicitly for each independent artifact.

## Web

Build CloudComAI (default):

```sh
pnpm build:web
```

Build TextTora:

```sh
VITE_APP_BRAND=texttora pnpm build:web
```

The web build applies the selected brand's title, metadata, theme color, favicon, touch icon, and PWA manifest. Public assets are kept in separate brand directories. The current web deployment base is `/app/`; asset paths honor Vite's configured base path.

## Mobile

CloudComAI remains the default and keeps its existing Android package, iOS bundle identifier, and EAS project ID.

For TextTora, set all of the following before running Expo config/build commands:

- `CLOUDCOMAI_BRAND=texttora`
- `EXPO_PUBLIC_APP_BRAND=texttora`
- `TEXTTORA_ANDROID_PACKAGE` — final, separately registered Android application ID
- `TEXTTORA_IOS_BUNDLE_ID` — final, separately registered iOS bundle identifier
- `TEXTTORA_EAS_PROJECT_ID` — TextTora's own EAS project UUID

The TextTora native build intentionally fails if any separate identity value is missing. Do not copy CloudComAI's identifiers or EAS project ID into TextTora. Confirm final identifiers and store ownership before creating release builds.

## Deferred release inputs

The following are deliberately unset pending confirmation: TextTora app identifiers, EAS project ID, terms/privacy URLs, and final brand theme colors. Both brands use the single shared support-email setting; no separate TextTora support-email variable is required. Production domains are configured below. The brand registry must not be treated as proof that backend account/data isolation is implemented.

## Security boundary

A client build brand is presentation/build configuration only. It is not trusted authorization context. Backend brand resolution, brand-bound tokens/sessions, and database/query isolation must be implemented and security-tested before TextTora is used with real accounts or data.


## TextTora application activation gates

The shared web application now mounts the authenticated UI for either selected brand. Backend authorization remains the release gate: TextTora requests are rejected until the configured host and database brand registry both mark it enabled.

Before enabling TextTora, configure its production hostname in the backend brand host allowlist and CORS origins, set its brand-specific web return URL, register its own Google OAuth client/secret/redirect URI if Google Contacts is offered, and provide final legal URLs and confirm the shared support mailbox. Configure independent Android package, iOS bundle ID, EAS project ID, API base URL, and signing credentials before native builds. Do not reuse CloudComAI credentials or identifiers.


## TextTora production domain

Canonical public web/API origin: `https://www.texttora.com`.
Accepted apex alias: `https://texttora.com`. Configure DNS and HTTPS for both names; configure the hosting provider to redirect the apex web site to the canonical www host. Both hosts are accepted by backend brand resolution, and both HTTPS origins are allowed by CORS.

TextTora API base URL: `https://www.texttora.com/apiapp/api`.
Google OAuth callback (register this exact URI in the TextTora Google OAuth client): `https://www.texttora.com/apiapp/api/v1/integrations/google/callback`.
The backend example configuration keeps TextTora disabled. The live server configuration and database brand registry must be updated only during an approved release after domain, TLS, OAuth, email, legal and rollback checks.


## Shared GoDaddy deployment workflow

Use the existing **Deploy Brand to GoDaddy Production** workflow for both brands. Do not create separate brand workflows.

Select the brand explicitly at dispatch. The workflow resolves that brand's deployment settings, validates the configured HTTPS web/API domains against the selected brand, and rejects missing or cross-brand deployment directories. The shared database migration lock and migration history ensure pending schema migrations are applied once across both brands; deployment runs are serialized because both brands share the database.

CloudComAI retains its existing GitHub Actions variables and secrets:

- Variables: `GODADDY_WEB_DIR`, `GODADDY_API_DIR`, `GODADDY_WEB_BASE_PATH`, `PRODUCTION_WEB_URL`, `PRODUCTION_API_URL`.
- Secrets: `GODADDY_FTP_SERVER`, `GODADDY_FTP_USERNAME`, `GODADDY_FTP_PASSWORD`, `GODADDY_MIGRATION_TOKEN`.

TextTora requires its own deployment variables before the workflow can target it:

- `TEXTTORA_GODADDY_WEB_DIR`
- `TEXTTORA_GODADDY_API_DIR`
- `TEXTTORA_GODADDY_WEB_BASE_PATH`
- `TEXTTORA_PRODUCTION_WEB_URL` — canonical value: `https://www.texttora.com`
- `TEXTTORA_PRODUCTION_API_URL` — canonical value: `https://www.texttora.com/apiapp/api`

The current workflow uses the existing GoDaddy FTP credentials and migration token for the hosting account. Configure distinct web/API directories for each brand. The workflow never deploys based on an arbitrary URL: the selected brand determines the target, and domain validation confirms it. TextTora remains disabled in the backend until its independent release gates are approved.

A deployment of either brand does not activate the other brand. Production deployment and migration still require the workflow's explicit confirmation and database-readiness checks.


## Mobile CI build selection

Both **Build Brand Mobile Preview** and **Build Brand Mobile Production** ask for an explicit brand at workflow dispatch. The selected brand controls the Expo app identity, EAS project, and API base URL; these are not inferred from a global repository brand variable.

Configure these GitHub Actions variables:

- CloudComAI: existing `EXPO_PUBLIC_API_BASE_URL`, `CLOUDCOMAI_EAS_PROJECT_ID` (or legacy `EAS_PROJECT_ID`), and its Android/iOS identifiers.
- TextTora: `TEXTTORA_EXPO_PUBLIC_API_BASE_URL=https://www.texttora.com/apiapp/api`, `TEXTTORA_EAS_PROJECT_ID`, `TEXTTORA_ANDROID_PACKAGE`, and `TEXTTORA_IOS_BUNDLE_ID`.

The TextTora API URL and EAS project are intentionally not allowed to fall back to CloudComAI values. Preview builds accept the existing CloudComAI development API origin; production builds accept only the approved HTTPS production origins. Production native builds remain restricted to `main` and require the explicit `BUILD` confirmation. These workflow changes do not enable TextTora on the backend or perform a store submission.


## Domain-first web brand selection and public legal links

The web application is built once and selects its presentation brand at runtime from the request hostname. The hostname registry takes precedence over `VITE_APP_BRAND`; the build variable remains a fallback for localhost, preview hosts, and development. CloudComAI host entries include `cloudcomai.com`, `www.cloudcomai.com`, and the existing freedev development hosts. TextTora accepts `www.texttora.com` and `texttora.com`. Add future hostnames to the matching brand's `web.hosts` list rather than creating another workflow or build artifact.

Terms and Privacy links are generated from the active browser origin, so each brand uses the same paths on its own domain: `/#terms` and `/#privacy`. These are shareable client-side routes and reuse the current legal document content. The active brand name and configured support email are applied at render time. Both brands use the single shared `VITE_SUPPORT_EMAIL` setting; the requested domain selects the brand presentation, not a different support mailbox. Hash routes avoid requiring additional server rewrite rules.

Domain selection affects client presentation only. Backend host allowlisting and brand-bound authorization remain the security boundary; TextTora remains disabled until its separate activation approval.
