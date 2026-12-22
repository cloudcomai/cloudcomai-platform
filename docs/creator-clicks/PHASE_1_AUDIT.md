# Creator Clicks Phase 1 — Initial Codebase Audit

Date: 2026-12-22
Branch: `feature/creator-clicks-phase-1`
Status: Initial source audit and navigation foundation; Phase 1 is NOT complete.

## 1. Existing implementation inventory

| Area | Existing implementation found | Initial status |
|---|---|---|
| Web workspace | `CreatorClicksPanel.jsx` and `CreatorClicksWorkspace.css` | Implemented UI exists; navigation consolidation in progress |
| Mobile workspace | `CreatorClicksScreen.js` | Implemented screen exists; navigation consolidation in progress |
| Creator directory | Search, category filtering, featured cards, trending broadcasts, paginated directory | Existing code present; end-to-end privacy/performance verification pending |
| Following feed | Dedicated following/feed API calls, creator rail, refresh and post cards | Existing code present; backend authorization and pagination tests required |
| Channel lifecycle | Create, edit, profile image, cover image, restore and soft-delete recovery | Existing code present; deployment/migration state must be verified in staging |
| Publishing | Text, image and video composer; owner controls; server-side media upload validation | Existing code present; background queue/resume not implemented |
| Post interactions | Reactions, comments, one-level replies, edit/delete own comments, report, save, share, per-post audience and interaction policies | Existing code present; comprehensive role/authorization tests pending |
| Community | Followers, follow requests, approve/reject, follow policy, remove follower, saved posts | Existing code present; follower-list privacy audit pending |
| Blocking | Creator block/unblock and media/profile access checks | Existing code present; cross-surface enforcement audit pending |
| Analytics | Authenticated Creator Studio analytics with 7/30/90-day ranges | Existing code present; only server-recorded metrics should be shown |
| Badges | Bronze/Silver/Gold derived from platform verification and existing follower-count rules | Existing backend rule found; do not change thresholds without approval |
| Notifications | Creator-related notification callback and unread count on Web | Existing integration present; end-to-end event and duplicate-suppression tests pending |
| Live | Visible disabled Coming Soon screen | Not implemented; remains excluded by the existing implementation guardrails |
| Media viewer | Web image fullscreen/zoom controls; mobile native image pinch/pan; video playback components | Partial; unified full-screen video/photo gesture acceptance not verified |
| Retention | 24-hour feed expiry, 90-day post retention, 30-day deleted-channel recovery and cleanup worker | Code/migration support exists; production scheduling and irreversible cleanup are not verified |

## 2. Verified limits and existing policy

- Text body: 300 characters.
- Photo post: up to five images, 10 MB per image.
- Video: server-side duration validation at 60 seconds; media upload endpoint currently caps each uploaded video at 60 MB.
- Channel profile and cover images: 5 MB each.
- Feed visibility: 24 hours.
- Post retention: 90 days.
- Deleted-channel recovery: 30 days.
- Bronze/Silver/Gold badge eligibility is gated by platform verification and existing backend follower thresholds. The existing thresholds must be preserved, not re-invented.

The repository's product guide mentions up to three videos in a video post and mixed photo/video posts, while the current composer presents a single selected media type at a time. This discrepancy must be resolved against the actual API contract and persisted historical content before any publishing format is changed. No new mixed-media format is introduced by this Phase 1 navigation change.

## 3. Confirmed gaps requiring Phase 1 work

1. Web exposes a sidebar, a mobile drawer and a mobile bottom navigation bar. This duplicates primary navigation.
2. Mobile exposes a hamburger drawer and a separate horizontal primary-tab row. This duplicates primary navigation.
3. The current Web workspace theme switch visibly toggles only light/dark; all app theme variants and token compatibility require a complete audit.
4. Existing documentation explicitly says resumable/chunked upload and background upload queues are not implemented. Mobile upload progress/cancellation support does not prove OS-level background transfer; Web currently has no verified durable background queue.
5. The current Web video card uses inline browser controls; full-screen video zoom/pan and the complete requested custom control set are not verified.
6. Mobile photo viewer has native pinch/pan support, but device-level acceptance testing is still required. Mobile video gesture and full-screen viewer acceptance is not verified.
7. Profile-level private/public visibility and follower/following-list privacy need a schema/API audit. Post-level public/followers/private audiences and interaction policies already exist, but they do not by themselves prove profile-level privacy.
8. Browser history, nested navigation snapshots, filters, scroll restoration and popup-first Back behaviour need cross-platform end-to-end tests.
9. Staging migration status, storage permissions, `ffprobe`, cleanup worker scheduling and actual hosting limits must be verified before deployment.

## 4. Non-destructive implementation boundaries

- No database migration or production database operation is included in this initial change.
- No Creator Clicks content, account, media, follower, relationship or analytics records are deleted or rewritten.
- Do not execute the Creator Clicks cleanup worker as part of tests.
- Do not change chat routes, message processing, chat database tables, attachment pipelines, WebSocket/polling transport, voice/video calling or Moments.
- Keep Creator Clicks endpoints, tables, storage paths and permissions isolated.
- Keep Live Streaming disabled and labelled Coming Soon until a separate approved streaming implementation exists.

## 5. Initial Phase 1 code change in this branch

- Web: replace separate sidebar/bottom navigation with a single hamburger-controlled drawer; expose verified destinations with owner-only Creator Studio and channel settings; route Notifications through the existing callback; provide unique feature accent colors.
- Mobile: remove the duplicate horizontal primary-tab row and consolidate destinations into the existing hamburger drawer; retain the existing mobile screen and navigation handlers.
- Update focused navigation tests to assert the single-menu experience.

## 6. Acceptance status

| Acceptance area | Status |
|---|---|
| Initial source inventory | PARTIAL — targeted Creator Clicks UI/API/schema/docs audit completed; full endpoint, migration, theme and device audit remains |
| Unified navigation implementation | IN PROGRESS — code changes committed on the Phase 1 branch; CI pending |
| Chat isolation | SOURCE-LEVEL boundary maintained in the files changed so far; regression CI pending |
| Full end-to-end feature verification | NOT RUN |
| Background/resumable uploads | NOT IMPLEMENTED |
| Full-screen video zoom/pan | NOT VERIFIED |
| Profile-level privacy and follower-list privacy | NOT VERIFIED |
| All themes and real-device gestures | NOT RUN |
| Staging DB/storage/deployment verification | BLOCKED pending staging access and verified backups |
| Phase 1 acceptance | NOT ACCEPTED; do not begin Phase 2 |

This audit is an evidence-based starting point, not a Phase 1 completion claim.
