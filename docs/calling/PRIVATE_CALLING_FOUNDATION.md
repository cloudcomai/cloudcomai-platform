# Private calling foundation and Android POC

## Scope
This PR consolidates the private one-to-one calling work from PRs #288, #289 and #290 on top of the current multi-brand main branch.

- Web and mobile show Voice and Video actions only in one-to-one private chats. They display a Coming Soon message; they do not start calls or request media permissions.
- The authenticated secure calling API supports call creation, incoming-call lookup, accept/decline/end/status, and bounded SDP signaling.
- A dedicated Android-only Expo POC validates native WebRTC and authenticated offer/answer signaling without adding WebRTC dependencies to the production mobile app.
- Call session and event tables are brand-scoped and use composite foreign keys to brand-scoped chats and users.

## Safety defaults
All calling flags default to false, including `CALLING_ENABLED`, voice/video switches, and `CALLING_BACKEND_READY`. This PR does not enable calling in any environment.

The migration is additive and has not been run against production. Apply it only to a disposable staging database after backup and explicit approval. Do not use production tokens, API URLs, or credentials in the POC.

## API
Authenticated POST route: `/apiapp/api/v1/calls/secure`. The POC requires an HTTPS staging API base URL ending in `/apiapp/api` and appends `/v1/calls/secure`.

## POC limitations
- Android only; no production app integration.
- User-triggered signaling refresh, not push/background incoming-call delivery.
- Public STUN only; TURN remains required for reliable connectivity across restrictive NATs.
- No ringtone, lock-screen UI, audio routing controls, call history, recording, group calls, or production activation.

## Validation gates
CI must pass PHP syntax, API router, fail-closed feature flag, backend isolation, disposable MySQL migration, Expo prebuild, and Android debug APK checks. Physical-device testing on two Android devices, staging security review, TURN setup, and explicit approval remain required before any production activation.
