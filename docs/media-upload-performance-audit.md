# CloudComAI Media Upload Performance Audit and Implementation Plan

**Status:** Audit complete; implementation plan approved for an isolated branch  
**Branch:** `perf/media-upload-existing-storage`  
**Base:** `main` at `07e81560529c55d4cf68dcec48aa0f0ba8fab871`  
**Storage decision:** Retain existing GoDaddy-hosted media storage; no cloud-storage migration  
**Scope:** Web and Mobile — Chat attachments, Moments, Creator Clicks, profile pictures and channel backgrounds  
**Safety:** No merge, deployment, production configuration change, or Chat behavior redesign is authorized by this plan.

## 1. Current architecture

- Web: React + Vite.
- Mobile: React Native + Expo.
- API: PHP 8.3 on the documented GoDaddy production setup.
- Database: MySQL.
- Media is written to application-hosted upload/storage directories using PHP multipart endpoints and `move_uploaded_file()`.
- Protected media is read through authenticated PHP endpoints. Creator Clicks media storage has an `.htaccess` rule denying direct web access.

## 2. Source-level findings

### Confirmed performance risks

1. **Sequential Creator Clicks multi-file uploads (Web).** The Web publisher awaits each selected file inside a `for...of` loop. Up to three videos are therefore transferred one after another.
2. **Sequential Creator Clicks multi-file uploads (Mobile).** The Mobile publisher has the same sequential upload pattern.
3. **PHP is on the media data path.** Chat, Moments, Creator Clicks and profile-media endpoints receive the complete multipart request in PHP before validating and moving the file to local storage.
4. **Mobile shared upload helper has no resumable protocol.** `uploadMobileFile` builds a multipart body and uses fetch or XMLHttpRequest. The progress-enabled XHR path has a 120-second timeout. The inspected helper does not implement chunk resume or automatic retry.
5. **Post-upload work adds perceived latency.** Creator Clicks performs feed/profile reloads after uploading and publishing. This time should be measured separately from transfer time.
6. **Server-side validation adds work after transfer.** Creator Clicks validates MIME and image dimensions, and inspects video duration after PHP has received the full file.
7. **Media reads are also backend-mediated.** Authenticated PHP media endpoints can affect playback and image-viewing latency as well as upload experience.

### Configuration mismatch requiring production verification

- `backend/.user.ini` currently specifies `upload_max_filesize = 25M`, `post_max_size = 32M`, `max_execution_time = 120`, and `max_input_time = 120`.
- The Chat attachment endpoint enforces 25 MB, Moments allows up to 50 MB videos, and Creator Clicks allows up to 100 MB videos.
- Therefore, the checked-in PHP settings are below the Moments and Creator Clicks endpoint limits. Requests larger than the effective PHP request limits can fail before application-level validation.
- The GoDaddy deployment workflow's package preparation copies `backend/api`, `backend/lib`, `backend/.htaccess`, and the API contract; it does not copy `backend/.user.ini`. The effective production PHP limits are consequently **not established by this repository audit** and must be checked in GoDaddy's PHP settings or with a temporary, access-controlled diagnostic before changing limits.
- Do not raise PHP limits blindly: confirm GoDaddy plan limits, request-size caps, available disk space, concurrent request capacity, and the deployment target directory first.

## 3. Recommended implementation sequence

### Phase 0 — Measure and confirm hosting limits

- Record baseline upload timings by feature, platform, media type and file-size band.
- Measure transfer duration separately from server validation, database persistence, publish response and feed refresh.
- Verify effective GoDaddy PHP values for upload size, POST size, execution/input time and temporary upload directory.
- Check available disk space, inode usage, directory permissions, PHP error logs and server response codes.
- Record whether slow uploads correlate with file size, network type, device type, or server processing.

### Phase 1 — Low-risk client-side improvements

- Replace sequential Creator Clicks multi-file transfer with a bounded upload queue (start with two concurrent files, not unbounded parallelism).
- Preserve the selected-media order in the publish payload even when transfers complete out of order.
- Keep each upload's validation, filename, MIME metadata, cancellation/error handling and per-file result checks.
- Avoid duplicate publishing when one upload fails; surface which item failed and allow retry without uploading already-completed items again where safe.
- Reduce unnecessary post-publish reloads by reusing the publish response where its contract already provides the needed data; otherwise fetch only the required view once.
- Add optional image resizing/compression only after confirming the supported Expo SDK dependency and Web browser behavior. Preserve originals for documents, GIF/animated formats, transparency-sensitive images and videos unless an explicit conversion policy is adopted.

### Phase 2 — Shared upload reliability

- Define a common upload contract used by Web and Mobile while retaining the existing feature-specific authorization and validation rules.
- Add progress reporting consistently for Chat attachments, Moments, Creator Clicks and profile images.
- Add bounded retry with exponential backoff for transient network/server failures; do not retry validation, authorization or quota failures.
- Add idempotency/upload identifiers so retries cannot create duplicate chat messages, Moments or Creator Clicks posts.
- Evaluate resumable chunk uploads compatible with GoDaddy shared hosting. Use a private temporary chunk directory, per-user ownership checks, strict size/chunk limits, safe final assembly, MIME validation on the assembled file, atomic finalization, and scheduled cleanup of abandoned sessions.
- Do not claim an upload is complete until the final assembled file passes validation and the feature's existing persistence operation succeeds.

### Phase 3 — Hosting configuration and storage I/O

- Align effective PHP upload and POST limits with the supported product limits, with a safe multipart overhead margin, only after GoDaddy confirms the maximum supported values.
- Ensure the correct `.user.ini` or equivalent PHP configuration is actually deployed to the API directory without overwriting production-only configuration.
- Keep temporary upload files and unfinished chunks outside public access.
- Review directory permissions, disk capacity and file move behavior; avoid unnecessary copies of large files.
- Preserve existing storage paths or provide a backward-compatible migration/read strategy. Do not move or rename existing user media as part of the initial optimization.

### Phase 4 — Faster media delivery

- Profile authenticated image/video download endpoints.
- Add safe cache headers and conditional requests where authorization and privacy rules permit.
- Verify HTTP Range support for video playback and avoid buffering entire video files into PHP memory.
- Generate thumbnails asynchronously where supported; never block the upload request on optional thumbnail work.
- Keep private media inaccessible through direct public directory URLs.

### Phase 5 — Regression and performance validation

- Run existing Web, Mobile, PHP and API-contract test suites.
- Add tests for bounded concurrency, ordered results, partial failures, retry/idempotency, interrupted/resumed transfers, cleanup, MIME validation and upload-limit handling.
- Verify Chat private/group/public attachment send, receive, access controls, notifications, delivery/read receipts and WebSocket behavior remain unchanged.
- Verify Moments audiences, replies, reactions, viewer tracking, 36-hour expiry and media access remain unchanged.
- Verify Creator Clicks channel ownership, audience controls, 60-second video duration, up to three videos per post, media ordering and deletion/recovery rules remain unchanged.
- Test Android, iOS and Web on Wi-Fi and mobile data, including slow/interrupted connections.
- Compare median and p95 timings by file-size band. Report measured results; do not present estimates as achieved performance.

## 4. Regression boundaries

Do not redesign or refactor Chat. Do not change WebSocket events, message persistence, read receipts, typing/online state, navigation, authentication/session handling, chat permissions, attachment access policy, notification semantics, Moments lifecycle/privacy, or Creator Clicks product rules.

Any shared upload-service change must be additive and preserve each endpoint's existing authorization, ownership, validation, retention and response contract. Changes to API routes or database schema require dedicated contract/migration tests.

## 5. Acceptance criteria

- Multi-file Creator Clicks uploads use a bounded concurrency limit and preserve post media order.
- Progress and actionable errors are consistent across all requested media features.
- Interrupted transfers can resume or retry without corrupting files or creating duplicate feature records.
- Effective GoDaddy limits support the product's documented file limits, or the UI/API limits are consistently and transparently reduced to the actual supported host limits.
- Existing media remains readable and protected.
- All required regression tests pass, and before/after timing measurements are recorded.
- Changes remain on this feature branch and are submitted for review; no merge or deployment occurs without explicit approval.

## 6. Not yet verified

This source audit cannot establish actual GoDaddy throughput, live PHP configuration, server CPU/disk contention, temporary storage capacity, network routing, production CDN behavior, or the user's device/network speed. These require controlled production diagnostics and representative upload measurements.
