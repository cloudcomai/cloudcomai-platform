# Creator Clicks integration on current main

Date: 2027-01-01

## Source and branch

This integration selectively ports the intended Creator Clicks work from PR #294 onto a fresh branch based on current `main`. PR #294 remains unchanged as the historical source of the implementation.

The full Creator Clicks workspace remains mounted from the existing Web and Mobile application entry points. The minimal title/back-only shell from the old PR is intentionally not included because it removed access to the implemented workspace.

## Ported functionality

- Owner-controlled Creator Clicks profile privacy (public/private) and follower-list visibility (owner/followers/public).
- Server-side private-profile enforcement for profile, post, saved-post, discover, reaction, view, follower-list, post-media and profile-media access.
- Creator Clicks-only persisted notifications for follows, follow requests/approvals, reactions, comments and replies.
- Recipient-scoped notification inbox, unread count and mark-read operations.
- Authorized reaction details with blocked-account and private-profile identity filtering.
- Web and Mobile UI for privacy settings, notification inbox and reaction details.
- Mobile upload progress, bounded retry and active-upload cancellation; native full-screen video controls.
- Web media full-screen video viewer and upload progress/retry/cancellation improvements.

## Dual-brand compatibility

The old PR's migration names 042 and 043 conflict with the multi-brand migrations already on current main. The new migrations are therefore:

- `059_creator_clicks_profile_privacy.sql`
- `060_creator_clicks_notifications.sql`

Migration 060 stores `brand_id`, scopes notification deduplication and indexes by brand, and enforces same-brand recipient/actor relationships. All newly ported Creator Clicks SQL uses the active brand context and brand-scoped joins/filters.

Migration 058 is reserved by the separate private-calling draft PR #299. The Creator Clicks migrations do not reuse that number.

## Validation boundary

Automated source and migration tests are updated to cover privacy enforcement, brand-scoped notification writes, same-key deduplication across brands, and rejection of cross-brand notification actors.

The branch must still pass fresh CI against its final head. Authenticated staging multi-account tests and real Android/iOS/browser acceptance remain separate acceptance work.

No production migration, deployment, feature activation, or merge is performed by this integration.
