import Constants from 'expo-constants';
import { resolveBrand } from '../../../../packages/brand-config/src/index.js';

const configuredBrand = String(
  Constants.expoConfig?.extra?.appBrand || process.env.EXPO_PUBLIC_APP_BRAND || 'cloudcomai'
).trim().toLowerCase();

// Explicit invalid brand configuration must fail rather than silently opening CloudComAI.
const resolvedBrand = resolveBrand(configuredBrand);

export const APP_BRAND = Object.freeze({
  id: resolvedBrand.id,
  name: resolvedBrand.name,
});
