import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { runInNewContext } from 'node:vm';

const app = fs.readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const configPath = fileURLToPath(new URL('../app.config.js', import.meta.url));
const configSource = fs.readFileSync(configPath, 'utf8');
const nodeRequire = createRequire(import.meta.url);

function withEnv(values, callback) {
  const previous = {};
  for (const key of Object.keys(values)) {
    previous[key] = process.env[key];
    if (values[key] === null) delete process.env[key];
    else process.env[key] = values[key];
  }
  try {
    const module = { exports: {} };
    runInNewContext(configSource, {
      module,
      exports: module.exports,
      require: nodeRequire,
      process,
      __dirname: dirname(configPath),
    });
    return callback(module.exports);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('mobile UI branding is sourced from the selected brand registry', () => {
  assert.match(app, /const APP_BRAND = resolveBrand\(process\.env\.EXPO_PUBLIC_APP_BRAND \|\| 'cloudcomai'\)/);
  assert.match(app, /\{APP_BRAND\.name\}/);
  assert.doesNotMatch(app, /CloudComAI User ID|CloudComAI locked|Loading CloudComAI/);
  assert.match(app, /if \(APP_BRAND\.id === 'texttora'\) return <TextToraPrelaunch \/>/);
});

test('CloudComAI native identifiers and default Expo configuration remain unchanged', () => {
  withEnv({ CLOUDCOMAI_BRAND: 'cloudcomai', EXPO_PUBLIC_APP_BRAND: null, CLOUDCOMAI_NATIVE_BUILD: null, ANDROID_VERSION_CODE: null }, appConfig => {
    const base = JSON.parse(fs.readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo;
    const result = appConfig({ config: base });
    assert.equal(result.name, 'CloudComAI');
    assert.equal(result.scheme, 'cloudcomai');
    assert.equal(result.android.package, 'com.cloudcomai.mobile');
    assert.equal(result.ios.bundleIdentifier, 'com.cloudcomai.mobile');
    assert.equal(result.extra.eas.projectId, '8b5d2701-7628-494f-8d43-6df16f026fab');
    assert.deepEqual(result.plugins, base.plugins);
    assert.equal(result.android.versionCode, undefined);
  });
});

test('TextTora native builds fail closed until separate app and EAS identities are configured', () => {
  withEnv({
    CLOUDCOMAI_BRAND: 'texttora',
    EXPO_PUBLIC_APP_BRAND: null,
    TEXTTORA_ANDROID_PACKAGE: null,
    TEXTTORA_IOS_BUNDLE_ID: null,
    TEXTTORA_EAS_PROJECT_ID: null,
  }, appConfig => {
    const base = JSON.parse(fs.readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo;
    assert.throws(() => appConfig({ config: base }), /TEXTTORA_ANDROID_PACKAGE.*TEXTTORA_IOS_BUNDLE_ID.*TEXTTORA_EAS_PROJECT_ID/);
  });
});
