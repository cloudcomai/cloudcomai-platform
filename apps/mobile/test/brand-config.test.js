import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const config = fs.readFileSync(new URL('../app.config.js', import.meta.url), 'utf8');

test('mobile UI branding is sourced from the selected brand registry', () => {
  assert.match(app, /const APP_BRAND = resolveBrand\(process\.env\.EXPO_PUBLIC_APP_BRAND \|\| 'cloudcomai'\)/);
  assert.match(app, /\{APP_BRAND\.name\}/);
  assert.doesNotMatch(app, /CloudComAI User ID|CloudComAI locked|Loading CloudComAI/);
});

test('TextTora native builds require separate Android, iOS, and EAS identities', () => {
  assert.match(config, /TEXTTORA_ANDROID_PACKAGE/);
  assert.match(config, /TEXTTORA_IOS_BUNDLE_ID/);
  assert.match(config, /TEXTTORA_EAS_PROJECT_ID/);
  assert.match(config, /Do not reuse CloudComAI identifiers/);
});
