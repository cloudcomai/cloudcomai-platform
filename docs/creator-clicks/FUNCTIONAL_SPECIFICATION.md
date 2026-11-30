# CloudComAI Creator Clicks — Functional Specification

Status: approved product requirements. This document is the acceptance baseline for implementation.

## Product purpose

Creator Clicks is a standalone creator discovery and one-way publishing ecosystem. It is separate from Chats and Moments. Live Streaming remains visible as a disabled Coming Soon entry and is not part of this milestone.

## Finalized product decisions

### 1. Mixed channel and post visibility

A creator channel is publicly discoverable, while each post has its own audience. Public channel visibility does not make every post public.

Post audiences:
- **Public:** any authenticated Creator Clicks user may view the post.
- **Followers:** only users who are currently approved followers may view the post.
- **Private:** only the channel owner may view the post.

Enforce the selected audience consistently in Following, Discover, creator profiles/history, view tracking, reaction actions and authenticated media delivery. Restricted posts must not leak through counts, search results, pagination, cached responses or direct media URLs. Selected-user/group audiences are outside this milestone.

### 2. Creator-selected following policy

Each channel owner chooses one policy:
- **Instant follow:** a follow action creates the follower relationship immediately.
- **Approval required:** a follow action creates a pending request. It grants no follower-only access or follower privileges until approved.

Owners can approve or reject pending requests. Requesters can cancel pending requests. Existing followers can unfollow; owners can remove followers. Prevent duplicate pending requests and duplicate follower rows. Blocking in either direction prevents follow requests and following.

### 3. Owner-controlled post interactions

The owner selects an interaction policy for each post:
- **Everyone who can view:** every user authorized to view the post may react.
- **Followers only:** only current approved followers may react.
- **Disabled:** reactions are disabled for everyone except platform reporting.

The current platform supports reactions, not comments, bookmarks or creator-specific sharing. Do not show nonfunctional controls or claim these capabilities are implemented. Reporting remains available regardless of interaction settings.

## Core experiences

- **Following:** posts from channels the user follows, filtered by each post's audience.
- **Discover:** public creator directory and public posts only.
- **My Channel:** always the authenticated user's own channel and owner controls.
- **Visitor profile:** another creator's public profile and only posts the visitor is authorized to view.
- **Live:** visible but disabled and labelled Coming Soon.

Opening another creator's profile must never replace the identity or data of My Channel.

## Owner controls

The channel owner can edit channel details, set the following policy, and choose audience and interaction settings when publishing each post. The owner can manage pending follow requests and remove followers. Post deletion and channel deletion remain separate operations. Deleting a post must not delete its channel; deleting a channel must not delete the CloudComAI account, chats, contacts or Moments.

## Authorization and data protection

- The authenticated user identity is authoritative; never trust a client-supplied owner ID for owner actions.
- Backend authorization is mandatory. Hiding a control in Web or Mobile is not authorization.
- Re-check visibility and interaction permissions for every read or write request.
- Enforce the same audience rules in the media-serving endpoint; private media must not be retrievable using a copied URL.
- Pending follow requests are not approved follows.
- Preserve existing authentication and Creator Clicks lifecycle/deletion behaviour.
- Keep all schema and endpoint changes confined to Creator Clicks. Do not alter chat message processing, chat APIs, WebSocket contracts, attachment permissions, notifications or Moments.

## Compatibility and rollout

Existing channels and posts must retain their current access behaviour during migration: channels remain discoverable, existing follows remain approved, existing posts remain public and existing reactions remain enabled. Use additive Creator Clicks-only schema changes with safe defaults and a documented rollback. Do not run production migrations or deploy without explicit owner approval.

## Acceptance criteria

1. A creator channel remains publicly discoverable while individual posts can be public, followers-only or owner-only.
2. Discover returns public posts only.
3. Following returns posts only when the viewer is an approved follower and the post audience permits access.
4. A visitor profile returns public posts plus followers-only posts for approved followers; owner-only posts are never returned to visitors.
5. Authenticated media delivery enforces the same audience checks as the post API.
6. Instant-follow channels create an approved follow immediately.
7. Approval-required channels create a pending request; pending users cannot see followers-only posts or interact as followers.
8. Owners can approve/reject requests; requesters can cancel; users can unfollow; duplicate active requests and duplicate follower rows are prevented.
9. Reactions are allowed only when the post's interaction policy and audience permit them.
10. Disabled interactions reject reaction writes at the backend; reporting remains available.
11. Web and Mobile expose consistent, functional controls for following policy and post audience/interaction settings.
12. My Channel always resolves to the authenticated user's own channel.
13. Post deletion and channel deletion remain independent; account, chat and Moments data is untouched.
14. Existing chat and Moments regression suites pass on the final implementation branch head.
15. All tests, builds and staging checks are reported with evidence as PASS, FAIL, NOT RUN or BLOCKED. No merge or deployment occurs without explicit owner approval.

## Pull request scope note

This specification and its additive schema foundation are the first, draft implementation milestone. They do not by themselves implement or enable the new behavior. API authorization, media authorization, Web/Mobile controls and regression tests must be completed and validated in subsequent commits before this feature is release-ready.
