# TextTora Android WebRTC compatibility POC

This is a separate, disposable Expo app used to test the native WebRTC package against the mobile app's current baseline (Expo SDK 57.0.18 / React Native 0.86.0). It is deliberately outside the production mobile app and has no TextTora API, authentication, chat, database, signaling, TURN, push-notification, or call-session integration.

## Why this is isolated

The upstream Expo config-plugin compatibility table currently documents Expo SDK 56 with react-native-webrtc 124.0.7 and config plugin 15.0.0, but does not list SDK 57. The POC therefore tries the same native package pair with the app's SDK 57 / RN 0.86 baseline as an experiment, not as a claim of supported compatibility.

The plugin documentation also warns that its Android setup changes the minimum deployment target to API 24 and disables Gradle desugaring. These changes must be checked for impact before considering integration into the real app.

## What it tests

- Expo prebuild can generate the Android project with the WebRTC config plugin.
- Gradle can compile a debug APK.
- On a physical Android device, the app can request camera/microphone permissions and render a local camera preview.
- Start/stop releases the local media tracks.

It does **not** implement peer-to-peer calling or test a call between two devices. That requires the next milestone: secure signaling plus ICE/STUN/TURN exchange.

## Run locally

From this directory:

```bash
npm install
npm run android:build
```

APK output: `android/app/build/outputs/apk/debug/app-debug.apk`.

## Acceptance criteria

1. CI completes Expo prebuild and Android Gradle debug build.
2. Install on a physical Android phone and verify camera preview.
3. Verify microphone permission is requested only after tapping the test button.
4. Verify stopping the preview releases camera/microphone.
5. Re-run existing mobile, web, PHP and database tests before proposing any integration.

Do not copy this dependency/plugin configuration into `apps/mobile` unless this POC builds and is reviewed. No production configuration or calling feature flag is changed.
