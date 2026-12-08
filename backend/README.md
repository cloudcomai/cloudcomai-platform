# CloudComAI PHP/MySQL Backend Beta

## Included
- Registration and login
- Backend age 18+ validation
- Male/Female validation
- Bearer-token authentication
- Chat and message APIs
- Per-user permanent chat-history deletion
- Reply relationships
- One-time message editing
- Group category creation
- Shareable group invitation links with browser-based joining
- Persisted user preference ordering
- In-app group shortcuts
- Poll creation
- 36-hour Moments (text, photo and video) with contact/group audiences and persistent hidden-contact exclusions
- Live-location sessions
- Audio/video call session records and signaling token foundation
- Retention cleanup cron

## Fresh website setup
1. Create or select an empty MySQL database in your hosting control panel.
2. Import `database/fresh-install.sql` once. It contains the base schema and all current database migrations.
3. Do not separately import files from `sql/` or `database/migrations/` for a fresh installation.
4. Copy `config/config.example.php` to `config/config.php`.
5. Fill in database credentials, allowed frontend origin and a long token secret.
6. Upload to a PHP 8.3 host.
7. Confirm `api/health.php` returns `{"status":"ok"...}`.

See [chat lifecycle and account controls](../docs/chat-lifecycle-and-account-controls.md) for poll expiry, device sessions, and daily cleanup installation.

## Chat attachment upload limits

Chat attachments support up to 10 files per message, 25 MB per file and 50 MB total per batch. The backend `.user.ini` sets `upload_max_filesize = 25M`, `post_max_size = 55M`, `max_file_uploads = 10`, and 300-second PHP input/execution limits.

The PHP `.user.ini` values apply only on hosts that support per-directory user INI settings (commonly PHP-FPM/CGI). If the host ignores `.user.ini`, set the same values in the active PHP/FPM configuration. If Nginx or another reverse proxy sits in front of PHP, its request-body limit must also be at least 55 MB (for Nginx, configure `client_max_body_size 55m;`). A lower proxy limit can terminate uploads before PHP receives them.

## Existing website upgrades

The consolidated fresh-install file must not be imported into an existing CloudComAI database. Existing installations continue to use the versioned migration process.

## Security limitations
This is a beta foundation, not a final audited production messenger. Before public launch add verified OTP/email delivery, robust rate limiting, file scanning, audited E2EE, push receipt monitoring, WebRTC signaling transport, STUN/TURN, privacy/legal review, and full automated tests.

## GoDaddy
See `GODADDY_BACKEND_DEPLOYMENT.md`.


## Chat retention defaults

Chat retention is configured in `config/config.php` under `app.retention` using seconds:

```php
'retention' => [
    'private' => 2592000, // 30 days
    'group' => 2592000,   // 30 days
    'public' => 14400,    // 4 hours
],
```

If a value is missing, non-numeric, zero, or negative, the backend falls back to 30 days for private/group chats and 4 hours for public chats. Existing chats keep the retention value stored in `chats.retention_seconds`; changing config affects new chats unless existing rows are explicitly updated.
