# CloudComAI Android secure-signaling POC

This isolated Expo Android app validates native WebRTC plus authenticated offer/answer exchange through the secure private-calling API. It is not part of the production mobile application.

## Required staging setup

Before using the secure-signaling screen, a dedicated non-production backend must be prepared:

1. Deploy the calling backend code to a staging environment.
2. Apply `backend/database/migrations/058_private_calling_backend.sql` only to a disposable/staging database after backup and review.
3. Set the staging-only calling configuration to enable `CALLING_ENABLED`, `CALLING_BACKEND_READY`, and the relevant audio/video switches.
4. Create two dedicated test accounts and an existing active one-to-one private chat between them.
5. Obtain short-lived bearer tokens for those test accounts.
6. Confirm the staging API is HTTPS and its router exposes `POST /apiapp/api/v1/calls/secure`.

Do not use production API URLs, production tokens, or production database credentials. Do not enable the production feature flags or run this migration in production as part of this POC.

## Two-device automatic signaling test

On both phones, install the same APK and enter the staging API base URL ending in `/apiapp/api`, that phone's test-account bearer token, and the private chat ID.

**Phone A (caller):**
- Enter Phone B's test user ID in Recipient user ID.
- Tap **Start secure video call (caller)**.
- Tap **Refresh secure signaling** after Phone B accepts until the answer arrives and the connection is established.

**Phone B (recipient):**
- Leave Recipient user ID empty.
- Tap **Check and accept incoming call (recipient)**.
- Tap **Refresh secure signaling** if needed to retrieve the offer and send the answer.

The app sends SDP offer/answer through the authenticated secure API; no copy/paste or messaging app is required. SDP includes gathered ICE candidates. This POC uses public STUN only; TURN is still required for some network paths.

## Current limitations

- Test-only manual refresh polling; no background incoming-call notification.
- No TURN credentials, push notifications, call ringtone, lock-screen UI, audio routing controls, call history, or production API activation.
- The backend endpoint is protected by fail-closed feature flags. The database migration has not been run on production.
- API signaling is authenticated and checks active private-chat membership/block rules on the server. Keep test tokens private and revoke them after testing.

## Safety boundaries

- No production mobile dependencies or app screens changed.
- No existing chat, messaging, attachment, authentication, or transport functionality changed.
- No production database migration, deployment, feature-flag change, or paid infrastructure provisioning.
- This PR is draft and must not be merged into production without staging validation, security review, Android real-device tests, and explicit approval.
