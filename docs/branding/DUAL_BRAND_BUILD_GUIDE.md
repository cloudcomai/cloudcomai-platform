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
