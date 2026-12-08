# Multi-media chat attachment test cases

These cases cover the multi-image/video message flow added to the web, Android, iOS and PHP upload paths. Execute them in a non-production environment after configuring a test account and private/group chats. Automated execution has not been performed for this change set.

## Functional test cases

| ID | Platform | Scenario | Expected result |
|---|---|---|---|
| MM-001 | Web | Select 2 images and send | One chat message is created with 2 attachment records; both images render in the same bubble |
| MM-002 | Web | Select 1 image and 1 video together | One message is created; image preview and video playback are both available |
| MM-003 | Android | Select multiple images | Preview shows each selected image; Send creates one message with all selected items |
| MM-004 | iOS | Select multiple images and videos | Preview shows each selected item; Send creates one message with all selected items |
| MM-005 | Android/iOS | Select one video using the existing video flow | Legacy single-video upload continues to work |
| MM-006 | Web/Android/iOS | Select one image using the existing image flow | Legacy single-image upload continues to work |
| MM-007 | Web/Android/iOS | Send a mixed-media message in a private chat | All attachments are visible to both participants according to existing attachment permissions |
| MM-008 | Web/Android/iOS | Send a mixed-media message in a group chat | All attachments are visible to eligible members; existing group download/forward restrictions apply per attachment |
| MM-009 | Web/Android/iOS | Reply to a message with a multi-media message | The new message retains the valid reply target |
| MM-010 | Web/Android/iOS | Open a message containing multiple images | Every image opens in its existing preview/full-screen experience |
| MM-011 | Web/Android/iOS | Play a video in a multi-media message | Video playback controls work and do not prevent viewing other attachments |
| MM-012 | Web/Android/iOS | Reload chat history after sending | Server hydration returns the full `attachments[]` collection and legacy `attachment` first-item alias |

## Validation and failure cases

| ID | Platform | Scenario | Expected result |
|---|---|---|---|
| MM-013 | Web/Android/iOS | Select more than 10 items | Client rejects the selection with a clear message; no upload is sent |
| MM-014 | Web/Android/iOS | Select any item larger than 60 MB | Client rejects the selection; no message is created |
| MM-015 | API | Submit more than 10 files directly | API responds with HTTP 422; no message or attachment rows are created |
| MM-016 | API | Submit a PDF, document, spreadsheet or unsupported MIME type in `files[]` | API responds with HTTP 415; no message is created |
| MM-017 | API | Submit a zero-byte or invalid upload part | API rejects the request; no partial message is created |
| MM-018 | API | Submit one valid file and one invalid file in the same batch | API rejects the batch before moving any file into permanent storage |
| MM-019 | API | Submit a batch with a reply target from another chat or hidden/deleted message | API rejects the reply target |
| MM-020 | API | Submit as a non-member or blocked/restricted sender | Existing membership and message-restriction checks reject the request |
| MM-021 | API | Force a database failure after media files are stored | Transaction rolls back and stored files are removed |
| MM-022 | Web/Android/iOS | Simulate a network failure during upload | User sees an error and can retry; no duplicate message is created |
| MM-023 | Web/Android/iOS | Send a legacy single attachment message | Existing message payload and attachment preview continue to work |

## Chat regression checks

- Verify send/receive, WebSocket subscriptions and incoming message updates.
- Verify delivery/read receipts, typing and online status.
- Verify reply, forward, save, delete-for-self and delete-for-everyone actions.
- Verify attachment approval requests and group attachment access rules.
- Verify notifications, authentication/session refresh and conversation navigation.
- Verify Moments, Creator Clicks, themes and other non-chat modules are unaffected.

## Notes

- Multi-media messages use the existing `message_attachments` table and create one `messages` row for the batch.
- Existing single-file requests remain supported by the legacy `file` field.
- The batch API accepts images and videos only, with a maximum of 10 items and 60 MB combined.
- These are authored test cases, not evidence that tests have been executed.
