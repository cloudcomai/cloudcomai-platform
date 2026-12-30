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
  assert.doesNotMatch(app, /TextToraPrelaunch|Separate TextTora accounts are being prepared/);
  assert.match(app, /export default function App\(\) \{\s+return <CloudComAIMobileApp \/>;\s+\}/);
});

test('CloudComAI native identifiers and default Expo configuration remain unchanged', () => {
  withEnv({ CLOUDCOMAI_BRAND: 'cloudcomai', EXPO_PUBLIC_APP_BRAND: null, EAS_PROJECT_ID: null, CLOUDCOMAI_NATIVE_BUILD: null, ANDROID_VERSION_CODE: null }, appConfig => {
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

test('EAS preview profile preserves the native preview variant for remote builds', () => {
  const eas = JSON.parse(fs.readFileSync(new URL('../eas.json', import.meta.url), 'utf8'));
  assert.equal(eas.build.preview.env.CLOUDCOMAI_NATIVE_BUILD, 'preview');
});

test('CloudComAI preview builds use the separate preview app identity', () => {
  withEnv({ CLOUDCOMAI_BRAND: 'cloudcomai', EXPO_PUBLIC_APP_BRAND: null, EAS_PROJECT_ID: null, CLOUDCOMAI_NATIVE_BUILD: 'preview', ANDROID_VERSION_CODE: null }, appConfig => {
    const base = JSON.parse(fs.readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo;
    const result = appConfig({ config: base });
    assert.equal(result.name, 'CloudComAI Test');
    assert.equal(result.scheme, 'cloudcomai-test');
    assert.equal(result.android.package, 'com.cloudcomai.mobile.preview');
    assert.equal(result.ios.bundleIdentifier, 'com.cloudcomai.mobile');
  });
});

test('CloudComAI native identifiers can be overridden independently by environment', () => {
  withEnv({ CLOUDCOMAI_BRAND: 'cloudcomai', EXPO_PUBLIC_APP_BRAND: null, EAS_PROJECT_ID: null, CLOUDCOMAI_ANDROID_PACKAGE: 'com.example.cloudcomai', CLOUDCOMAI_IOS_BUNDLE_ID: 'com.example.cloudcomai.ios', CLOUDCOMAI_EAS_PROJECT_ID: '11111111-1111-4111-8111-111111111111', CLOUDCOMAI_NATIVE_BUILD: null, ANDROID_VERSION_CODE: null }, appConfig => {
    const base = JSON.parse(fs.readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo;
    const result = appConfig({ config: base });
    assert.equal(result.android.package, 'com.example.cloudcomai');
    assert.equal(result.ios.bundleIdentifier, 'com.example.cloudcomai.ios');
    assert.equal(result.extra.eas.projectId, '11111111-1111-4111-8111-111111111111');
    assert.equal(result.updates.url, 'https://u.expo.dev/11111111-1111-4111-8111-111111111111');
  });
});

test('TextTora native builds fail closed until separate app and EAS identities are configured', () => {
  withEnv({ CLOUDCOMAI_BRAND: 'texttora', EXPO_PUBLIC_APP_BRAND: null, EAS_PROJECT_ID: null, TEXTTORA_ANDROID_PACKAGE: null, TEXTTORA_IOS_BUNDLE_ID: null, TEXTTORA_EAS_PROJECT_ID: null }, appConfig => {
    const base = JSON.parse(fs.readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo;
    assert.throws(() => appConfig({ config: base }), /TEXTTORA_ANDROID_PACKAGE/);
  });
});

test('TextTora uses its own validated Android, iOS, and EAS identifiers', () => {
  withEnv({ CLOUDCOMAI_BRAND: 'texttora', EXPO_PUBLIC_APP_BRAND: null, EAS_PROJECT_ID: null, TEXTTORA_ANDROID_PACKAGE: 'com.example.texttora', TEXTTORA_IOS_BUNDLE_ID: 'com.example.texttora', TEXTTORA_EAS_PROJECT_ID: '22222222-2222-4222-8222-222222222222', CLOUDCOMAI_NATIVE_BUILD: null, ANDROID_VERSION_CODE: null }, appConfig => {
    const base = JSON.parse(fs.readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo;
    const result = appConfig({ config: base });
    assert.equal(result.android.package, 'com.example.texttora');
    assert.equal(result.ios.bundleIdentifier, 'com.example.texttora');
    assert.equal(result.extra.eas.projectId, '22222222-2222-4222-8222-222222222222');
    assert.equal(result.updates.enabled, false);
    assert.equal(result.updates.url, undefined);
  });
});

test('TextTora rejects native identifiers reused from CloudComAI', () => {
  withEnv({ CLOUDCOMAI_BRAND: 'texttora', EXPO_PUBLIC_APP_BRAND: null, EAS_PROJECT_ID: null, TEXTTORA_ANDROID_PACKAGE: 'com.cloudcomai.mobile', TEXTTORA_IOS_BUNDLE_ID: 'com.example.texttora', TEXTTORA_EAS_PROJECT_ID: '22222222-2222-4222-8222-222222222222' }, appConfig => {
    const base = JSON.parse(fs.readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo;
    assert.throws(() => appConfig({ config: base }), /must be unique/);
  });
});

test('notification push-token project ID comes from the resolved Expo runtime config', () => {
  const notifications = fs.readFileSync(new URL('../src/services/notifications.js', import.meta.url), 'utf8');
  assert.ok(notifications.includes('Constants.expoConfig?.extra?.eas?.projectId'));
  assert.ok(!notifications.includes("from '../../app.json'"));
});


test('mobile preview and production workflows require an explicit brand and select matching API/EAS configuration', () => {
  const preview = fs.readFileSync(new URL('../../../.github/workflows/build-mobile-preview.yml', import.meta.url), 'utf8');
  const production = fs.readFileSync(new URL('../../../.github/workflows/build-mobile-production.yml', import.meta.url), 'utf8');
  for (const workflow of [preview, production]) {
    assert.ok(workflow.includes('inputs:\n      brand:'));
    assert.ok(workflow.includes('CLOUDCOMAI_BRAND: ${{ inputs.brand }}'));
    assert.ok(workflow.includes('TEXTTORA_EXPO_PUBLIC_API_BASE_URL'));
    assert.ok(workflow.includes('TEXTTORA_EAS_PROJECT_ID'));
    assert.ok(workflow.includes('texttora:https://www.texttora.com/apiapp/api'));
  }
  assert.ok(preview.includes('cloudcomai:https://cloudcomai.freedev.app/apiapp/api'));
  assert.equal((preview.match(/case "\$CLOUDCOMAI_BRAND:\$EXPO_PUBLIC_API_BASE_URL"/g) || []).length, 2,
    'Both Android and iOS preview jobs must validate the brand/API pairing.');
  assert.doesNotMatch(preview, /case "\$EXPO_PUBLIC_API_BASE_URL" in/,
    'Preview builds must not accept an arbitrary API host for either brand.');
  const previewIos = preview.slice(preview.indexOf('  ios:'));
  assert.ok(previewIos.includes('node apps/mobile/scripts/configure-build-env.mjs preview'),
    'The iOS preview job must inject the selected brand API URL into the EAS profile.');
  assert.ok(production.includes('refs/heads/main'));
});


test('TextTora native permission prompts use TextTora branding', () => {
  withEnv({ CLOUDCOMAI_BRAND: 'texttora', EXPO_PUBLIC_APP_BRAND: null, EAS_PROJECT_ID: null, TEXTTORA_ANDROID_PACKAGE: 'com.example.texttora', TEXTTORA_IOS_BUNDLE_ID: 'com.example.texttora', TEXTTORA_EAS_PROJECT_ID: '22222222-2222-4222-8222-222222222222', CLOUDCOMAI_NATIVE_BUILD: 'preview' }, appConfig => {
    const base = JSON.parse(fs.readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo;
    const result = appConfig({ config: base });
    const serializedPlugins = JSON.stringify(result.plugins);
    assert.match(serializedPlugins, /TextTora/);
    assert.doesNotMatch(serializedPlugins, /CloudComAI/);
  });
});


test('CloudComAI OTA workflow resolves the brand-specific EAS project with legacy fallback', () => {
  const ota = fs.readFileSync(new URL('../../../.github/workflows/publish-mobile-update.yml', import.meta.url), 'utf8');
  assert.ok(ota.includes('EAS_PROJECT_ID: ${{ vars.CLOUDCOMAI_EAS_PROJECT_ID || vars.EAS_PROJECT_ID }}'));
  assert.ok(ota.includes('CLOUDCOMAI_BRAND: cloudcomai'));
  assert.ok(ota.includes('CLOUDCOMAI_EAS_PROJECT_ID: ${{ vars.CLOUDCOMAI_EAS_PROJECT_ID }}'));
});


test('mobile brand resolver rejects an explicitly unknown brand instead of falling back to CloudComAI', () => {
  const brandSource = fs.readFileSync(new URL('../src/utils/brand.js', import.meta.url), 'utf8');
  assert.ok(brandSource.includes('resolveBrand(configuredBrand)'));
  assert.ok(!brandSource.includes("BRAND_NAMES[configuredBrand] || BRAND_NAMES.cloudcomai"));
});

test('mobile user-facing copy uses the active brand name', () => {
  const platform = fs.readFileSync(new URL('../src/services/platform.js', import.meta.url), 'utf8');
  const guidance = fs.readFileSync(new URL('../src/components/SmartGuidanceCenter.js', import.meta.url), 'utf8');
  assert.ok(platform.includes('A ${APP_BRAND.name} backup is available'));
  assert.ok(guidance.includes('{APP_BRAND.name} guidance'));
  assert.ok(guidance.includes('Your ${APP_BRAND.name} account'));
  assert.ok(!platform.includes('A CloudComAI backup is available'));
  assert.ok(!guidance.includes('CloudComAI guidance'));
  assert.ok(!guidance.includes('Your CloudComAI account'));
});


test('Android without EAS workflow selects brand-specific preview API and artifact names', () => {
  const workflow = fs.readFileSync(new URL('../../../.github/workflows/build-android-gradle.yml', import.meta.url), 'utf8');
  assert.ok(workflow.includes('brand:'));
  assert.ok(workflow.includes('options: [cloudcomai, texttora]'));
  assert.ok(workflow.includes("CLOUDCOMAI_BRAND: ${{ inputs.brand || 'cloudcomai' }}"));
  assert.ok(workflow.includes("vars.TEXTTORA_EXPO_PUBLIC_API_BASE_URL || 'http://www.texttora.com/apiapp/api'"));
  assert.ok(workflow.includes('com.texttora.mobile.test'));
  assert.ok(workflow.includes("&& 'TextTora' || 'CloudComAI'"));
  assert.ok(workflow.includes('TextTora is preview-only'));
});

test('TextTora Android-only preview needs no iOS bundle ID or EAS project', () => {
  withEnv({ CLOUDCOMAI_BRAND: 'texttora', EXPO_PUBLIC_APP_BRAND: null, CLOUDCOMAI_ANDROID_ONLY_BUILD: 'true', TEXTTORA_ANDROID_PACKAGE: 'com.texttora.mobile.test', TEXTTORA_IOS_BUNDLE_ID: null, TEXTTORA_EAS_PROJECT_ID: null, EAS_PROJECT_ID: null, CLOUDCOMAI_NATIVE_BUILD: 'preview', ANDROID_VERSION_CODE: null }, appConfig => {
    const base = JSON.parse(fs.readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo;
    const result = appConfig({ config: base });
    assert.equal(result.name, 'TextTora Test');
    assert.equal(result.android.package, 'com.texttora.mobile.test');
    assert.equal(result.extra.appBrand, 'texttora');
    assert.equal(result.extra.eas, undefined);
    assert.equal(result.updates.enabled, false);
  });
});


test('CloudComAI Android-only preview preserves its existing EAS identity and update URL', () => {
  withEnv({ CLOUDCOMAI_BRAND: 'cloudcomai', EXPO_PUBLIC_APP_BRAND: null, CLOUDCOMAI_ANDROID_ONLY_BUILD: 'true', CLOUDCOMAI_NATIVE_BUILD: 'preview', ANDROID_VERSION_CODE: null }, appConfig => {
    const base = JSON.parse(fs.readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo;
    const result = appConfig({ config: base });
    assert.equal(result.extra.eas.projectId, '8b5d2701-7628-494f-8d43-6df16f026fab');
    assert.equal(result.updates.url, 'https://u.expo.dev/8b5d2701-7628-494f-8d43-6df16f026fab');
  });
});


test('TextTora Android preview permits HTTP only for its own API host', () => {
  const plugin = fs.readFileSync(new URL('../plugins/with-texttora-http-preview.cjs', import.meta.url), 'utf8');
  assert.ok(plugin.includes("process.env.CLOUDCOMAI_BRAND !== 'texttora'"));
  assert.ok(plugin.includes('cleartextTrafficPermitted="false"'));
  assert.ok(plugin.includes('cleartextTrafficPermitted="true"'));
  assert.ok(plugin.includes('<domain includeSubdomains="false">www.texttora.com</domain>'));
  assert.ok(plugin.includes("application.$['android:networkSecurityConfig'] = '@xml/network_security_config'"));
});
