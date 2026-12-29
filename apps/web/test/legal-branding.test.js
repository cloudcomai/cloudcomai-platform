import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getBuildBrand } from '../../../packages/brand-config/src/index.js';
import { formatBrandLegalDocument } from '../src/components/brandLegalDocument.js';

const terms = fs.readFileSync(new URL('../src/content/terms-of-service.txt', import.meta.url), 'utf8');
const privacy = fs.readFileSync(new URL('../src/content/privacy-policy.txt', import.meta.url), 'utf8');

test('TextTora legal documents use TextTora identity and canonical domain without CloudComAI branding', () => {
  const brand = getBuildBrand(
    { VITE_SUPPORT_EMAIL: 'support@cloudcomai.com' },
    { hostname: 'www.texttora.com', origin: 'https://www.texttora.com' }
  );
  for (const document of [terms, privacy]) {
    const rendered = formatBrandLegalDocument(document, brand);
    assert.match(rendered, /TextTora/);
    assert.match(rendered, /www\.texttora\.com/);
  assert.equal(brand.legal.termsUrl, 'https://www.texttora.com/terms');
  assert.equal(brand.legal.privacyUrl, 'https://www.texttora.com/privacy');
    assert.match(rendered, /support@cloudcomai\.com/);
    assert.doesNotMatch(rendered.replaceAll('support@cloudcomai.com', ''), /CloudComAI/i);
    assert.doesNotMatch(rendered.replaceAll('support@cloudcomai.com', ''), /cloudcomai\.com/i);
  }
});

test('CloudComAI legal documents retain CloudComAI identity and use its canonical domain', () => {
  const brand = getBuildBrand(
    {},
    { hostname: 'www.cloudcomai.com', origin: 'https://www.cloudcomai.com' }
  );
  const rendered = formatBrandLegalDocument(terms, brand);
  assert.match(rendered, /CloudComAI/);
  assert.match(rendered, /www\.cloudcomai\.com/i);
  assert.doesNotMatch(rendered, /TextTora/);
});
