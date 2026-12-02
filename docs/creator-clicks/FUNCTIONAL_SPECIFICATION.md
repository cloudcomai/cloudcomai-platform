# CloudComAI Creator Clicks — Functional Specification

Status: approved product requirements and implementation acceptance baseline.

Implementation status for PR #258: backend audience enforcement, follow approval lifecycle, per-post interaction APIs, protected media checks, shared-post lookup, Web controls and Mobile controls are implemented on the draft branch. Automated validation is in progress. Production migration, staging/device acceptance and release approval remain outstanding.

## Product purpose

Creator Clicks is a standalone creator discovery and publishing ecosystem, separate from Chats and Moments. Live Streaming remains visible as a disabled "Coming Soon" entry and is not part of this milestone.

## Finalized product decisions

### 1. Mixed channel and post visibility

A creator channel is publicly discoverable, while each post has its own audience. Public channel visibility does not make every post public.

Post audiences:
- **Public:** any authenticated Creator Clicks user may view the post.
- **Followers:** only users who are currently approved followers may view the post.
- **Private:** only the channel owner may view the post.

Enforce the selected audience consistently in Following, Discover, creator profiles/history, view tracking, comments, reactions, sharing, saving, search, pagination, cached responses and authenticated media delivery. Restricted posts must not leak through counts, search results, pagination, cached responses or direct media URLs. Selected-user/group audiences are outside this milestone.

### 2. Creator-selected following policy

Each channel owner chooses one policy:
- **Instant follow:** a follow action creates the follower relationship immediately.
- **Approval required:** a follow action creates a pending request. It grants no follower-only access or follower privileges until approved.

Owners can approve or reject pending requests. Requesters can cancel pending requests. Existing followers can unfollow; owners can remove followers. Prevent duplicate pending requests and duplicate follower rows. Blocking in either direction prevents follow requests and following.

### 3. Owner-controlled post interactions

Each post has independent controls for the following features. The post owner can change these settings after publishing; changes apply immediately to new and existing interaction access.

For **reactions**, **comments**, **sharing**, and **saving**, the owner can select:
- **Everyone who can view:** any user who passes the post audience check may use the feature.
- **Followers only:** only current approved followers may use the feature, and they must also be allowed to view the post.
- **Disabled:** the feature is unavailable for that post.

The four controls are independent. For example, a creator may allow reactions and comments, disable sharing, and allow saving only for approved followers. A pending follow request never qualifies as a follower.

#### Comments

- Authorized viewers can add comments when comments are enabled for them.
- Comment authors can edit/delete their own comments.
- The post owner can delete comments on their own post and can hide/report abusive comments using supported moderation flows.
- Users can report comments; reporting remains available even when comments are disabled.
- Enforce comment read/create/edit/delete permissions on the server. Disabling comments prevents new comments and edits; existing comments remain visible only to users who can view the post, with no new comment submission.

#### Sharing

- Sharing creates or copies a Creator Clicks post link and may open the device's native share sheet where supported.
- A shared link is a reference to the post, not a copy of its media or a grant of access.
- The recipient must authenticate and pass the post's current audience check before seeing the post or its media. Revoked access takes effect even for previously copied links.
- Do not change Chat message, forwarding, attachment or WebSocket behaviour to implement Creator Clicks sharing. Do not silently send content into Chats.

#### Saving

- Saving adds the post to the current user's private Creator Clicks Saved collection.
- Saved items are visible only to the user who saved them; they are not public bookmarks and are not visible to the creator or other users.
- A saved item is a reference, not a media copy or permission grant. Re-check current post visibility whenever the Saved collection is opened. If access is revoked or the post is deleted, show an unavailable state and do not expose cached media.
- Users can remove items from their Saved collection. The post owner can disable future saves; disabling saves does not expose other users' saved lists.

#### Reporting

Platform reporting remains available for posts and comments regardless of the creator's reaction, comment, share or save settings. Creator controls must never disable platform safety reporting.

### 4. Core experiences

- **Following:** posts from channels the user follows, filtered by each post's audience.
- **Discover:** public creator directory and public posts only.
- **My Channel:** always the authenticated user's own channel and owner controls.
- **Visitor profile:** another creator's public profile and only posts the visitor is authorized to view.
- **Saved:** the signed-in user's private saved-post collection, with access revalidated on every read.
- **Live:** visible but disabled and labelled Coming Soon.

Opening another creator's profile must never replace the identity or data of My Channel.

## Media publishing limits

- Text captions remain limited to 300 characters.
- Image posts support up to 5 images, each no larger than 10 MB.
- Video posts support 1–3 videos per post, with a maximum duration of 60 seconds for each video.
- Web and Mobile validate selected video metadata before upload; the server independently verifies duration from the uploaded file bytes.
- MP4 and MOV duration verification uses the ISO-BMFF movie header and does not require the server's PHP `shell_exec` or an installed `ffprobe` binary. WebM remains supported when server-side `ffprobe` is available.
- The publishing endpoint rechecks the stored file's actual duration and enforces the same 60-second limit; client-supplied duration metadata is not trusted.

## Owner controls

The channel owner can edit channel details, set the following policy, and choose each post's audience and four independent interaction settings (reactions, comments, sharing, saving) when publishing. The owner can edit these settings later, manage pending follow requests and remove followers. Post deletion and channel deletion remain separate operations. Deleting a post must not delete its channel; deleting a channel must not delete the CloudComAI account, chats, contacts or Moments.

## Authorization and data protection

- The authenticated user identity is authoritative; never trust a client-supplied owner ID for owner actions.
- Backend authorization is mandatory. Hiding a control in Web or Mobile is not authorization.
- Re-check visibility and feature permissions for every read or write request.
- Enforce the same audience rules in the media-serving endpoint; private media must not be retrievable using a copied URL.
- Pending follow requests are not approved follows.
- Share links do not bypass visibility; saved records do not preserve access after revocation.
- Do not expose private saved collections or hidden interaction counts to other users.
- Preserve existing authentication and Creator Clicks lifecycle/deletion behaviour.
- Keep all schema and endpoint changes confined to Creator Clicks. Do not alter chat message processing, chat APIs, WebSocket contracts, attachment permissions, notifications or Moments.

## Compatibility and rollout

Existing channels and posts must retain their current access behaviour during migration: channels remain discoverable, existing follows remain approved, existing posts remain public, and existing reactions remain enabled. Existing posts also retain enabled comments/sharing/saving only if those capabilities already exist and are migrated with a backward-compatible default. Use additive Creator Clicks-only schema changes with safe defaults and a documented rollback. Do not run production migrations or deploy without explicit owner approval.

## Acceptance criteria

1. A creator channel remains publicly discoverable while individual posts can be public, followers-only or owner-only.
2. Discover returns public posts only.
3. Following returns posts only when the viewer is an approved follower and the post audience permits access.
4. A visitor profile returns public posts plus followers-only posts for approved followers; owner-only posts are never returned to visitors.
5. Authenticated media delivery enforces the same audience checks as the post API.
6. Instant-follow channels create an approved follow immediately.
7. Approval-required channels create a pending request; pending users cannot see followers-only posts or interact as followers.
8. Owners can approve/reject requests; requesters can cancel; users can unfollow; duplicate active requests and duplicate follower rows are prevented.
9. Reactions are allowed only when the post's reaction policy and audience permit them.
10. Comments support authorized create/read, author edit/delete, owner moderation and reporting; disabled comments reject writes server-side.
11. Sharing is controlled per post; copied links never bypass authentication or current post visibility, and sharing does not alter Chat functionality.
12. Saving is controlled per post; saved collections are private to the saver and re-check access when opened.
13. The four interaction controls are independent, editable by the post owner, and consistently enforced by backend, Web and Mobile.
14. Platform reporting remains available regardless of creator interaction settings.
15. Web and Mobile expose consistent, functional controls for following policy, post audience and all four interaction settings.
16. My Channel always resolves to the authenticated user's own channel.
17. Post deletion and channel deletion remain independent; account, chat and Moments data is untouched.
18. Existing chat and Moments regression suites pass on the final implementation branch head.
19. All tests, builds and staging checks are reported with evidence as PASS, FAIL, NOT RUN or BLOCKED. No merge or deployment occurs without explicit owner approval.

## Pull request scope note

PR #258 now contains the additive schema, server-side audience and interaction enforcement, follow approval lifecycle, comment moderation/reporting, private Saved references, protected media delivery, permission-checked shared-post links, and matching Web/Mobile controls. The PR remains a draft until the latest CI run is green and the migration is validated against a disposable database plus staging/manual Web and physical-device acceptance. Production migration, merge and deployment are explicitly out of scope without owner approval.
