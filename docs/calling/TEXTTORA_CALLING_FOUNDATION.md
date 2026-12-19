# TextTora private voice and video calling foundation

## Scope and release safety

This change is a controlled foundation, not a production calling release. Voice and video calling remain disabled. The web and mobile clients show separate Voice and Video actions only for one-to-one Private Chats; tapping either action displays its Coming Soon message. Public Chats and Group Chats do not receive calling actions.

No production deployment, production migration, native build, paid infrastructure provisioning, or calling activation is included.

## Repository assessment

Verified against the repository default branch at the time this change was prepared:

- Web: React + Vite under `apps/web`.
- Mobile: React Native + Expo SDK 57 under `apps/mobile`; package manifest declares React Native 0.86.
- Backend: PHP API with MySQL schema and a versioned API router.
- Existing chat headers are implemented in `apps/web/src/components/ChatCanvas.jsx` and `apps/mobile/App.js`.
- An existing `calls` table and `v1/calls` endpoint were present before this change.
- The existing call table stores caller, recipient, type, status, a token hash and expiry, but has no private conversation identifier or call lifecycle timestamps required by the requested design.
- The existing endpoint is a signaling-token/session-record stub. Repository inspection did not find a LiveKit/WebRTC media transport, full realtime call signaling, call UI/state machine, or an administrative feature-flag console.
- No calling SDK dependency was added.

## Implemented in this change

1. Web and mobile Private Chat headers show muted Voice and Video actions with accessible labels.
2. Tapping either action displays the exact Coming Soon message. No call request, microphone permission, camera permission, media initialization, ringtone, or call session is initiated from these controls.
3. Added server-side calling feature-flag defaults in `backend/config/config.example.php`, all disabled except `SHOW_DISABLED_CALL_ICONS`.
4. Added a fail-closed feature-flag helper. Backend call creation/acceptance requires the master switch, the matching voice/video switch, and `CALLING_BACKEND_READY=true`.
5. Kept call termination available for cleanup after a future emergency shutdown.
6. Added web, mobile and PHP source-level tests for disabled behavior and feature-flag precedence.

## Current production configuration

The example configuration is the required baseline:

- `CALLING_ENABLED=false`
- `VOICE_CALL_ENABLED=false`
- `VIDEO_CALL_ENABLED=false`
- `SHOW_DISABLED_CALL_ICONS=true`
- `CALL_HISTORY_ENABLED=false`
- `CALL_BACKGROUND_NOTIFICATIONS_ENABLED=false`
- `CALL_MINIMIZE_ENABLED=false`
- `CALLING_BACKEND_READY=false` (additional safety interlock)

If the deployed `config.php` does not contain the new keys, the helper defaults them safely. Do not set `CALLING_BACKEND_READY` to true: the backend is not production-ready for calls.

## Not implemented / external prerequisites

- Private-chat-bound call session schema and additive migration.
- Full server-side participant, block/privacy and active-call authorization.
- Atomic call lifecycle/state transitions and expiry cleanup.
- Realtime signaling and incoming-call delivery.
- LiveKit/WebRTC media transport, TURN/STUN infrastructure and short-lived media tokens.
- Native Expo development-build configuration, Android/iOS permission flows, CallKit/Telecom and push handling.
- Actual outgoing/incoming call screens, audio routing, mute, camera controls, duration and resource cleanup.
- Call history, background notifications, minimization and administrator controls.
- Two-account physical-device voice/video acceptance tests.

These items must be implemented and validated in later isolated changes before any calling feature can be enabled. The current Expo Go runtime must not be assumed to support native WebRTC modules.

## Regression boundary

This change does not modify message send/receive APIs, WebSocket/polling transport, message state, attachment upload/download, chat composer/footer, chat database tables, authentication, notifications, or mobile navigation. Only the existing web and mobile chat header components receive the Coming Soon controls. The existing calls endpoint is guarded against creating or accepting calls while the feature is disabled.

## Validation

Automated source-level tests are added to the existing web and mobile test discovery patterns, and a PHP feature-flag test is added to the repository validation workflow. GitHub Actions results must be checked on the PR before merge.

The GitHub-only editing environment does not run the repository's full pnpm, PHP/MySQL, browser, native build, or physical-device suites locally. Do not describe those as passed until the PR's actual CI and device results are available.
