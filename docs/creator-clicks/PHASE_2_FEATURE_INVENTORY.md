# Creator Clicks Phase 2 — Internal Feature Inventory and Acceptance Baseline

Date: 2026-12-22

Latest implementation update: Creator Clicks-only profile privacy schema/API/media enforcement and owner-facing web/mobile privacy controls are committed. Current-head CI passed (run #1606). React Native Creator Clicks publishing now exposes upload progress and lets the user cancel the active upload, using the existing mobile multipart uploader; focused contract coverage was added. Web publishing still lacks equivalent progress/cancellation/retry UX, and neither platform has a durable resumable/background upload queue. Multi-account runtime and physical-device verification remain required. No chat or Moments files, tables, APIs, or workflows were changed.
Branch: `feature/creator-clicks-phase-2`
Parent: `feature/creator-clicks-phase-1`
Status: Phase 2 audit baseline. This document is not a completion claim.

## Safety boundary

Phase 2 changes are restricted to Creator Clicks source, tests, documentation, and namespaced Creator Clicks database/API/storage resources. Do not change private/group/public chat routes, message processing, chat tables, attachment flows, WebSocket/polling transport, voice/video calling, or Moments. Do not run production migrations, retention cleanup, channel purge, or media deletion. Do not merge or deploy without explicit approval.

## Source inventory

| Layer | Existing source | Scope |
|---|---|---|
| Web workspace | `apps/web/src/components/CreatorClicksPanel.jsx`, `CreatorClicksWorkspace.css` | Feed, Discover, channel, composer, post cards, settings, studio, navigation |
| Web interaction components | `CreatorClicksPostControls.jsx`, `CreatorClicksCommunityManager.jsx` | Reactions/comments/report/share/save and community management UI |
| Mobile workspace | `apps/mobile/src/components/CreatorClicksScreen.js`, `CreatorClicksSocialControls.js` | Mobile feed, Discover, channel, composer, viewer, navigation and social controls |
| Mobile media cache | `apps/mobile/src/services/creatorClicksMedia.js` | Authenticated image download, per-account cache, retry and byte validation |
| API client | `packages/api-client/src/cloudcomai-api.js` | Creator Clicks API methods and route definitions |
| Main backend API | `backend/api/creator_clicks.php` | Creator Clicks profile, feed, directory, follow, post, comments, reactions, saved, reports and analytics operations |
| Media APIs | `backend/api/creator_clicks_media.php`, `creator_clicks_media_upload.php`, `creator_clicks_profile_media.php`, `creator_clicks_profile_upload.php` | Authenticated media delivery and validated uploads |
| Schema | `backend/database/migrations/033_creator_clicks.sql` through `042_creator_clicks_profile_privacy.sql` | Isolated Creator Clicks profiles, posts, relationships, audience, comments, reports, safety and lifecycle data |
| Retention worker | `backend/cron/creator_clicks_cleanup.php` | Creator Clicks-only expiry, cleanup and recovery lifecycle |
| Tests | `apps/web/test/creator-clicks-*.test.js`, `apps/mobile/test/creator-clicks-*.test.js`, `backend/tests/creator_clicks_*.php` | Static/contract, component-level and database integration coverage |

## Feature inventory and current evidence

Legend: **Existing** means source implementation is present; it is not a claim of complete end-to-end acceptance. **Partial** means the requested workflow has visible or code-level pieces but is missing required behaviour or real-environment proof.

| Feature | Current source-level finding | Phase 2 status / evidence still required |
|---|---|---|
| Following feed | Feed and following-creator APIs, post cards and feed expiry fields exist | Existing; verify cursor stability, no duplicates, cross-account access, live state updates and position restoration |
| Discover | Directory search/category/featured/trending data and pagination exist | Existing; verify privacy filtering, ranking source rules, filter/scroll restoration and separate-account flows |
| Profiles and badges | Creator profile APIs/UI and Bronze/Silver/Gold backend-derived badge logic exist | Existing; verify badge consistency and all privacy surfaces; do not change existing thresholds |
| Channel lifecycle | Create/edit, profile/cover media, soft deletion and 30-day recovery code exist | Existing; staging migration/recovery integration and device validation not run |
| Text publishing | 300-character constraint is represented in UI/API/schema | Existing; verify boundary, duplicate submit and persistence |
| Photo publishing | Up to five photos, 10 MB each, validated upload endpoint and image preview exist; mobile upload progress and active-upload cancellation are now wired | Partial; web progress/cancel/retry UX, durable background/resumable upload queue and independent completion notification proof remain |
| Video publishing | Server checks video MIME and actual duration (60 sec); upload endpoint currently caps video at 60 MB; mobile exposes per-upload progress and active-upload cancellation | Partial; web progress/cancel/retry UX, background transfer/processing lifecycle, device playback and resume proof missing |
| Profile/cover upload | Dedicated upload/serve endpoints and separate profile/cover storage fields exist | Partial; background lifecycle and failure recovery need verification |
| Media loading | Authenticated media endpoint, byte-range responses for video, mobile account-scoped image cache/retry exist | Partial; thumbnails/responsive variants/CDN and measured performance are not established |
| Photo viewer | Web full-screen image overlay with zoom controls; mobile native modal with pinch/pan source exists | Partial; web pinch/pan and mobile real-device gestures/rotation/back restoration not verified |
| Video viewer | Web currently renders inline native video controls; mobile uses Expo Video native controls | Partial; full-screen custom viewer, pinch zoom, gesture arbitration and cross-browser acceptance missing |
| Media sequence | Web touch carousel and controls; mobile horizontal paging and controls exist | Partial; preload, viewer-level sequence gestures and conflict tests missing |
| Audience permissions | Backend post audiences and independent reaction/comment/share/save policies exist | Existing code; exhaustive API/media/cache/notification authorization tests required |
| Follow lifecycle | Instant/approval policy, pending requests, approve/reject/cancel, unfollow and remove follower code/schema exist | Existing code; concurrency, notifications, counts and multi-account tests required |
| Follower list/privacy | Migration 042 adds profile visibility and follower-list visibility; API enforces private-profile access, follower-list policy and private profile-media access; web and mobile owner settings now expose public/private profile and owner/followers/public follower-list choices | Source implementation present on backend, web and mobile; current-head CI and authenticated multi-account E2E still pending |
| Reactions | Seven existing reactions and post reaction operations exist | Partial; reaction-details popup with authorized reactor list/counts and live updates not evidenced |
| Comments/replies | Backend supports parent comment IDs and one-level replies, edit/delete/report flows exist | Existing code; verify popup UX, concurrency, permissions and owner moderation end-to-end |
| Saved posts | Private saved-post reference table and save/unsave flows exist | Existing code; revalidate privacy/expiry on every read and test cross-account isolation |
| Sharing | Shared-post reference/link flow exists; API rechecks access | Existing code; verify native share behaviour and revoked-link handling on both platforms |
| Views | View tracking and analytics aggregation code exist | Partial; deduplication policy and accurate cross-account count tests required |
| Block/unblock/report | Dedicated block and safety/report records/endpoints exist | Existing code; verify all cross-surface restrictions and duplicate/report confidentiality |
| Mute/unmute | Some owner moderation controls are present in Creator Clicks UI/API | Partial; verify persisted scope, expiry/semantics and all action permissions |
| Live streaming | Current UI is disabled/Coming Soon; repository guardrails explicitly exclude WebRTC/live-session work in the prior milestone | Blocked pending reconciliation of the updated Phase 2 requirement with the existing guardrail and provision of an SFU/signaling/relay deployment, credentials, TURN/STUN and operational monitoring. No real streaming is implemented or claimed |
| Viewer details | Live viewer details are not usable while Live is disabled | Blocked with Live infrastructure |
| Creator Studio | Authenticated analytics API and 7/30/90-day range UI exist | Existing code; verify data correctness, owner-only authorization, empty-vs-zero and real backend datasets |
| Notifications | Existing app notification integration/callbacks and creator-related event code exist | Partial; audit event coverage, upload lifecycle events, unread reconciliation and duplicate suppression |
| Retention | Feed visibility expiry, 90-day post expiry, 30-day channel recovery and cleanup worker exist | Existing code; production scheduler and destructive worker execution deliberately not tested |
| Navigation | Phase 1 centralized navigation changes are present in parent branch | CI run #1589 passed all three jobs; Phase 1 overall acceptance remains incomplete |
| Themes | Creator Clicks has theme styling, but Phase 1 audit found only a local light/dark switch in the web workspace | Partial; every application theme and contrast state need visual verification |
| Chat/Moments isolation | Phase 1 changed only Creator Clicks UI, tests and documentation | CI includes existing chat regression checks and all jobs passed; no live production or device proof |

## Confirmed policy and implementation discrepancies

1. Migration 042 adds `profile_visibility` (`public`/`private`) and `follower_list_visibility` (`owner`/`followers`/`public`) to Creator Clicks profiles only. The Creator Clicks API enforces private-profile access, follower-list access and private avatar/channel/background media access. The API client exposes the privacy update operation. The UI controls and full authenticated multi-account E2E remain outstanding.
2. Existing functional specification says video posts support 1–3 videos, while the current upload endpoint accepts one file per request and the composer behaviour needs confirmation. Preserve historical manifests; do not add mixed photo/video posts or alter persisted formats without contract and data review.
3. Current upload endpoint has a 60 MB per-video cap and server duration verification. Do not silently raise hosting limits or claim durable OS background transfer.
4. The earlier implementation guardrails explicitly excluded Live Streaming and required Coming Soon. The new Phase 2 prompt changes that scope. Real implementation depends on SFU/signaling/TURN infrastructure and deployment credentials; a fake stream or viewer count is unacceptable.

## Permission model baseline

| Resource/action | Channel owner of that channel | Regular visitor |
|---|---|---|
| Edit channel/profile/cover and channel settings | Own channel only | No |
| Publish/edit/delete own posts | Own posts only | No |
| Configure post audience and interaction policy | Own posts only | No |
| Approve/reject/remove followers | Own channel only | No |
| React/comment/save/share | Only when post audience and interaction policy permit; owner follows same policy for another creator's post | Same |
| Edit/delete comment | Own comment; owner may moderate comments on own post without impersonation | Own comment only |
| Block/unblock | Own block list | Own block list |
| Creator Studio/analytics | Own channel only | No |
| View content/media | Owner can view own posts; visitors pass current audience, follow and block checks | Same resource-specific checks |
| Platform-wide moderation/administration | No | No |

Backend authorization remains authoritative. UI visibility is never sufficient.

## Phase 2 validation plan and current results

| Validation | Status | Evidence / limitation |
|---|---|---|
| Phase 1 web/mobile validation and builds | PASS | GitHub Actions run 51005397087, job 157468327222 |
| PHP/database and chat regression tests | PASS | Same run, job 157468327746; all listed test steps succeeded |
| Storage access tests | PASS | Same run, job 157468327802 |
| Full feature E2E with separate authenticated accounts | NOT RUN | Requires a running staging backend and test accounts |
| Actual Android/iPhone gesture and background-transfer tests | BLOCKED | No physical device execution evidence available in this workflow |
| Browser matrix (Chrome, Firefox, Edge, Safari/iOS Safari) | NOT RUN | No cross-browser device lab evidence |
| Staging migration and storage permission verification | BLOCKED | Requires staging DB/hosting access and verified backup; migration 042 is committed but has not been run |
| Live SFU transmission and viewer reconciliation | BLOCKED | No configured SFU/signaling/TURN infrastructure evidenced |
| Production retention worker | NOT RUN by design | Destructive cleanup must remain inactive pending explicit approval |
| Production migration/deployment | NOT RUN | Explicitly not authorized |

## Acceptance rule

No feature is called **Implemented and verified** until a reproducible test or runtime evidence demonstrates its complete workflow on the relevant platform. Source presence or a passing static test alone is not end-to-end verification. Each Phase 2 change must include focused tests and must rerun web, mobile, PHP/database, storage and chat/Moments regression checks. Keep the Phase 2 PR draft and unmerged; do not deploy.
