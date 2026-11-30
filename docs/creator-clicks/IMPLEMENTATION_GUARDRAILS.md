# Creator Clicks — Implementation Guardrails

Status: implementation tracking document; staged implementation is in progress. Live Streaming is excluded and must remain a disabled Coming Soon entry.

## Scope

Implement Creator Clicks as an isolated creator discovery and one-way broadcast ecosystem across the existing CloudComAI Web (React + Vite), Mobile (React Native + Expo), PHP backend, and MySQL database.

## Non-negotiable zero-regression boundary

- Do not redesign or alter existing Web or Mobile chat layouts.
- Do not change private, group, or public chat message processing, routes, API contracts, database records, or WebSocket event contracts.
- Do not repurpose chat messages or chat WebSocket transport for Creator Clicks broadcasts or live video.
- Do not change Moments behaviour, storage, privacy, expiry, or avatar indicators.
- Keep Web and Mobile navigation and presentation platform-specific.
- Implement Creator Clicks behind separate feature modules, endpoints, tables, permissions, and namespaced real-time events.
- Any proposed shared integration must be minimal, documented, covered by regression tests, and reviewed before merging.

## Required implementation workstreams

1. Repository architecture and regression baseline.
2. Creator directory, profiles, channel ownership, follow/unfollow.
3. One-way broadcasts (text, image, video, voice, polls), reactions, pins, sharing, and content permissions.
4. Secure uploads with server-side content/signature/MIME/size/duration validation.
5. Dedicated Creator Clicks schema, reversible migrations, and retention cleanup.
6. Fixed 90-day content expiry based on original publication time; editing and viewing must not extend expiry. Expired media must be inaccessible and purged safely.
7. Live Streaming entry point is visible but disabled and labelled **Coming Soon**. Do not implement live sessions, WebRTC, streaming providers, streaming APIs, camera/microphone permissions, or live-session lifecycle in this milestone. Future streaming must use dedicated transport and never chat WebSocket.
8. Push/in-app notifications with preferences and duplicate suppression.
9. Follower management, block/unblock, reports, moderation and audit trails.
10. Creator analytics, verified-owner follower milestone badges, and per-follower unseen broadcast state.
11. Distinct avatar unseen ring and LIVE indicator, without touching Moments indicators.
12. Reuse existing screenshot/screen-capture protections where supported; document platform limitations.
13. Independent Web and Mobile screens, accessibility, responsive/safe-area handling.
14. Automated tests, production builds, regression validation, implementation screenshots and deployment/rollback documentation.

## Navigation requirements

- Mobile Home quick actions: New Chat, New Group, Contacts, Settings, Creator Clicks.
- Keep Polls in its existing separate right-corner position.
- Web: add a separate Creator Clicks sidebar item within the existing Web sidebar structure.

## Data and security principles

- Backend authorization is authoritative; hiding UI controls is not authorization.
- Creator Clicks broadcasts, reactions, polls, followers, live sessions, reports, and analytics must not be stored as chat messages.
- Use transaction-safe follow counts and badge progression.
- Prevent blocked users from following, viewing restricted content, reacting, voting, or receiving channel notifications. There are no stream-joining actions in this milestone.
- Expiry and deletion jobs must be batched, retryable, idempotent, and scoped only to Creator Clicks records.
- Keep secrets server-side and use authenticated, non-guessable media access.
- Retain only the minimum necessary moderation/security audit metadata after content expiry, according to documented policy.

## Delivery and acceptance gates

- Work only on this feature branch; never commit directly to main/master.
- Inspect open PRs and re-check the base branch before implementation.
- Add reversible migrations and tests before declaring individual workstreams complete.
- Run Web, Mobile, PHP, database, upload, notification, live lifecycle, expiry, security, and existing chat/Moments regression checks.
- Report each validation as PASS, FAIL, NOT RUN, or BLOCKED with evidence.
- Capture screenshots/recordings from the actual running Web and Mobile applications.
- Keep this PR in draft until implementation and validation evidence are complete.
- Do not merge or deploy without explicit owner approval.

## Approved audience and interaction requirements

See [FUNCTIONAL_SPECIFICATION.md](./FUNCTIONAL_SPECIFICATION.md) for the finalized mixed-visibility, creator-selected following, and owner-controlled post-interaction decisions and their acceptance criteria. These requirements must be enforced by backend authorization and authenticated media delivery, not UI-only controls.

## Current status

Implemented in the current PR branch:
- Dedicated Creator Clicks profile/channel lifecycle columns, stable channel UUIDs, 30-day soft-delete recovery and permanent expiry cleanup, separate 24-hour feed expiry versus 90-day post retention.
- Following feed, Discover directory and Discover post feed with follow/unfollow state, searchable display/channel/CloudComAI IDs, and cursor pagination.
- Text, multi-image (up to five, 10 MB each), and video (up to 160 seconds) publishing APIs and Web/Mobile compose controls.
- Server-validated image/video uploads, authenticated media serving, HTTP byte-range video playback, and profile/channel picture upload and serving.
- Separate owner-authorized post deletion and channel deletion. Post deletion removes only one post; channel deletion tombstones only the Creator Clicks channel and removes its Creator Clicks posts/follows.
- Retryable media cleanup queue and CLI retention worker, including stale unreferenced upload cleanup.
- Web/Mobile post cards, media previews/playback, creator pictures, follower counts, and explicit delete confirmations.
- Dedicated regression tests for lifecycle, upload validation, and delete-operation separation.

Still outstanding or requiring deployment-level validation:
- Apply migrations 034–036 in a staging database and integration-test upload, media authorization, recovery at 30 days, and permanent cleanup.
- Configure and verify the daily CLI cleanup worker in the target hosting environment; `ffprobe` must be available for video uploads.
- Voice-note and poll publishing, comments, sharing, notifications/preferences, blocking/moderation UI, analytics, unseen avatar rings, and screenshot protections.
- Actual screenshots from running Web and Mobile applications and end-to-end tests against a deployed backend.
- Chat/Moments regression suite must pass on the final branch head before merge.

Live Streaming remains Coming Soon and is explicitly excluded from this milestone. No production migration, merge, or deployment is performed by this PR. Migration 036 must follow 033–035; schedule the CLI cleanup worker daily to purge expired deleted channels.
