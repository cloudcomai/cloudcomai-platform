# TextTora Android WebRTC two-device POC

A disposable Expo app for validating native WebRTC on the Android baseline (Expo SDK 57.0.18 / React Native 0.86.0). This remains separate from the production mobile application.

## Current test scope

- Local camera and microphone permissions and preview.
- Peer-to-peer audio/video using `RTCPeerConnection`.
- Manual offer/answer exchange between two phones (copy the generated signaling JSON on one phone and paste it into the other).
- STUN candidate gathering before sharing the offer/answer.
- Remote video rendering and explicit end-call media cleanup.

## Two-device test

1. Install the same debug APK on both Android phones and connect both to the internet.
2. On Phone A, tap **Create offer (Phone A)**. Copy the generated signaling message.
3. Transfer that text to Phone B using a private local method (do not post it publicly).
4. On Phone B, paste it into the signaling field and tap **Accept offer and create answer (Phone B)**. Copy the generated answer.
5. Transfer the answer back to Phone A, paste it, and tap **Apply answer (Phone A)**.
6. Wait for the connection status to become connected. Confirm that both remote video and two-way audio work.
7. Tap **End call and release media** on both devices.

## Important limitations

- This is manual, unauthenticated signaling for a controlled test only. The SDP contains network candidate information; share it only between the two test devices and do not publish it.
- It uses a public STUN server only. Some mobile networks, carrier NATs, firewalls, or Wi-Fi configurations require a TURN relay; connection failure in those networks does not by itself mean the WebRTC engine is incompatible.
- No TextTora login, chat membership, secure calling API, call notifications, server-side authorization, TURN credentials, or production signaling is used.
- Do not use this POC for private/production calls. The production calling feature flags remain disabled.

## Build

From this directory run `npm install`, then `npx expo prebuild --platform android --clean` and `cd android && ./gradlew assembleDebug`. CI builds and uploads a debug APK artifact.
