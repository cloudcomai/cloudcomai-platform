# Google Contacts integration (CloudComAI and TextTora)

The shared application supports Google Contacts synchronization. It requests Contacts and basic account identity scopes only; Gmail access is not requested.

OAuth clients are configured per brand. CloudComAI can retain its legacy top-level OAuth settings for compatibility, but the recommended configuration is `google.brands`. TextTora must use its own Google OAuth Web application client, secret, and redirect URI; it must never inherit CloudComAI credentials.

## 1. Configure OAuth

In the server-only `config/config.php`, configure each brand independently:

```php
'google' => [
    'brands' => [
        'cloudcomai' => [
            'client_id' => 'CLOUDCOMAI_GOOGLE_CLIENT_ID',
            'client_secret' => 'CLOUDCOMAI_GOOGLE_CLIENT_SECRET',
            'redirect_uri' => 'https://www.cloudcomai.com/apiapp/api/v1/integrations/google/callback',
        ],
        'texttora' => [
            'client_id' => '774204333970-vrocmagll1ffn00bcu86stde42l024me.apps.googleusercontent.com',
            // google_config() reads this value from TEXTTORA_GOOGLE_CLIENT_SECRET at runtime.
            'client_secret' => '',
            'redirect_uri' => 'https://www.texttora.com/apiapp/api/v1/integrations/google/callback',
        ],
    ],
],
```

Use only the credentials for the brand whose OAuth client is being configured. Register the exact matching redirect URI in that Google Cloud OAuth Web application. TextTora's backend and database activation are prepared by the brand configuration and migration in this release; production activation still requires the server configuration and approved deployment.

The OAuth request uses:

- `https://www.googleapis.com/auth/contacts.readonly`
- `https://www.googleapis.com/auth/userinfo.email`

No Gmail scope is requested. Keep OAuth client secrets out of source control, frontend/mobile code, and repository variables. Configure the TextTora secret as the server environment variable `TEXTTORA_GOOGLE_CLIENT_SECRET`; the backend reads it at runtime. The Google Cloud project ID is `texttora` and is project metadata, not a secret.

The TextTora web/API base URLs may use HTTP while SSL is deferred. The registered Google OAuth callback remains HTTPS in this configuration; the callback flow cannot be exercised on the TextTora domain until SSL is enabled.

## 2. API endpoints

The API base is brand-specific. The routes below are relative to `/apiapp/api`:

| Endpoint | Method | Authentication | Purpose |
| --- | --- | --- | --- |
| `/v1/integrations/google/connect` | GET | Bearer token | Starts OAuth and returns an authorization URL. |
| `/v1/integrations/google/callback` | GET | None | Handles Google's redirect and completes the OAuth exchange. |
| `/v1/integrations/google/status` | GET | Bearer token | Returns connection state, Google email, last sync time, and local contact count. |
| `/v1/integrations/google/sync` | POST | Bearer token | Runs manual or incremental synchronization. |
| `/v1/integrations/google/contacts` | GET | Bearer token | Reads locally synchronized contacts. |

The callback is unauthenticated because Google redirects the browser to it. The OAuth state is short-lived, single-use, and bound to the initiating brand/account context. All authenticated endpoints require a token issued for the same brand.

The separate `GET /v1/contacts` directory is narrower: it returns only synchronized contacts whose normalized email address or phone number matches an active, registered account in the same brand. Unregistered, suspended/deleted, duplicate, ambiguous, and self-account matches are excluded.

## 3. Database

The shared database migrations create:

- `google_oauth_states` — short-lived, single-use OAuth state values.
- `google_accounts` — connected Google accounts and encrypted refresh tokens.
- `google_contacts` — locally synchronized contacts.

These tables are brand-scoped. Apply database migrations through the shared migration process once; do not run a separate migration set for each brand.

## 4. Frontend flow

1. Call `GET /v1/integrations/google/connect` using the active brand's API base URL and Bearer token.
2. Open the returned `authorization_url`.
3. The user signs in to the Google account and grants Contacts permission.
4. Google redirects to the active brand's configured callback URI.
5. The callback exchanges the authorization code, stores the encrypted refresh token, and performs the initial contacts synchronization.
6. The frontend can call the status and contacts endpoints.
7. Later sync requests use the stored People API sync token when available. If Google returns an expired-token response, the backend safely rebuilds the local contact set and obtains a new sync token.

Deleted Google contacts are processed during synchronization so they can be marked deleted locally. A successful OAuth callback does not imply that contacts from one brand are visible to the other; account and contact data remain brand-isolated.
