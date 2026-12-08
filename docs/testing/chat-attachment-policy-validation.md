# Chat attachment enhancement validation

## Configured policy

The current client defaults and backend defaults are:
- Maximum individual file size: 60 MiB (the combined cap is authoritative; a single file may use the full allowance).
- Maximum total batch size: 60 MiB.
- Maximum attachments per message: 10.

Backend environment overrides:
- `CLOUDCOMAI_CHAT_FILE_MAX_BYTES`
- `CLOUDCOMAI_CHAT_BATCH_MAX_BYTES`
- `CLOUDCOMAI_CHAT_ATTACHMENT_MAX_COUNT` (capped at 10)

The deployed values must be checked against PHP `upload_max_filesize`, `post_max_size`, web-server request-body limits, storage limits and the actual deployment topology before release. A PHP endpoint cannot return a JSON popup when PHP/proxy rejects the request before executing the endpoint.

## Unified menu and confirmation

The web and mobile composer should expose one attachment entry point with exactly these actions: Voice, Photos, Videos, Record Video, Documents/Files, and Location. Web selections must be reviewed before Send; mobile selections must remain in the existing preview modal until Send. Documents are supported in batch upload for PDF, TXT, CSV, DOC/DOCX, XLS/XLSX and PPT/PPTX. Verify received documents render through the existing generic attachment preview and approval/download flow.

## Automated/manual acceptance cases

| Case | Input | Expected result |
|---|---|---|
| ATT-POL-001 | One valid file below 60 MiB | Accepted |
| ATT-POL-002 | File exactly 60 MiB | Accepted by client policy |
| ATT-POL-003 | File above individual cap | Excluded client-side; backend rejects |
| ATT-POL-004 | Ten valid attachments within 60 MiB | Accepted |
| ATT-POL-005 | Eleven attachments | Only first ten eligible files accepted; excess excluded |
| ATT-POL-006 | Multiple files total above 60 MiB | Files that do not fit are excluded in selection order |
| ATT-POL-007 | Mixed files where a later smaller file fits | Later file is retained if it fits remaining capacity |
| ATT-POL-008 | Backend receives batch above configured cap | HTTP 413; no permanent file move or message row |
| ATT-POL-009 | Backend receives count above configured cap | HTTP 422; no permanent file move or message row |
| ATT-POL-010 | One batch file has invalid MIME | Entire server batch rejected before permanent storage |
| ATT-POL-011 | Existing legacy single-file upload | Existing endpoint path remains available |
| ATT-POL-012 | Upload while text messaging | Text messaging and realtime transport regression checks pass |
| ATT-POL-013 | API/proxy request body below PHP limit but above app batch cap | App returns actionable batch-size error |
| ATT-POL-014 | Request exceeds proxy/PHP body cap | Infrastructure-level response is documented and mapped by client |
| ATT-POL-015 | Batch-only multipart request with no legacy `file` field | Server enters batch handler; it must not fail the legacy single-file guard |
| ATT-POL-016 | Mixed image, video and supported document batch | One message is created with ordered attachment rows |
| ATT-POL-017 | Unsupported MIME or spoofed extension | Entire batch rejected before permanent storage |
| ATT-POL-018 | Web attachment picker selection | Preview appears; no network upload occurs until Send is pressed |
| ATT-POL-019 | Voice, recording, and location actions | Existing recorder/location handlers open from the unified menu |

## Required release checks

1. Run web lint, type-check and production build.
2. Run mobile lint and Android/iOS production builds.
3. Run PHP syntax validation on `backend/api/upload_attachment.php` and `backend/lib/chat_attachment_policy.php`.
4. Verify the environment overrides match the actual PHP and reverse-proxy limits.
5. Exercise single and multiple attachment uploads on web and Android/iOS.
6. Verify sender and recipient hydration, ordering, downloads, retention and attachment authorization.
7. Run existing chat regression tests covering message send/receive, WebSocket events, delivery/read receipts, notifications, replies, search, deletion and conversation navigation.

## Scope and known gaps in this change

The current branch now includes the six-action menu, supported document batch storage, and web pre-send confirmation in addition to the batch policy. It does not yet implement universal video/audio/document compression, resumable/chunked uploads, background workers, adaptive concurrency, idempotent retry recovery, or production API diagnostics. These require additional implementation and platform/server validation; do not mark them complete based on the current branch.
