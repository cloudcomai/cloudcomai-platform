# CloudComAI Help & Restrictions

This document is the product-facing Help & Restrictions reference for Web and Mobile. The catalog is educational; backend authorization and server-side validation remain authoritative.

## 1. Private & Group Chats

### Message deletion
- **Delete for Me** hides the message from the current user's view.
- **Delete for Everyone** is sender-only in the current backend.
- The current main backend does **not** enforce an 8-hour Delete for Everyone window. The proposed 8-hour rule must not be presented as active until the implementation is merged, tested and deployed.
- Bulk deletion and the planned single-message, text-only Copy action are not confirmed as released. Forwarding remains a separate feature.

### Timestamps and automatic expiry
- Messages retain their original server-created timestamp.
- Automatic message expiry follows the retention policy configured for the conversation.
- Expired messages and associated attachments are processed by the retention cleanup task. Do not publish one universal message-retention duration without confirming the configured value for each conversation type.

## 2. Attachments & Uploads

### Private and group chat limits
- Maximum attachments per message: **10**.
- Maximum combined size per message: **60 MiB** (62,914,560 bytes).
- Maximum individual file: **60 MiB**, provided the complete batch remains within 60 MiB.
- There is no additional 25 MiB per-file cap in the unified policy.
- Supported images: JPEG, PNG, WebP, GIF.
- Supported videos: MP4, MOV, WebM, 3GP.
- Supported documents: PDF, TXT, CSV, DOC, DOCX, XLS, XLSX, PPT, PPTX.

### Upload timing and progress
- There is no guaranteed upload completion time. Actual duration depends on file size, connection speed and stability, server response, proxy configuration and storage performance.
- Mobile upload requests use a **10-minute client timeout**.
- The PHP upload execution and input timeout settings are **300 seconds (5 minutes)**.
- These values are timeout ceilings, not expected upload durations.
- Mobile upload code supports progress callbacks and cancellation. The reviewed Web attachment composer displays a sending state but does not guarantee a percentage indicator.
- Web JPEG/PNG images and Mobile selected photos use image optimization where supported. Existing gallery videos are not automatically re-encoded.
- Resumable/chunked uploads, a background upload queue and adaptive concurrency are not currently documented as available.

### Deployment caveat
The repository's PHP settings permit a 60 MiB file and a 70 MiB multipart request body. Production PHP/FPM, web server, reverse proxy, CDN and storage settings must be checked independently. Repository defaults do not prove the live host accepts the full configured size.

## 3. Voice & Video

- Chat voice recording and chat-video duration limits must not be stated as universal cross-platform limits until their current Web and Mobile implementations are verified together.
- Chat videos are subject to the 60 MiB combined chat attachment policy and supported file formats.
- The Creator Clicks and Moments video duration limits below are separate from chat attachment rules.

## 4. Moments

- Photo: maximum **12 MB**.
- Video: maximum **50 MB** and **90 seconds**.
- Text Moment: maximum **500 characters**.
- Media caption: maximum **500 characters**.
- Expiry: **36 hours** after publishing.
- Audience options include saved contacts and selected groups, subject to current audience rules.
- A user can hide Moments from up to **500** eligible saved contacts.
- Public Moments are not exposed by the current access rules.
- Eligible viewers can reply. View counts are recorded for other viewers; the owner's own view is not counted.

## 5. Creator Clicks

### Broadcast content
- Post text: maximum **300 characters**.
- Image post: up to **5 images**, maximum **10 MB per image**.
- Video post: up to **3 videos**, maximum **60 seconds** and **100 MB per video**.
- Mixed post: up to **5 images and 3 videos** (8 media items total), subject to the individual limits above.
- Creator Clicks profile and channel images: maximum **5 MB** each.

### Visibility and retention
- Feed visibility: **24 hours**.
- Post retention: up to **90 days** before cleanup. Feed visibility and retention are separate periods.
- Deleting a channel hides it immediately and allows recovery for **30 days**. After the recovery period, channel content and followers are permanently removed. The CloudComAI account, Chats, contacts and Moments remain.
- Live Streaming is **Coming Soon** and is not currently available.

## 6. Public Chat Rooms

- A user must be an active room member to send messages.
- Website links, domain addresses and email addresses are blocked in Public Chat message text, including common disguised forms.
- Room management actions depend on membership and assigned permissions.
- Do not state a universal character or message-frequency limit until the authoritative backend policy is confirmed.

## 7. Group Management

- Group owners and administrators have additional management permissions.
- Members can use actions allowed by their current role.
- Attachment access may be configured as **Allow**, **Approval Required** or **View Only**.
- Download and forwarding permissions can differ by attachment and member.

## 8. Polls

- Default poll expiry: **30 days** when no custom expiry is supplied.
- Voting closes when the poll expires.
- The creator of an eligible group poll can edit it within **3 hours** of creation, up to **2 times**.
- Expired polls and polls at the edit limit cannot be edited.

## 9. Privacy & Security

- Blocking and privacy settings can limit visibility and interactions.
- Screenshot alert functionality exists in supported chat flows when enabled. Device and operating-system behaviour can affect detection; do not promise that screenshots or other captures are impossible.
- Users can review active devices and sessions in account settings and sign out sessions they no longer recognize.

## 10. Notifications & Online Status

- The current Mobile implementation sends presence heartbeats every **30 seconds** while active. Presence indicators may not change at the exact instant a device disconnects.
- Read status and notification delivery depend on conversation state, device permissions and user notification preferences.
- Muting notifications does not delete or remove messages.

## Accuracy and release policy

1. Treat server-side validation and authorization as the source of truth.
2. Update this catalog whenever backend policy values change.
3. Keep proposed or draft functionality out of statements describing currently available features.
4. Do not turn a network error, timeout or server failure into a policy-restriction popup.
5. Never promise upload completion times; display configured limits and explain that actual transfer time varies.
6. The static catalog is for user education only and must not be used as an enforcement mechanism.
