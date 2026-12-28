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

The following are deliberately unset pending confirmation: production domains/host mapping, TextTora app identifiers, EAS project ID, support email, terms/privacy URLs, sender identities, and final brand theme colors. The brand registry must not be treated as proof that backend account/data isolation is implemented.

## Security boundary

A client build brand is presentation/build configuration only. It is not trusted authorization context. Backend brand resolution, brand-bound tokens/sessions, and database/query isolation must be implemented and security-tested before TextTora is used with real accounts or data.


## TextTora application activation gates

The shared web application now mounts the authenticated UI for either selected brand. Backend authorization remains the release gate: TextTora requests are rejected until the configured host and database brand registry both mark it enabled.

Before enabling TextTora, configure its production hostname in the backend brand host allowlist and CORS origins, set its brand-specific web return URL, register its own Google OAuth client/secret/redirect URI if Google Contacts is offered, and provide final legal/support URLs. Configure independent Android package, iOS bundle ID, EAS project ID, API base URL, and signing credentials before native builds. Do not reuse CloudComAI credentials or identifiers.


## TextTora production domain

Canonical public web/API origin: `https://www.texttora.com`.
Accepted apex alias: `https://texttora.com`. Configure DNS and HTTPS for both names; configure the hosting provider to redirect the apex web site to the canonical www host. Both hosts are accepted by backend brand resolution, and both HTTPS origins are allowed by CORS.

TextTora API base URL: `https://www.texttora.com/apiapp/api`.
Google OAuth callback (register this exact URI in the TextTora Google OAuth client): `https://www.texttora.com/apiapp/api/v1/integrations/google/callback`.
The backend example configuration keeps TextTora disabled. The live server configuration and database brand registry must be updated only during an approved release after domain, TLS, OAuth, email, legal and rollback checks.
