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

## Implemented on `feat/shared-media-optimization`

- `apps/web/src/utils/mediaOptimization.js` optimizes supported static JPEG/PNG images to WebP, bounded to 1920 px, at 82% quality. It keeps the original if the encoder fails or the output is not smaller.
- Wired the optimizer into Web Chat attachment uploads (the shared attachment control used by private/group/public chat flows), Web Moments photo uploads, Creator Clicks post images, and Creator Clicks channel profile/background images. Existing endpoints, multipart field names, authorization and storage remain unchanged.
- Mobile Chat's Expo ImagePicker uses the agreed 82% image quality target for selected photos. iOS camera video capture requests the High quality preset. Mobile Moments and Creator Clicks image pickers now use quality 0.82 before the existing upload calls. Video picker behavior is unchanged.
- Added Node tests for unsupported-file passthrough, small-file passthrough and batch order preservation.

## Deliberately not enabled yet

- Selected existing videos are not re-encoded on Web or Mobile: they retain their original quality because the repository has no verified cross-platform transcoder. Web video recording requests a 720p/30 fps baseline (up to 1080p where supported), prefers H.264/MP4 + AAC when the browser supports it, and falls back to a supported browser format. Recording uses a 2.8 Mbps video / 128 kbps audio target within the existing upload size cap. This is capture configuration, not a post-capture transcode. Mobile camera capture requests the platform High quality preset.
- Resumable/chunked uploads and upload telemetry are not enabled because no compatible server-side resumable protocol or telemetry contract was verified. Existing upload progress/cancellation remains unchanged where already supported.
- Mobile uses Expo ImagePicker's 82% quality setting rather than introducing an unverified image-manipulation native module. The picker controls encoding; it does not guarantee a particular byte-size reduction or max-dimension resize.

## Validation status

- Source edits are committed to the isolated feature branch.
- Automated tests and web/mobile builds have not been executed in this environment. The PR must remain unmerged until CI and device/browser validation pass.
