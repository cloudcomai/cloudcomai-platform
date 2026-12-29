const fs = require('node:fs');
const path = require('node:path');

const brandId = String(process.env.CLOUDCOMAI_BRAND || process.env.EXPO_PUBLIC_APP_BRAND || 'cloudcomai').trim().toLowerCase();
const brandPath = path.join(__dirname, '../../packages/brand-config/brands', `${brandId}.json`);
if (!['cloudcomai', 'texttora'].includes(brandId) || !fs.existsSync(brandPath)) {
  throw new Error(`Unknown mobile brand "${brandId}".`);
}
const brand = JSON.parse(fs.readFileSync(brandPath, 'utf8'));
process.env.EXPO_PUBLIC_APP_BRAND = brandId;

module.exports = ({ config }) => {
  const variant = process.env.CLOUDCOMAI_NATIVE_BUILD;
  if (variant && !['preview', 'release'].includes(variant)) throw new Error('Invalid CLOUDCOMAI_NATIVE_BUILD variant.');
  const versionCode = Number(process.env.ANDROID_VERSION_CODE || (variant === 'preview' ? 1 : variant === 'release' ? 0 : config.android.versionCode || 1));
  if ((variant || process.env.ANDROID_VERSION_CODE) && (!Number.isSafeInteger(versionCode) || versionCode < 1 || versionCode > 2100000000)) throw new Error('ANDROID_VERSION_CODE must be a positive integer, higher than your last published build.');

  const mobile = brand.mobile;
  const androidOnlyBuild = process.env.CLOUDCOMAI_ANDROID_ONLY_BUILD === 'true';
  const envPrefix = brandId.toUpperCase();
  const androidPackage = (process.env[`${envPrefix}_ANDROID_PACKAGE`] || mobile.androidPackage || '').trim();
  const iosBundleIdentifier = (process.env[`${envPrefix}_IOS_BUNDLE_ID`] || mobile.iosBundleIdentifier || '').trim();
  const easProjectId = (process.env[`${envPrefix}_EAS_PROJECT_ID`] || process.env.EAS_PROJECT_ID || mobile.easProjectId || '').trim();
  if (!androidPackage || !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(androidPackage)) throw new Error(`${envPrefix}_ANDROID_PACKAGE must be a valid Android application ID.`);
  if (!androidOnlyBuild && (!iosBundleIdentifier || !/^[A-Za-z][A-Za-z0-9-]*(\.[A-Za-z][A-Za-z0-9-]*)+$/.test(iosBundleIdentifier))) throw new Error(`${envPrefix}_IOS_BUNDLE_ID must be a valid iOS bundle identifier.`);
  if (!androidOnlyBuild && (!easProjectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(easProjectId))) throw new Error(`${envPrefix}_EAS_PROJECT_ID must be a valid Expo project UUID.`);
  const cloudcomaiAndroidPackage = (process.env.CLOUDCOMAI_ANDROID_PACKAGE || 'com.cloudcomai.mobile').trim();
  const cloudcomaiIosBundleIdentifier = (process.env.CLOUDCOMAI_IOS_BUNDLE_ID || 'com.cloudcomai.mobile').trim();
  const cloudcomaiEasProjectId = (process.env.CLOUDCOMAI_EAS_PROJECT_ID || '8b5d2701-7628-494f-8d43-6df16f026fab').trim();
  const cloudcomaiPreviewPackage = (process.env.CLOUDCOMAI_ANDROID_PREVIEW_PACKAGE || 'com.cloudcomai.mobile.preview').trim();
  if (brandId === 'texttora' && (androidPackage === cloudcomaiAndroidPackage || androidPackage === cloudcomaiPreviewPackage || (!androidOnlyBuild && (iosBundleIdentifier === cloudcomaiIosBundleIdentifier || easProjectId === cloudcomaiEasProjectId)))) {
    throw new Error('TextTora native identifiers must be unique and must not reuse CloudComAI identifiers.');
  }

  const permissionPlugins = [
    ['expo-contacts', { contactsPermission: `Allow ${brand.name} to access your contacts so you can find registered friends.` }],
    ['expo-audio', { microphonePermission: `Allow ${brand.name} to record voice messages.` }],
    ['expo-image-picker', {
      cameraPermission: `Allow ${brand.name} to take photos and record video messages.`,
      microphonePermission: `Allow ${brand.name} to record sound for video messages.`,
      photosPermission: `Allow ${brand.name} to choose photos and videos to share.`,
    }],
    ['expo-location', { locationWhenInUsePermission: `Allow ${brand.name} to share your current location when you choose.` }],
    ['./plugins/with-gradle-signing.cjs'],
  ];
  if (brandId === 'texttora' && androidOnlyBuild && variant === 'preview') {
    permissionPlugins.push('./plugins/with-texttora-http-preview.cjs');
  }
  const replacedPermissionPlugins = ['expo-contacts', 'expo-audio', 'expo-image-picker', 'expo-location', './plugins/with-gradle-signing.cjs'];
  const plugins = (config.plugins || []).filter(plugin => {
    const pluginName = Array.isArray(plugin) ? plugin[0] : plugin;
    return !replacedPermissionPlugins.includes(pluginName);
  });

  return {
    ...config,
    name: variant === 'preview' ? `${brand.name} Test` : brand.name,
    slug: mobile.slug,
    scheme: variant === 'preview' ? `${mobile.scheme}-test` : mobile.scheme,
    icon: mobile.icon,
    updates: brandId === 'cloudcomai' ? { ...config.updates, url: `https://u.expo.dev/${easProjectId}` } : { ...config.updates, enabled: false, url: undefined },
    android: {
      ...config.android,
      package: variant === 'preview' && brandId === 'cloudcomai' ? cloudcomaiPreviewPackage : androidPackage,
      adaptiveIcon: { ...config.android.adaptiveIcon, foregroundImage: mobile.adaptiveIcon, backgroundColor: brand.themeColor },
      ...((variant || process.env.ANDROID_VERSION_CODE) ? { versionCode } : {}),
      ...(process.env.ANDROID_GOOGLE_SERVICES_FILE ? { googleServicesFile: process.env.ANDROID_GOOGLE_SERVICES_FILE } : {}),
    },
    ios: iosBundleIdentifier ? { ...config.ios, bundleIdentifier: iosBundleIdentifier } : config.ios,
    splash: { ...config.splash, image: mobile.splash, backgroundColor: brand.themeColor },
    androidStatusBar: { ...config.androidStatusBar, backgroundColor: brand.themeColor },
    extra: {
      ...(androidOnlyBuild && brandId === 'texttora' ? Object.fromEntries(Object.entries(config.extra || {}).filter(([key]) => key !== 'eas')) : (config.extra || {})),
      appBrand: brandId,
      ...(brandId === 'cloudcomai' ? { eas: { ...(config.extra?.eas || {}), projectId: easProjectId } } : (!androidOnlyBuild && easProjectId ? { eas: { ...(config.extra?.eas || {}), projectId: easProjectId } } : {})),
    },
    plugins: brandId === 'cloudcomai' && !variant ? (config.plugins || []) : [...plugins, ...permissionPlugins],
  };
};
