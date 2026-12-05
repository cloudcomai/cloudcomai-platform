# CloudComAI Shared Media Optimization

## Scope
One shared media-optimization contract with platform-specific adapters for Web and Expo Mobile. Apply it to:
- Private and group Chat attachments
- Public Chat attachments (same chat attachment pipeline; no separate messaging implementation)
- Moments media
- Creator Clicks posts and channel/profile images

## Non-negotiable regression boundary
Do not refactor or redesign chat composition, message persistence, routing, WebSocket subscriptions/events, delivery/read receipts, typing/presence, notifications, authentication/session handling, or conversation selection. Public Chat media must continue through the existing public-room membership and message authorization path. Moments and Creator Clicks APIs and permissions remain authoritative.

## Existing architecture findings (main at 2026-12-05)
- Web and Mobile are separate apps under apps/web and apps/mobile.
- Mobile centralizes multipart upload in apps/mobile/src/services/platform.js and uses useAttachmentUpload.js for Chat attachments.
- Web Chat attachment upload is handled by MediaMessageControls.jsx through the existing API bridge.
- Moments upload to backend/api/story_media_upload.php.
- Creator Clicks upload to backend/api/creator_clicks_media_upload.php; profile images use a separate profile upload endpoint.
- Chat and Public Chat attachments share backend/api/upload_attachment.php. The endpoint verifies membership and message permissions and persists attachment/message records transactionally.
- Server-side MIME validation and size/duration checks already exist. Do not replace them with client-only validation.
- The repository currently has one open unrelated PR (#259) for Creator Clicks Web themes. Keep it untouched.

## Optimization behavior
1. Inspect asset type, dimensions, duration, MIME and original byte size before transformation.
2. Images: resize only when exceeding target dimensions; encode to WebP where the platform can produce it reliably; use a quality ladder around 0.82; preserve orientation; keep alpha where supported; retain original if output is not smaller or conversion fails.
3. Videos: transcode only through a verified native/browser/server capability. Prefer H.264 MP4 + AAC, preserve duration and A/V sync, and avoid upscaling or needlessly re-encoding already efficient media. If no safe encoder is available, upload the original rather than risk corrupting media.
4. Upload: retain existing authenticated endpoints and multipart field names; preserve progress/cancellation behavior; add bounded retry/resume only where server support is implemented and tested.
5. Record original and optimized byte sizes and compression outcome for diagnostics without logging media contents or sensitive metadata.
6. Generate thumbnails without blocking the primary upload where possible.

## Implementation sequence
- Add isolated, unit-tested media policy and image-compression adapters.
- Integrate Web image optimization into existing upload call sites for Chat/Public Chat, Moments and Creator Clicks.
- Integrate Expo Mobile image optimization into existing upload call sites, preserving native multipart URI handling and progress/cancellation.
- Select and verify a video encoder compatible with the repository's Expo SDK, browser support matrix, and deployment environment before enabling video transcoding. No unverified native dependency or server FFmpeg requirement may be introduced.
- Add safe video optimization where a supported encoder is available; otherwise retain original upload behavior.
- Add upload timing/size telemetry and optional resumable upload only after confirming server-side protocol support.
- Run web/mobile/backend tests and builds; manually verify media playback and all regression boundaries.

## Acceptance criteria
- Existing Chat and Public Chat messaging behavior is unchanged; only media bytes may differ after an optimization adapter succeeds.
- No image becomes larger after optimization; failures fall back to the original asset.
- GIF/animated images, documents, audio, and unsupported formats are passed through unchanged.
- Video duration, orientation, playback and audio synchronization remain correct.
- Server-side MIME, authorization, size, duration and storage validation remain enforced.
- Web and Mobile uploads continue to use the existing storage and API routes.
- No merge or deployment without explicit owner approval.
