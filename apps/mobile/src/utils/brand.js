import Constants from 'expo-constants';

const configuredBrand = String(
  Constants.expoConfig?.extra?.appBrand || process.env.EXPO_PUBLIC_APP_BRAND || 'cloudcomai'
).trim().toLowerCase();
const BRAND_NAMES = Object.freeze({ cloudcomai: 'CloudComAI', texttora: 'TextTora' });

export const APP_BRAND = Object.freeze({
  id: Object.prototype.hasOwnProperty.call(BRAND_NAMES, configuredBrand) ? configuredBrand : 'cloudcomai',
  name: BRAND_NAMES[configuredBrand] || BRAND_NAMES.cloudcomai,
});
