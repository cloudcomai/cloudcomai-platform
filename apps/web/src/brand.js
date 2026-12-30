import { applyWebBrandMetadata, getBuildBrand } from '../../../packages/brand-config/src/index.js';

export const APP_BRAND = getBuildBrand(import.meta.env);
export function initializeWebBrand(documentRef = globalThis.document) {
  applyWebBrandMetadata(APP_BRAND, documentRef, import.meta.env.BASE_URL);
  documentRef?.documentElement?.setAttribute('data-brand', APP_BRAND.id);
  documentRef?.documentElement?.style?.setProperty('--brand-primary', APP_BRAND.themeColor);
  return APP_BRAND;
}
