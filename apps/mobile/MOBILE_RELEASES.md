# Mobile builds and releases

CloudComAI and TextTora use the shared Expo application code but have independent native identities and EAS projects. Mobile builds and OTA updates are separate from GoDaddy web/backend deployment.

For Android builds that do not use EAS cloud quota, use the [Gradle/GitHub Actions guide](../../docs/android-without-eas.md). For a free iOS Simulator preview build, use the [iOS Simulator/GitHub Actions guide](../../docs/ios-simulator-without-eas.md).

## 1. Shared GitHub configuration

Configure the GitHub secret:

- `EXPO_TOKEN` — an Expo access token authorized for the EAS project(s) being built.

Use GitHub Actions variables for the selected brand:

| Setting | CloudComAI | TextTora |
| --- | --- | --- |
| EAS project | `CLOUDCOMAI_EAS_PROJECT_ID` (legacy `EAS_PROJECT_ID` is accepted as fallback) | `TEXTTORA_EAS_PROJECT_ID` |
| API base URL | `EXPO_PUBLIC_API_BASE_URL` | `TEXTTORA_EXPO_PUBLIC_API_BASE_URL` |
| Android package | `CLOUDCOMAI_ANDROID_PACKAGE` (existing default retained) | `TEXTTORA_ANDROID_PACKAGE` |
| iOS bundle ID | `CLOUDCOMAI_IOS_BUNDLE_ID` (existing default retained) | `TEXTTORA_IOS_BUNDLE_ID` |

Use the canonical production API URLs:

- CloudComAI: `https://www.cloudcomai.com/apiapp/api`
- TextTora: `https://www.texttora.com/apiapp/api`

CloudComAI preview builds may also use the existing development API at `https://cloudcomai.freedev.app/apiapp/api`. The build workflow validates the selected brand/API combination and injects the API URL into the requested EAS build profiles. TextTora cannot fall back to CloudComAI's EAS project, API URL, Android package, or iOS bundle identifier.

TextTora native identifiers and EAS project ID must be separately registered and configured before a TextTora build. Its Android/iOS signing credentials, Google services configuration, push credentials, and EAS project configuration must also be prepared independently. A successful native build does not enable TextTora backend access.

For Android Firebase/FCM, configure the selected EAS project's `ANDROID_GOOGLE_SERVICES_FILE` as an EAS **file** environment variable for each environment used by that brand (at minimum `preview` and `production`). It must point to that brand's own `google-services.json`; never reuse CloudComAI's file for TextTora. The app config reads this file variable when generating the Android native configuration. Configure Android signing credentials and iOS distribution/APNs credentials in the corresponding EAS project using EAS credentials management. Those credentials are scoped to the EAS project, so TextTora must use its own project and credentials. The shared GitHub `EXPO_TOKEN` only authorizes the build request; it does not replace per-project Firebase, signing, or APNs setup.

## 2. Build preview binaries

Run **Build Brand Mobile Preview** and explicitly select:

- `brand`: `cloudcomai` or `texttora`
- `platform`: `android`, `ios`, or `all`

The workflow validates the selected brand's EAS project, native identifiers, and API URL before building. It produces brand-named APK/IPA artifacts and does not submit them to an app store.

Install and test preview binaries against the intended brand API. Verify login, account isolation, chats, attachments, contacts, and notification registration.

## 3. Build production binaries

Run **Build Brand Mobile Production** from `main`, select the brand and platform, and enter `BUILD` to confirm.

The workflow uses the selected brand's EAS project and production API URL. Production builds use remote store build numbers and automatically increment them. Increment the user-visible app version in `apps/mobile/app.json` when creating a new store release.

When Android is selected, the workflow creates both formats from the same source commit:

| File | Purpose |
| --- | --- |
| `<brand>-production.aab` | Upload to Google Play |
| `<brand>-production.apk` | Direct installation and release testing |

The GitHub Actions artifacts are retained for 30 days; EAS retains its own build records according to the Expo account plan. iOS production binaries are available from the EAS build link. The workflow does not submit binaries to Google Play or the Apple App Store.

## 4. OTA updates

The current **Publish CloudComAI Mobile Update** workflow is CloudComAI-only. It resolves `CLOUDCOMAI_EAS_PROJECT_ID`, with the legacy `EAS_PROJECT_ID` as fallback, and uses the CloudComAI EAS `preview` or `production` environment. Configure `EXPO_PUBLIC_API_BASE_URL` in those EAS environments for the corresponding CloudComAI API.

For a preview update, select channel `preview` and provide a descriptive message. Test the installed preview binary, including login, API connectivity, chats, attachments, and notifications.

For a production update, dispatch from `main`, select channel `production`, and enter `PUBLISH`. The production GitHub environment applies any configured approval rules. Publishing an OTA update does not submit or install a new native binary.

TextTora OTA updates are intentionally disabled in its current native app configuration. Do not publish a TextTora OTA update until its own EAS project, update URL/channel, API environment, native baseline, and activation gates are explicitly ready and approved.

## 5. Incremental release decision

| Change | Release path |
| --- | --- |
| PHP, database, or server configuration only | Deploy the selected backend brand; do not publish a mobile release. |
| JavaScript, UI, styling, or bundled assets only | Publish a compatible OTA update where that brand's OTA channel is enabled. |
| Expo SDK, native module/config plugin, permission, package/bundle identifier, or other native configuration | Increment the app version and create new preview and production binaries for that brand. |

The fingerprint runtime policy prevents a binary from loading an update built for incompatible native code. If a native fingerprint changes, produce new preview and production binaries before publishing updates for that runtime.

## 6. Rollback

For a CloudComAI OTA release that fails after publication, use the EAS dashboard or run `eas update:rollback` from `apps/mobile` to republish a previously working update or return clients to the update embedded in their binary. Test the rollback on the affected channel before treating the incident as resolved.

A native binary cannot be rolled back with EAS Update. Correct it with a new store build or use the store's release controls.
