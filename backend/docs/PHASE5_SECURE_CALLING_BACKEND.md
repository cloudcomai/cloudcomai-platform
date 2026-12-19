# Phase 5 — Secure private calling backend (isolated)

## Safety status
- This is additive, isolated development work on `feat/phase5-secure-calling-backend`.
- Existing `backend/api/calls.php`, web source, mobile source, and existing chat APIs are not modified.
- The new endpoint uses the same fail-closed `app.calling` configuration as the disabled web/mobile UI foundation.
- Both `CALLING_ENABLED` and `CALLING_BACKEND_READY` must remain `false`; each call type is additionally controlled by its voice/video switch.
- Do not enable calling in production during Phase 5.
- The migration is a file only. It has not been executed against any database.

## New API
Authenticated POST route: `v1/calls/secure` (handler `secure_calls.php`).

Actions:
- `start`: create a call for an existing active one-to-one private chat. Requires `X-Idempotency-Key`.
- `incoming`: list pending calls for the authenticated recipient.
- `accept`, `decline`, `end`, `status`: enforce participant authorization and lifecycle transitions.
- `signal`: store a bounded SDP/ICE signaling payload for a participant.
- `events`: retrieve ordered signaling events from the other participant.

## Lifecycle and protections
- Only two active members of the same `private` chat can call.
- Self-calls, inactive accounts, and either-direction block relationships are rejected.
- Start is idempotent per caller and key; reusing a key for different parameters is rejected.
- Ringing expires after 45 seconds; expired calls become `missed`.
- Only the recipient can accept or decline; only participants can end or inspect calls.
- Initial offer is caller-only while ringing; answer is recipient-only after acceptance.
- Signaling payloads are limited to 16 KiB; signaling writes are rate-limited.
- No group/public calls, PSTN, recording, screen sharing, media capture, push notifications, or TURN credentials are included.

## Database
Migration: `backend/sql/migrations/004_private_calling_backend.sql`.
It creates only `private_call_sessions` and `private_call_events`; it does not alter existing chat, message, user, or calls tables.

Do not run this migration in production until a verified database backup exists and a separate deployment approval is given. Before production use, review locking behavior and test against the exact MySQL/MariaDB version used by hosting.

## Validation
Run:
```sh
php -l backend/api/secure_calls.php
php -l backend/tests/secure_call_backend_test.php
php backend/tests/secure_call_backend_test.php
php backend/tests/api_router_test.php
```

Database integration tests require an isolated disposable test database. Never point test credentials at production.
