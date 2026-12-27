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
  const androidPackage = brandId === 'cloudcomai' ? mobile.androidPackage : process.env.TEXTTORA_ANDROID_PACKAGE;
  const iosBundleIdentifier = brandId === 'cloudcomai' ? mobile.iosBundleIdentifier : process.env.TEXTTORA_IOS_BUNDLE_ID;
  const easProjectId = brandId === 'cloudcomai' ? mobile.easProjectId : process.env.TEXTTORA_EAS_PROJECT_ID;
  if (brandId === 'texttora' && (!androidPackage || !iosBundleIdentifier || !easProjectId)) {
    throw new Error('TextTora native builds require TEXTTORA_ANDROID_PACKAGE, TEXTTORA_IOS_BUNDLE_ID, and TEXTTORA_EAS_PROJECT_ID. Do not reuse CloudComAI identifiers.');
  }

  const permissionPlugins = [
    ['expo-contacts', { contactsPermission: `Allow ${brand.name} to access your contacts so you can find registered friends.` }],
    ['./plugins/with-gradle-signing.cjs'],
  ];
  const plugins = (config.plugins || []).filter(plugin => !(
    Array.isArray(plugin) && ['expo-contacts', './plugins/with-gradle-signing.cjs'].includes(plugin[0])
  ) && plugin !== 'expo-contacts' && plugin !== './plugins/with-gradle-signing.cjs');

  return {
    ...config,
    name: variant === 'preview' ? `${brand.name} Test` : brand.name,
    slug: mobile.slug,
    scheme: variant === 'preview' ? `${mobile.scheme}-test` : mobile.scheme,
    icon: mobile.icon,
    updates: brandId === 'cloudcomai' ? config.updates : { ...config.updates, enabled: false, url: undefined },
    android: {
      ...config.android,
      package: variant === 'preview' && brandId === 'cloudcomai' ? 'com.cloudcomai.mobile.preview' : androidPackage,
      adaptiveIcon: { ...config.android.adaptiveIcon, foregroundImage: mobile.adaptiveIcon, backgroundColor: brand.themeColor },
      ...((variant || process.env.ANDROID_VERSION_CODE) ? { versionCode } : {}),
      ...(process.env.ANDROID_GOOGLE_SERVICES_FILE ? { googleServicesFile: process.env.ANDROID_GOOGLE_SERVICES_FILE } : {}),
    },
    ios: { ...config.ios, bundleIdentifier: iosBundleIdentifier },
    splash: { ...config.splash, image: mobile.splash, backgroundColor: brand.themeColor },
    androidStatusBar: { ...config.androidStatusBar, backgroundColor: brand.themeColor },
    extra: {
      ...config.extra,
      appBrand: brandId,
      ...(brandId === 'texttora' ? { eas: { ...(config.extra?.eas || {}), projectId: easProjectId } } : {}),
    },
    plugins: brandId === 'cloudcomai' && !variant ? (config.plugins || []) : [...plugins, ...permissionPlugins],
  };
};
