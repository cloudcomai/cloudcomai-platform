# CloudComAI Smart Guidance (Option C)

## Included in this change
- Shared product language and reusable Web/Mobile guidance surfaces.
- Help & Restrictions catalog in Settings.
- A dismissible restriction dialog with reason, next step, optional Learn More URL and optional expiry countdown.
- A small event API for feature code to publish a structured guidance notice.
- No chat transport, WebSocket, receipt, typing, notification, authentication or routing code is changed.

## Publishing a notice

### Web
Import `publishSmartGuidance` from `apps/web/src/components/SmartGuidanceCenter.jsx` and call it only after the authoritative action response identifies a restriction:
```js
publishSmartGuidance({
  title: 'Message deletion window expired',
  reason: 'You can delete a message for everyone within 8 hours of sending it.',
  action: 'You can still delete this message for yourself.',
  expiresAt: null,
  learnMore: '#help-restrictions'
});
```
The Web listener is mounted by the guidance center when rendered.

### Mobile
Import `publishSmartGuidance` from `apps/mobile/src/components/SmartGuidanceCenter.js` and publish the same structured object. Mount the component in the relevant application surface to receive notices.

## Countdown contract
Pass an ISO-8601 timestamp in `expiresAt` only when the backend supplies a reliable restriction end time. Do not derive expiry from client clocks or assume a duration when the server has not provided one. No countdown is shown when the end time is unknown.

## Enforcement and integration boundary
This component is presentation only. It does not create, extend, shorten or bypass restrictions. Backend authorization remains authoritative. Existing endpoints currently return a mixture of validation and error messages; action-specific integrations should pass structured `title`, `reason`, `action` and optional `expiresAt` after confirming the response is a genuine policy restriction, not a network or server failure. Never show a policy popup for a transient connectivity error.

## Current catalog caveat
Catalog entries document known product limits for education. The authoritative configuration for limits may change; update this catalog whenever server-side policy values change. Do not use this static catalog as an enforcement source.
