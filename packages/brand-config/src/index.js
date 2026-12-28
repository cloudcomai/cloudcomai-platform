import cloudcomai from '../brands/cloudcomai.json' with { type: 'json' };
import texttora from '../brands/texttora.json' with { type: 'json' };

export const BRANDS = Object.freeze({ cloudcomai, texttora });
export const DEFAULT_BRAND_ID = 'cloudcomai';

export function resolveBrand(value = DEFAULT_BRAND_ID) {
  const id = String(value || DEFAULT_BRAND_ID).trim().toLowerCase();
  const brand = BRANDS[id];
  if (!brand) throw new Error(`Unknown application brand "${id}".`);
  return brand;
}

export function getBuildBrand(env = {}) {
  const brand = resolveBrand(env.VITE_APP_BRAND || env.EXPO_PUBLIC_APP_BRAND || env.CLOUDCOMAI_BRAND || DEFAULT_BRAND_ID);
  const brandEmail = env['VITE_' + brand.id.toUpperCase() + '_SUPPORT_EMAIL'];
  const sharedEmail = env.VITE_CLOUDCOMAI_SUPPORT_EMAIL || env.VITE_SUPPORT_EMAIL;
  const fallbackEmail = brand.id === 'texttora' ? (sharedEmail || BRANDS.cloudcomai.legal.supportEmail) : sharedEmail;
  return { ...brand, legal: { ...brand.legal, supportEmail: String(brandEmail || fallbackEmail || brand.legal.supportEmail || '').trim() } };
}

export function applyWebBrandMetadata(brand, documentRef = globalThis.document, baseUrl = '/') {
  if (!documentRef?.head) return;
  const base = `${String(baseUrl || '/').replace(/\/+$/, '')}/`;
  const assetUrl = path => `${base}${String(path || '').replace(/^\/+/, '')}`;
  documentRef.title = brand.web.title;
  const setMeta = (selector, attribute, value) => {
    const element = documentRef.head.querySelector(selector);
    if (element && value) element.setAttribute(attribute, value);
  };
  setMeta('meta[name="description"]', 'content', brand.description);
  setMeta('meta[name="theme-color"]', 'content', brand.themeColor);
  setMeta('meta[property="og:title"]', 'content', brand.web.title);
  setMeta('meta[property="og:description"]', 'content', brand.description);
  setMeta('meta[property="og:image"]', 'content', assetUrl(brand.web.socialImage));
  setMeta('meta[name="twitter:title"]', 'content', brand.web.title);
  setMeta('meta[name="twitter:description"]', 'content', brand.description);
  setMeta('meta[name="twitter:image"]', 'content', assetUrl(brand.web.socialImage));
  const setLink = (rel, href, sizes) => {
    const selector = sizes ? `link[rel="${rel}"][sizes="${sizes}"]` : `link[rel="${rel}"]`;
    const element = documentRef.head.querySelector(selector);
    if (element) element.setAttribute('href', assetUrl(href));
  };
  setLink('icon', brand.web.icons.favicon);
  setLink('icon', brand.web.icons.favicon16, '16x16');
  setLink('icon', brand.web.icons.favicon32, '32x32');
  setLink('icon', brand.web.icons.favicon48, '48x48');
  setLink('apple-touch-icon', brand.web.icons.apple, '180x180');
  setLink('manifest', `brands/${brand.id}/site.webmanifest`);
}
