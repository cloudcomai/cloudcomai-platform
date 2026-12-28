import test from 'node:test';
import assert from 'node:assert/strict';
import { BRANDS, DEFAULT_BRAND_ID, resolveBrand, resolveBrandFromHostname, getBuildBrand, applyWebBrandMetadata } from '../../../packages/brand-config/src/index.js';

test('CloudComAI remains the default brand and retains its existing native identifiers', () => {
  const brand = resolveBrand();
  assert.equal(DEFAULT_BRAND_ID, 'cloudcomai');
  assert.equal(brand.id, 'cloudcomai');
  assert.equal(brand.mobile.androidPackage, 'com.cloudcomai.mobile');
  assert.equal(brand.mobile.iosBundleIdentifier, 'com.cloudcomai.mobile');
});

test('both brands resolve independently and TextTora does not reuse CloudComAI app identifiers', () => {
  assert.equal(getBuildBrand({ VITE_APP_BRAND: 'texttora' }).id, 'texttora');
  assert.equal(BRANDS.texttora.mobile.androidPackage, null);
  assert.equal(BRANDS.texttora.mobile.iosBundleIdentifier, null);
  assert.equal(BRANDS.texttora.mobile.easProjectId, null);
});

test('unknown brands fail closed instead of silently falling back', () => {
  assert.throws(() => resolveBrand('unknown-brand'), /Unknown application brand/);
});

test('web metadata is applied from the selected brand registry', () => {
  const elements = new Map();
  const make = key => ({ setAttribute: (name, value) => elements.set(key + ':' + name, value) });
  const head = { querySelector: selector => make(selector) };
  const doc = { head, set title(value) { this._title = value; }, get title() { return this._title; } };
  applyWebBrandMetadata(resolveBrand('texttora'), doc);
  assert.equal(doc.title, 'TextTora — Secure Chats. Smart Features. Total Control.');
  assert.equal(elements.get('meta[name="theme-color"]:content'), '#3157d5');
});

test('TextTora inherits the shared support email and supports a brand-specific override', () => {
  const shared = getBuildBrand({ VITE_APP_BRAND: 'texttora', VITE_CLOUDCOMAI_SUPPORT_EMAIL: 'support@cloudcomai.com' });
  assert.equal(shared.legal.supportEmail, 'support@cloudcomai.com');
  const overridden = getBuildBrand({ VITE_APP_BRAND: 'texttora', VITE_CLOUDCOMAI_SUPPORT_EMAIL: 'support@cloudcomai.com', VITE_TEXTTORA_SUPPORT_EMAIL: 'help@texttora.com' });
  assert.equal(overridden.legal.supportEmail, 'help@texttora.com');
});

test('configured domains select the brand ahead of a conflicting build-time default', () => {
  assert.equal(resolveBrandFromHostname('WWW.TEXTTORA.COM').id, 'texttora');
  assert.equal(resolveBrandFromHostname('texttora.com.').id, 'texttora');
  assert.equal(resolveBrandFromHostname('not-configured.example'), null);
  assert.equal(resolveBrandFromHostname('www.cloudcomai.com').id, 'cloudcomai');
  assert.equal(getBuildBrand({ VITE_APP_BRAND: 'cloudcomai' }, { hostname: 'www.texttora.com', origin: 'https://www.texttora.com' }).id, 'texttora');
  assert.equal(getBuildBrand({}, { hostname: 'cloudcomai-dev.freedev.app', origin: 'https://cloudcomai-dev.freedev.app' }).id, 'cloudcomai');
});

test('legal URLs are generated from the active brand domain and support email remains configurable', () => {
  const texttora = getBuildBrand(
    { VITE_CLOUDCOMAI_SUPPORT_EMAIL: 'support@cloudcomai.com' },
    { hostname: 'www.texttora.com', origin: 'https://www.texttora.com' }
  );
  assert.equal(texttora.legal.termsUrl, 'https://www.texttora.com/#terms');
  assert.equal(texttora.legal.privacyUrl, 'https://www.texttora.com/#privacy');
  assert.equal(texttora.legal.supportEmail, 'support@cloudcomai.com');
  const cloudcomai = getBuildBrand({}, { hostname: 'www.cloudcomai.com', origin: 'https://www.cloudcomai.com' });
  assert.equal(cloudcomai.legal.termsUrl, 'https://www.cloudcomai.com/#terms');
  assert.equal(cloudcomai.legal.privacyUrl, 'https://www.cloudcomai.com/#privacy');
});
